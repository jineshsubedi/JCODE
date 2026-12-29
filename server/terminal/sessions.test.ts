import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { createTerminalManager } from './sessions.ts';
import { sanitizedChildEnv } from '../childEnv.ts';

const waitFor = async (cond: () => boolean, ms = 5000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
};
const base = { cwd: os.tmpdir(), cols: 80, rows: 24, env: process.env };

test('a real shell echoes typed input', async () => {
  const mgr = createTerminalManager();
  const t = await mgr.open(base);
  let out = '';
  t.onData((d) => (out += d));
  t.write('echo hello-$((20+22))\n');
  await waitFor(() => out.includes('hello-42'));
  t.kill();
  await waitFor(() => mgr.count() === 0);
});

test('resize tolerates hostile values', async () => {
  const mgr = createTerminalManager();
  const t = await mgr.open(base);
  for (const [c, r] of [[0, 0], [-1, -1], [1e9, 1e9], [Number.NaN, Number.NaN]]) t.resize(c, r);
  t.kill();
  await waitFor(() => mgr.count() === 0);
});

test('exit fires with the shell exit code and the terminal is forgotten', async () => {
  const mgr = createTerminalManager();
  const t = await mgr.open(base);
  let code: number | null = null;
  t.onExit((c) => (code = c));
  t.write('exit 7\n');
  await waitFor(() => code !== null);
  assert.equal(code, 7);
  assert.equal(mgr.count(), 0);
});

test('killAll ends every terminal', async () => {
  const mgr = createTerminalManager();
  await mgr.open(base);
  await mgr.open(base);
  assert.equal(mgr.count(), 2);
  mgr.killAll();
  await waitFor(() => mgr.count() === 0);
});

test('refuses to open more than max terminals', async () => {
  const mgr = createTerminalManager({ max: 2 });
  await mgr.open(base);
  await mgr.open(base);
  await assert.rejects(() => mgr.open(base), /too many terminals/i);
  mgr.killAll();
});

test('reports a clear error when the pty module cannot load', async () => {
  const mgr = createTerminalManager({ loadPty: async () => { throw new Error('boom'); } });
  await assert.rejects(() => mgr.open(base), /terminal support is unavailable.*boom/i);
});

test('the shell does not inherit private-backend variables', async () => {
  const env = sanitizedChildEnv({ ...process.env, OPENCODE_TOKEN: 'secret-token', ELECTRON_RUN_AS_NODE: '1' });
  const mgr = createTerminalManager();
  const t = await mgr.open({ ...base, env });
  let out = '';
  t.onData((d) => (out += d));
  t.write('echo "tok=[$OPENCODE_TOKEN] eran=[$ELECTRON_RUN_AS_NODE]"\n');
  await waitFor(() => out.includes('tok=[] eran=[]'));
  t.kill();
});
