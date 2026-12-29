import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenInjectionUrls } from './backend.ts';

test('the token is attached to http and WebSocket requests to the private backend only', () => {
  assert.deepEqual(tokenInjectionUrls('http://127.0.0.1:41234'), [
    'http://127.0.0.1:41234/*',
    'ws://127.0.0.1:41234/*',
  ]);
});
