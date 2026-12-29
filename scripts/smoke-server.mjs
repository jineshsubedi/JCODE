// Starts dist-server/server.cjs and checks it answers with the token and rejects without it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const entry = path.resolve('dist-server/server.cjs');
if (!fs.existsSync(entry)) {
  console.error(`smoke: ${entry} not found. Run npm run build:server first.`);
  process.exit(1);
}

const port = await new Promise((resolve, reject) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
  s.on('error', reject);
});

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opencode-smoke-'));
const child = spawn(process.execPath, [entry], {
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    OPENCODE_TOKEN: 'smoke',
    OPENCODE_DATA_DIR: dataDir,
    OPENCODE_STATIC_DIR: path.resolve('dist'),
  },
  stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
});

let failure = null;
try {
  const url = `http://127.0.0.1:${port}/api/system/hardware`;
  const deadline = Date.now() + 15000;
  let ok = false;
  while (Date.now() < deadline && child.exitCode === null) {
    try {
      const res = await fetch(url, { headers: { 'x-opencode-token': 'smoke' } });
      if (res.ok) {
        ok = true;
        break;
      }
    } catch {
      /* still booting */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!ok) throw new Error('server did not answer 200 with the token within 15 s');
  const noToken = await fetch(url);
  if (noToken.status !== 401) throw new Error(`expected 401 without token, got ${noToken.status}`);
  // The terminal: a real shell works with the token, and foreign origins / missing tokens are refused.
  fs.mkdirSync(path.join(dataDir, 'workspaces', 'smoke'), { recursive: true });
  const wsUrl = `ws://127.0.0.1:${port}/api/terminal/ws?workspace=smoke&cols=80&rows=24`;
  const tryOpen = (headers) =>
    new Promise((resolve) => {
      const ws = new WebSocket(wsUrl, { headers });
      ws.once('open', () => resolve({ status: 101, ws }));
      ws.once('unexpected-response', (_q, res) => {
        res.resume();
        resolve({ status: res.statusCode });
      });
      ws.once('error', () => undefined);
    });
  if ((await tryOpen({})).status !== 401) throw new Error('terminal socket must refuse a missing token');
  if ((await tryOpen({ 'x-opencode-token': 'smoke', Origin: 'https://evil.example' })).status !== 403) {
    throw new Error('terminal socket must refuse a foreign origin');
  }
  const term = await tryOpen({ 'x-opencode-token': 'smoke' });
  if (term.status !== 101) throw new Error(`terminal socket should open, got ${term.status}`);
  const echoed = await new Promise((resolve) => {
    let out = '';
    const timer = setTimeout(() => resolve(false), 8000);
    term.ws.on('message', (m) => {
      const msg = JSON.parse(String(m));
      if (msg.type === 'output') out += msg.data;
      if (out.includes('smoke-pty-42')) {
        clearTimeout(timer);
        resolve(true);
      }
    });
    term.ws.send(JSON.stringify({ type: 'input', data: 'echo smoke-pty-$((6*7))\n' }));
  });
  if (!echoed) throw new Error('terminal did not run a command');
  term.ws.close();
  // The backend must exit by itself when its launcher goes away (no orphans).
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.disconnect();
  const result = await Promise.race([exited.then(() => 'exited'), new Promise((r) => setTimeout(() => r('alive'), 5000))]);
  if (result !== 'exited') throw new Error('backend did not exit after its launcher disconnected');
  console.log('smoke: OK');
} catch (err) {
  failure = err;
} finally {
  child.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
if (failure) {
  console.error('smoke: FAILED:', failure.message);
  process.exit(1);
}
