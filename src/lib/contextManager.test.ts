import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateTokens, selectRelevantContext } from './contextManager';

test('estimateTokens scales roughly with text length', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens('abcd'), 1);
  assert.equal(estimateTokens('a'.repeat(400)), 100);
});

test('selectRelevantContext prioritizes active file and prompt matches within token budget', () => {
  const result = selectRelevantContext(
    [
      { path: 'src/unrelated.ts', content: 'x'.repeat(2000), isActive: false, isOpenTab: false },
      { path: 'src/auth/session.ts', content: 'export function verifySession() {}', isActive: false, isOpenTab: false },
      { path: 'src/index.ts', content: 'export const app = true;', isActive: true, isOpenTab: true },
    ],
    'fix verifySession bug',
    600
  );
  assert.ok(result.included.some((f) => f.path === 'src/index.ts'));
  assert.ok(result.included.some((f) => f.path === 'src/auth/session.ts'));
  assert.ok(result.excluded.some((f) => f.path === 'src/unrelated.ts'));
  assert.ok(result.totalTokens <= 600);
});
