import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { exitWhenParentGone, reportReady } from './lifecycle.ts';
import { sanitizedChildEnv } from './childEnv.ts';

test('reportReady sends the bound port to the parent over IPC', () => {
  const sent: unknown[] = [];
  reportReady(4321, { send: (m: unknown) => sent.push(m) } as never);
  assert.deepEqual(sent, [{ type: 'ready', port: 4321 }]);
});

test('reportReady is a no-op without an IPC channel', () => {
  assert.doesNotThrow(() => reportReady(1, {} as never));
});

test('exitWhenParentGone exits when the IPC channel disconnects', () => {
  const proc = Object.assign(new EventEmitter(), { connected: true }) as never as NodeJS.Process;
  let code: number | undefined;
  exitWhenParentGone(proc, (c) => {
    code = c;
  });
  (proc as unknown as EventEmitter).emit('disconnect');
  assert.equal(code, 0);
});

test('sanitizedChildEnv strips private-backend variables but keeps the rest', () => {
  const env = sanitizedChildEnv({
    PATH: '/bin',
    OPENCODE_TOKEN: 't',
    OPENCODE_DATA_DIR: '/d',
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'production',
    PORT: '4000',
    HOST: '127.0.0.1',
  });
  assert.deepEqual(env, { PATH: '/bin' });
});

test('sanitizedChildEnv keeps PORT/NODE_ENV in plain dev (no private token)', () => {
  const env = sanitizedChildEnv({ PORT: '3001', NODE_ENV: 'development', PATH: '/bin' });
  assert.equal(env.PORT, '3001');
  assert.equal(env.NODE_ENV, 'development');
});
