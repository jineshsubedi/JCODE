import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { buildBackendEnv, findFreePort, startBackend } from './backend.ts';

const FIXTURE = `
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
fs.writeFileSync(path.join(process.env.OPENCODE_DATA_DIR, 'pid.txt'), String(process.pid));
http.createServer((req, res) => {
  const ok = req.headers['x-opencode-token'] === process.env.OPENCODE_TOKEN;
  res.statusCode = ok ? 200 : 401;
  res.end('{}');
}).listen(Number(process.env.PORT), process.env.HOST);
`;

function fixtureDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc dir ñ-'));
  fs.writeFileSync(path.join(dir, 'server fixture.cjs'), FIXTURE);
  return dir;
}

test('findFreePort avoids a port that is already taken', async () => {
  const blocker = net.createServer();
  await new Promise<void>((r) => blocker.listen(0, '127.0.0.1', r));
  const taken = (blocker.address() as net.AddressInfo).port;
  try {
    const p = await findFreePort();
    assert.ok(p >= 1024 && p <= 65535);
    assert.notEqual(p, taken);
  } finally {
    blocker.close();
  }
});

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
