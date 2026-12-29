import test from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import { checkHandshake } from './wsGuard.ts';

const req = (headers: Record<string, string>) => ({ headers }) as unknown as http.IncomingMessage;
const opts = { token: null as string | null, port: 4000 };

test('accepts the app origin and no origin; rejects foreign origin and host', () => {
  assert.deepEqual(checkHandshake(req({ host: '127.0.0.1:4000' }), opts), { ok: true });
  assert.deepEqual(checkHandshake(req({ host: 'localhost:4000', origin: 'http://localhost:4000' }), opts), { ok: true });
  const bad = checkHandshake(req({ host: '127.0.0.1:4000', origin: 'https://evil.example' }), opts);
  assert.deepEqual(bad, { ok: false, status: 403, message: 'Forbidden origin.' });
  assert.equal((checkHandshake(req({ host: 'evil.example' }), opts) as { status: number }).status, 403);
});

test('token is required only when configured, header only', () => {
  const t = { token: 'abc', port: 4000 };
  assert.equal((checkHandshake(req({ host: '127.0.0.1:4000' }), t) as { status: number }).status, 401);
  assert.equal((checkHandshake(req({ host: '127.0.0.1:4000', 'x-opencode-token': 'nope' }), t) as { status: number }).status, 401);
  assert.deepEqual(checkHandshake(req({ host: '127.0.0.1:4000', 'x-opencode-token': 'abc' }), t), { ok: true });
});
