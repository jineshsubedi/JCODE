import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { zipSync, strToU8 } from 'fflate';
import { registerVsxRoutes } from './routes.ts';

const stops: Array<() => void> = [];
test.afterEach(() => stops.splice(0).forEach((s) => s()));

const vsix = (extra: object) =>
  Buffer.from(zipSync({
    'extension/package.json': strToU8(JSON.stringify({ name: 'pack', publisher: 'acme', version: '1.0.0', ...extra })),
    'extension/t.json': strToU8('{"colors":{}}'),
  }));
const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const theme = { contributes: { themes: [{ label: 'T', uiTheme: 'vs', path: './t.json' }] } };

async function start(opts: { bytes?: Buffer; sha?: string; resolve?: () => void } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsx-routes-'));
  const bytes = opts.bytes ?? vsix(theme);
  const calls: string[] = [];
  const BASE = 'https://open-vsx.org';
  const http = {
    getJson: async (u: string) => {
      calls.push(u);
      if (u.includes('/api/-/search')) return { extensions: [{ namespace: 'acme', name: 'pack', version: '1.0.0', displayName: 'Pack', downloadCount: 5 }] };
      if (u === `${BASE}/api/acme/pack`) return { version: '1.0.0', files: { download: `${BASE}/p.vsix`, sha256: `${BASE}/p.sha256` } };
      throw Object.assign(new Error('Not found'), { status: 404 });
    },
    getText: async () => opts.sha ?? sha(bytes),
    getBytes: async () => bytes,
  };
  const app = express();
  app.use(express.json());
  registerVsxRoutes(app, { dir, baseUrl: BASE, http });
  const server = await new Promise<import('node:http').Server>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  stops.push(() => server.close());
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls, dir };
}
const post = (b: string, p: string, body: unknown) => fetch(b + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('search returns hits and refuses an empty query without calling the registry', async () => {
  const s = await start();
  assert.equal((await fetch(`${s.base}/api/extensions/search?q=`)).status, 400);
  assert.deepEqual(s.calls, []);
  const r = await (await fetch(`${s.base}/api/extensions/search?q=pack`)).json();
  assert.equal(r.hits[0].id, 'acme.pack');
});

test('install requires confirmation, then installs, lists and serves contents', async () => {
  const s = await start();
  assert.equal((await post(s.base, '/api/extensions/install', { namespace: 'acme', name: 'pack' })).status, 400);
  assert.deepEqual(s.calls, []);
  const ok = await post(s.base, '/api/extensions/install', { namespace: 'acme', name: 'pack', confirmed: true });
  assert.equal(ok.status, 200);
  const list = await (await fetch(`${s.base}/api/extensions/installed`)).json();
  assert.equal(list.extensions[0].id, 'acme.pack');
  const c = await (await fetch(`${s.base}/api/extensions/installed/acme.pack/contents`)).json();
  assert.equal(c.themes[0].label, 'T');
});

test('bad checksum is a 422 and installs nothing', async () => {
  const s = await start({ sha: 'e'.repeat(64) });
  const r = await post(s.base, '/api/extensions/install', { namespace: 'acme', name: 'pack', confirmed: true });
  assert.equal(r.status, 422);
  assert.match((await r.json()).error, /checksum/i);
  assert.equal((await (await fetch(`${s.base}/api/extensions/installed`)).json()).extensions.length, 0);
});

test('a code-only extension is a 422 with a plain message', async () => {
  const s = await start({ bytes: vsix({ main: './x.js' }) });
  const r = await post(s.base, '/api/extensions/install', { namespace: 'acme', name: 'pack', confirmed: true });
  assert.equal(r.status, 422);
  assert.match((await r.json()).error, /needs code/i);
});

test('invalid ids are rejected before any registry call; unknown extension is a 404', async () => {
  const s = await start();
  assert.equal((await post(s.base, '/api/extensions/install', { namespace: '../x', name: 'p', confirmed: true })).status, 400);
  assert.deepEqual(s.calls, []);
  assert.equal((await post(s.base, '/api/extensions/install', { namespace: 'nope', name: 'nope', confirmed: true })).status, 404);
});

test('uninstall removes it; unknown id is 404; a path-like id never touches the disk', async () => {
  const s = await start();
  await post(s.base, '/api/extensions/install', { namespace: 'acme', name: 'pack', confirmed: true });
  assert.equal((await fetch(`${s.base}/api/extensions/installed/..%2F..%2Fetc`, { method: 'DELETE' })).status, 404);
  assert.equal((await fetch(`${s.base}/api/extensions/installed/acme.pack`, { method: 'DELETE' })).status, 200);
  assert.equal((await fetch(`${s.base}/api/extensions/installed/acme.pack`, { method: 'DELETE' })).status, 404);
});
