import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { attachTerminalSocket } from './socket.ts';
import { createTerminalManager } from './sessions.ts';

async function start(token: string | null, extra?: (server: http.Server) => void) {
  const server = http.createServer((_req, res) => res.end('http'));
  const manager = createTerminalManager({ max: 3 });
  let port = 0;
  attachTerminalSocket(server, {
    token,
    port: () => port,
    manager,
    env: process.env,
    resolveCwd: (id) => {
      if (id !== 'good') throw new Error('No such workspace.');
      return os.tmpdir();
    },
  });
  extra?.(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
  return { server, manager, port, stop: () => { manager.killAll(); server.closeAllConnections(); server.close(); } };
}

/** Resolves with the HTTP status of a refused upgrade, or 101 if the socket opened. */
function attempt(url: string, headers: Record<string, string> = {}): Promise<{ status: number; ws?: WebSocket }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url, { headers });
    ws.once('open', () => resolve({ status: 101, ws }));
    ws.once('unexpected-response', (_req, res) => {
      resolve({ status: res.statusCode ?? 0 });
      res.resume();
    });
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

test('a valid handshake gives a working shell and closing the socket kills it', async () => {
  const s = await start(null);
  const { status, ws } = await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good&cols=80&rows=24`);
  assert.equal(status, 101);
  let out = '';
  ws!.on('message', (m) => {
    const msg = JSON.parse(String(m));
    if (msg.type === 'output') out += msg.data;
  });
  ws!.send(JSON.stringify({ type: 'input', data: 'echo sock-$((6*7))\n' }));
  await waitFor(() => out.includes('sock-42'));
  assert.equal(s.manager.count(), 1);
  ws!.close();
  await waitFor(() => s.manager.count() === 0);
  s.stop();
});

test('a foreign Origin is refused (cross-site hijack)', async () => {
  const s = await start(null);
  const r = await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good`, { Origin: 'https://evil.example' });
  assert.equal(r.status, 403);
  assert.equal(s.manager.count(), 0);
  s.stop();
});

test('the app\'s own Origin and a missing Origin are accepted', async () => {
  const s = await start(null);
  const own = await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good`, { Origin: `http://127.0.0.1:${s.port}` });
  assert.equal(own.status, 101);
  own.ws!.close();
  const none = await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good`);
  assert.equal(none.status, 101);
  none.ws!.close();
  await waitFor(() => s.manager.count() === 0);
  s.stop();
});

test('a wrong Host header is refused (DNS rebinding)', async () => {
  const s = await start(null);
  const r = await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good`, { Host: 'evil.example' });
  assert.equal(r.status, 403);
  s.stop();
});

test('when a token is required, missing or wrong is 401 and the right one works', async () => {
  const s = await start('tok-123');
  const url = `ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good`;
  assert.equal((await attempt(url)).status, 401);
  assert.equal((await attempt(url, { 'x-opencode-token': 'nope' })).status, 401);
  const ok = await attempt(url, { 'x-opencode-token': 'tok-123' });
  assert.equal(ok.status, 101);
  ok.ws!.close();
  await waitFor(() => s.manager.count() === 0);
  s.stop();
});

test('an unknown workspace is refused with 400 and nothing is spawned', async () => {
  const s = await start(null);
  assert.equal((await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=../../etc`)).status, 400);
  assert.equal((await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws`)).status, 400);
  assert.equal(s.manager.count(), 0);
  s.stop();
});

test('too many terminals gives 503', async () => {
  const s = await start(null);
  const open: WebSocket[] = [];
  for (let i = 0; i < 3; i++) {
    const r = await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good`);
    assert.equal(r.status, 101);
    open.push(r.ws!);
  }
  assert.equal((await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good`)).status, 503);
  open.forEach((w) => w.close());
  await waitFor(() => s.manager.count() === 0);
  s.stop();
});

test('hostile resize and junk messages do not drop the connection', async () => {
  const s = await start(null);
  const { ws } = await attempt(`ws://127.0.0.1:${s.port}/api/terminal/ws?workspace=good`);
  ws!.send(JSON.stringify({ type: 'resize', cols: -1, rows: 1e12 }));
  ws!.send('not json at all');
  ws!.send(JSON.stringify({ type: 'nonsense' }));
  let out = '';
  ws!.on('message', (m) => { const x = JSON.parse(String(m)); if (x.type === 'output') out += x.data; });
  ws!.send(JSON.stringify({ type: 'input', data: 'echo still-$((1+1))\n' }));
  await waitFor(() => out.includes('still-2'));
  ws!.close();
  await waitFor(() => s.manager.count() === 0);
  s.stop();
});

test('upgrades for other paths are left for other handlers', async () => {
  let seen = false;
  const s = await start(null, (server) => server.on('upgrade', (req) => { if (req.url === '/other') seen = true; }));
  const ws = new WebSocket(`ws://127.0.0.1:${s.port}/other`);
  ws.on('error', () => undefined);
  await waitFor(() => seen);
  ws.terminate();
  s.stop();
});
