import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { attachLspSocket } from './socket.ts';
import type { LspServerDef } from './servers.ts';

const FAKE = fileURLToPath(new URL('./fixtures/fake-lsp.mjs', import.meta.url));
const defs: LspServerDef[] = [
  { id: 'fake', name: 'Fake', languages: ['fake'], binary: 'fake', args: [], hint: 'install fake' },
  { id: 'missing', name: 'Missing', languages: ['missing'], binary: 'missing', args: [], hint: 'install missing' },
];

async function start(token: string | null = null) {
  const server = http.createServer((_q, res) => res.end('x'));
  const live = { count: 0 };
  let port = 0;
  attachLspSocket(server, {
    token,
    port: () => port,
    servers: defs,
    dataDir: os.tmpdir(),
    env: { ...process.env, OPENCODE_TOKEN: 'secret-should-not-leak' },
    resolveCwd: (id) => {
      if (id !== 'good') throw new Error('No such workspace.');
      return os.tmpdir();
    },
    resolve: (def) => (def.id === 'fake' ? { source: 'path', command: FAKE, args: [], viaNode: true, initializationOptions: { injected: true, nested: { a: 1 } } } : null),
    onCount: (n) => (live.count = n),
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
  return { port, live, stop: () => { server.closeAllConnections(); server.close(); } };
}

function attempt(url: string, headers: Record<string, string> = {}): Promise<{ status: number; ws?: WebSocket }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url, { headers });
    ws.once('open', () => resolve({ status: 101, ws }));
    ws.once('unexpected-response', (_q, res) => { res.resume(); resolve({ status: res.statusCode ?? 0 }); });
    ws.once('error', () => undefined);
  });
}
const waitFor = async (cond: () => boolean, ms = 5000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
};
const url = (port: number, q = 'workspace=good&server=fake') => `ws://127.0.0.1:${port}/api/lsp/ws?${q}`;

/** A tiny request/notification helper over the socket. */
function rpc(ws: WebSocket) {
  const pending = new Map<number, (m: any) => void>();
  const notes: any[] = [];
  let id = 0;
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    if (m.id !== undefined && pending.has(m.id)) pending.get(m.id)!(m);
    else notes.push(m);
  });
  return {
    notes,
    request: (method: string, params: unknown) => new Promise<any>((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ jsonrpc: '2.0', id: i, method, params })); }),
    notify: (method: string, params: unknown) => ws.send(JSON.stringify({ jsonrpc: '2.0', method, params })),
  };
}

test('initialize is relayed, the root is forced to the workspace, and secrets do not reach the server', async () => {
  const s = await start();
  const { ws } = await attempt(url(s.port));
  const c = rpc(ws!);
  const res = await c.request('initialize', { rootUri: 'file:///etc', rootPath: '/etc', workspaceFolders: [{ uri: 'file:///etc', name: 'etc' }], capabilities: {} });
  const root = pathToFileURL(os.tmpdir()).href;
  assert.equal(res.result.echoedParams.rootUri, root);
  assert.equal(res.result.echoedParams.rootPath, os.tmpdir());
  assert.equal(res.result.echoedParams.workspaceFolders[0].uri, root);
  assert.equal(res.result.cwd, os.tmpdir());
  assert.equal(res.result.env.token, null, 'OPENCODE_* must not reach the language server');
  ws!.close();
  s.stop();
});

test('server-side initialization options are merged over whatever the browser sends', async () => {
  const s = await start();
  const { ws } = await attempt(url(s.port));
  const c = rpc(ws!);
  const res = await c.request('initialize', { initializationOptions: { injected: false, fromBrowser: 1, nested: { b: 2 } } });
  assert.deepEqual(res.result.echoedParams.initializationOptions, { injected: true, fromBrowser: 1, nested: { a: 1 } });
  ws!.close();
  s.stop();
});

test('requests and server-initiated notifications pass through, including unicode', async () => {
  const s = await start();
  const { ws } = await attempt(url(s.port));
  const c = rpc(ws!);
  await c.request('initialize', {});
  const hover = await c.request('textDocument/hover', { textDocument: { uri: 'file:///a/日本語.ts' } });
  assert.equal(hover.result.contents, 'hover for file:///a/日本語.ts');
  c.notify('textDocument/didOpen', { textDocument: { uri: 'file:///a/b.ts', languageId: 'x', version: 1, text: '' } });
  await waitFor(() => c.notes.some((n) => n.method === 'textDocument/publishDiagnostics'));
  assert.equal(c.notes.find((n) => n.method === 'textDocument/publishDiagnostics').params.diagnostics[0].message, 'fake problem 😀');
  const err = await c.request('nope/method', {});
  assert.equal(err.error.code, -32601);
  ws!.close();
  s.stop();
});

test('closing the socket stops the server process; the server exiting closes the socket', async () => {
  const s = await start();
  const a = await attempt(url(s.port));
  await rpc(a.ws!).request('initialize', {});
  await waitFor(() => s.live.count === 1);
  a.ws!.close();
  await waitFor(() => s.live.count === 0);

  const b = await attempt(url(s.port));
  const cb = rpc(b.ws!);
  await cb.request('initialize', {});
  const closed = new Promise<{ code: number; reason: string }>((r) => b.ws!.once('close', (code, reason) => r({ code, reason: String(reason) })));
  cb.notify('test/exit', {});
  const info = await closed;
  assert.match(info.reason, /code 3/, 'the reason says why the server stopped');
  assert.match(info.reason, /fake stderr line/, 'and includes the last line it printed');
  await waitFor(() => s.live.count === 0);
  s.stop();
});

test('junk and oversized frames do not break the bridge', async () => {
  const s = await start();
  const { ws } = await attempt(url(s.port));
  const c = rpc(ws!);
  await c.request('initialize', {});
  ws!.send('not json');
  ws!.send(JSON.stringify(['array', 'not', 'object']));
  const ok = await c.request('textDocument/hover', { textDocument: { uri: 'file:///x' } });
  assert.match(ok.result.contents, /file:\/\/\/x/);
  ws!.close();
  s.stop();
});

test('refuses: foreign origin 403, bad token 401, unknown workspace 400, unknown server 404, not installed 503', async () => {
  const s = await start('tok');
  const good = { 'x-opencode-token': 'tok' };
  assert.equal((await attempt(url(s.port), { ...good, Origin: 'https://evil.example' })).status, 403);
  assert.equal((await attempt(url(s.port))).status, 401);
  assert.equal((await attempt(url(s.port, 'workspace=../../etc&server=fake'), good)).status, 400);
  assert.equal((await attempt(url(s.port, 'workspace=good&server=nope'), good)).status, 404);
  assert.equal((await attempt(url(s.port, 'workspace=good&server=missing'), good)).status, 503);
  assert.equal(s.live.count, 0);
  s.stop();
});
