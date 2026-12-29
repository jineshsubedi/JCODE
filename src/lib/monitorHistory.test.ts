import test from 'node:test';
import assert from 'node:assert/strict';
import { pushSample } from './monitorHistory';

test('pushSample appends in order and caps at max (default 60)', () => {
  let h: number[] = [];
  for (let i = 0; i < 75; i++) h = pushSample(h, i);
  assert.equal(h.length, 60);
  assert.equal(h[0], 15);
  assert.equal(h[59], 74);
});

test('pushSample does not mutate the input array', () => {
  const a = [1, 2];
  const b = pushSample(a, 3, 5);
  assert.deepEqual(a, [1, 2]);
  assert.deepEqual(b, [1, 2, 3]);
});
