import test from 'node:test';
import assert from 'node:assert/strict';
import { createPullTracker } from './pullProgress';

const GB = 1024 ** 3;

test('sums progress across layers and reports totals in GB', () => {
  const t = createPullTracker();
  t.update({ status: 'pulling manifest', completed: null, total: null });
  t.update({ status: 'pulling aaa', completed: 1 * GB, total: 4 * GB });
  t.update({ status: 'pulling bbb', completed: 0, total: 1 * GB });
  assert.deepEqual(t.snapshot(), { completedGb: 1, totalGb: 5 });
  t.update({ status: 'pulling aaa', completed: 4 * GB, total: 4 * GB });
  assert.deepEqual(t.snapshot(), { completedGb: 4, totalGb: 5 });
});

test('ignores events without byte counts and never goes backwards on a repeated layer', () => {
  const t = createPullTracker();
  t.update({ status: 'pulling aaa', completed: 2 * GB, total: 4 * GB });
  t.update({ status: 'verifying sha256 digest', completed: null, total: null });
  t.update({ status: 'pulling aaa', completed: 1 * GB, total: 4 * GB });
  assert.equal(t.snapshot().completedGb, 2);
});

test('empty tracker reports zero', () => {
  assert.deepEqual(createPullTracker().snapshot(), { completedGb: 0, totalGb: 0 });
});
