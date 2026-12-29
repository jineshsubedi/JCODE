import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildBackendEnv, startBackend } from './backend.ts';

const FIXTURE = `
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
fs.writeFileSync(path.join(process.env.OPENCODE_DATA_DIR, 'pid.txt'), String(process.pid));
fs.writeFileSync(path.join(process.env.OPENCODE_DATA_DIR, 'env-port.txt'), String(process.env.PORT));
const server = http.createServer((req, res) => {
  const ok = req.headers['x-opencode-token'] === process.env.OPENCODE_TOKEN;
  res.statusCode = ok ? 200 : 401;
  res.end('{}');
});
server.listen(Number(process.env.PORT), process.env.HOST, () => {
  process.send({ type: 'ready', port: server.address().port });
});
process.on('disconnect', () => process.exit(0));
`;

function fixtureDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc dir ñ-'));
  fs.writeFileSync(path.join(dir, 'server fixture.cjs'), FIXTURE);
  return dir;
}

test('buildBackendEnv sets the private-backend variables and never LAN access', () => {
  const env = buildBackendEnv({
    baseEnv: { OPENCODE_ALLOW_LAN: '1', KEEP: 'yes' },
    port: 4000,
    token: 'tok',
    dataDir: '/d',
    staticDir: '/s',
  });
  assert.equal(env.NODE_ENV, 'production');
  assert.equal(env.HOST, '127.0.0.1');
  assert.equal(env.PORT, '4000');
  assert.equal(env.OPENCODE_TOKEN, 'tok');
  assert.equal(env.OPENCODE_DATA_DIR, '/d');
  assert.equal(env.OPENCODE_STATIC_DIR, '/s');
  assert.equal(env.ELECTRON_RUN_AS_NODE, '1');
  assert.equal(env.OPENCODE_ALLOW_LAN, undefined);
  assert.equal(env.KEEP, 'yes');
});

test('startBackend works from a path with spaces and non-ASCII, and stop() ends the child', async () => {
  const dir = fixtureDir();
  const dataDir = path.join(dir, 'data');
  fs.mkdirSync(dataDir);
  const backend = await startBackend({
    execPath: process.execPath,
    serverEntry: path.join(dir, 'server fixture.cjs'),
    dataDir,
    staticDir: dir,
  });
  assert.match(backend.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  const ok = await fetch(`${backend.url}/api/system/hardware`, { headers: { 'x-opencode-token': backend.token } });
  assert.equal(ok.status, 200);
  // The backend picks its own port (PORT=0), so another program on a pre-picked port can never be adopted.
  assert.equal(fs.readFileSync(path.join(dataDir, 'env-port.txt'), 'utf8'), '0');
  const pid = Number(fs.readFileSync(path.join(dataDir, 'pid.txt'), 'utf8'));
  backend.stop();
  await new Promise((r) => setTimeout(r, 500));
  assert.throws(() => process.kill(pid, 0));
});

test('startBackend rejects when the child exits immediately', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-exit-'));
  fs.writeFileSync(path.join(dir, 'die.cjs'), 'process.exit(3)');
  await assert.rejects(
    startBackend({ execPath: process.execPath, serverEntry: path.join(dir, 'die.cjs'), dataDir: dir, staticDir: dir })
  );
});

test('startBackend rejects when the child never reports ready (e.g. it hangs)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-hang-'));
  fs.writeFileSync(path.join(dir, 'hang.cjs'), 'setInterval(() => {}, 1000)');
  await assert.rejects(
    startBackend(
      { execPath: process.execPath, serverEntry: path.join(dir, 'hang.cjs'), dataDir: dir, staticDir: dir },
      300
    )
  );
});
