import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestGuard } from './auth.ts';

function run(guard: ReturnType<typeof createRequestGuard>, headers: Record<string, string>) {
  let status = 200;
  let nextCalled = false;
  const req = { headers } as never;
  const res = {
    status(n: number) {
      status = n;
      return this;
    },
    json() {
      return this;
    },
  } as never;
  guard(req, res, () => {
    nextCalled = true;
  });
  return { status, nextCalled };
}

test('no token configured: allowed host passes', () => {
  const g = createRequestGuard({ token: null, port: 3000 });
  assert.equal(run(g, { host: 'localhost:3000' }).nextCalled, true);
});

test('token configured but header missing: 401 and next not called', () => {
  const g = createRequestGuard({ token: 's3cret', port: 3000 });
  const r = run(g, { host: '127.0.0.1:3000' });
  assert.equal(r.status, 401);
  assert.equal(r.nextCalled, false);
});

test('wrong token of different and same length: 401', () => {
  const g = createRequestGuard({ token: 's3cret', port: 3000 });
  assert.equal(run(g, { host: '127.0.0.1:3000', 'x-opencode-token': 'wrong' }).status, 401);
  assert.equal(run(g, { host: '127.0.0.1:3000', 'x-opencode-token': 's3cretX' }).status, 401);
  assert.equal(run(g, { host: '127.0.0.1:3000', 'x-opencode-token': 's3creX' }).status, 401);
});

test('foreign Host header is rejected with 403 even with the right token', () => {
  const g = createRequestGuard({ token: 's3cret', port: 3000 });
  const r = run(g, { host: 'evil.example', 'x-opencode-token': 's3cret' });
  assert.equal(r.status, 403);
  assert.equal(r.nextCalled, false);
});

test('correct token and loopback Host on the lazily resolved port passes', () => {
  const g = createRequestGuard({ token: 's3cret', port: () => 4321 });
  const r = run(g, { host: '127.0.0.1:4321', 'x-opencode-token': 's3cret' });
  assert.equal(r.nextCalled, true);
});
