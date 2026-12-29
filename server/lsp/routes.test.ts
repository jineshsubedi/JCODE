import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { registerLspRoutes } from './routes.ts';
import { LSP_SERVERS } from './servers.ts';

const servers: Array<() => void> = [];
test.afterEach(() => { servers.splice(0).forEach((stop) => stop()); });

async function start(over: Partial<Parameters<typeof registerLspRoutes>[1]> = {}) {
  const app = express();
  app.use(express.json());
  const installed: string[] = [];
  registerLspRoutes(app, {
    dataDir: '/data',
    resolveCwd: (id) => {
      if (id !== 'good') throw new Error('No such workspace.');
      return '/work/good';
    },
    resolve: (def) => (def.id === 'go' ? { source: 'path', command: '/usr/bin/gopls', args: [], viaNode: false } : null),
    install: async (def) => { installed.push(def.id); },
    ...over,
  });
  const server = await new Promise<import('node:http').Server>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const stop = () => server.close();
  servers.push(stop);
  return { base, installed, stop };
}
const post = (base: string, p: string, body: unknown) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('lists every server with status, source, installability and the workspace root', async () => {
  const s = await start();
  const r = await (await fetch(`${s.base}/api/lsp/servers?workspace=good`)).json();
  assert.equal(r.rootUri, 'file:///work/good');
  assert.equal(r.servers.length, LSP_SERVERS.length);
  const go = r.servers.find((x: any) => x.id === 'go');
  assert.deepEqual({ status: go.status, source: go.source, installable: go.installable }, { status: 'ready', source: 'path', installable: false });
  const py = r.servers.find((x: any) => x.id === 'python');
  assert.deepEqual({ status: py.status, source: py.source, installable: py.installable }, { status: 'not-installed', source: null, installable: true });
  assert.ok(py.hint.length > 0);
  assert.deepEqual(py.packages, [{ name: 'pyright', version: '1.1.414' }]);
  assert.deepEqual(go.packages, []);
  s.stop();
});

test('an unknown workspace is a 400', async () => {
  const s = await start();
  assert.equal((await fetch(`${s.base}/api/lsp/servers?workspace=nope`)).status, 400);
  s.stop();
});

test('install needs explicit confirmation and a known, installable server', async () => {
  const s = await start();
  assert.equal((await post(s.base, '/api/lsp/install', { id: 'python' })).status, 400);
  assert.equal((await post(s.base, '/api/lsp/install', { id: 'python', confirmed: false })).status, 400);
  assert.equal((await post(s.base, '/api/lsp/install', { id: 'nope', confirmed: true })).status, 404);
  assert.equal((await post(s.base, '/api/lsp/install', { id: 'go', confirmed: true })).status, 400);
  assert.deepEqual(s.installed, []);
  s.stop();
});

test('a confirmed install runs the installer for that server only', async () => {
  const s = await start();
  const res = await post(s.base, '/api/lsp/install', { id: 'python', confirmed: true, packages: ['evil'] });
  assert.equal(res.status, 200);
  assert.deepEqual(s.installed, ['python']);
  s.stop();
});

test('installer failures surface their message and a second concurrent install is refused', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let calls = 0;
  const s = await start({ install: async () => { calls++; if (calls === 1) await gate; else throw new Error('boom'); } });
  const first = post(s.base, '/api/lsp/install', { id: 'python', confirmed: true });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal((await post(s.base, '/api/lsp/install', { id: 'python', confirmed: true })).status, 409);
  release();
  assert.equal((await first).status, 200);
  const failed = await post(s.base, '/api/lsp/install', { id: 'python', confirmed: true });
  assert.equal(failed.status, 500);
  assert.match((await failed.json()).error, /boom/);
  s.stop();
});
