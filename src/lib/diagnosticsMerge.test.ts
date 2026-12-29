import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeFileDiagnostics, replaceLspItems } from './diagnosticsMerge';
import type { DiagnosticItem } from '../types/ide';

const d = (path: string, message: string, origin?: 'lsp'): DiagnosticItem => ({ path, line: 1, column: 1, severity: 'error', message, source: 's', origin });

test('without a language server the analyzer result replaces the file\'s items', () => {
  const existing = [d('a.ts', 'old analyzer'), d('b.ts', 'other file')];
  assert.deepEqual(mergeFileDiagnostics(existing, 'a.ts', [d('a.ts', 'new analyzer')], false).map((x) => x.message), ['other file', 'new analyzer']);
});

test('with a language server active, its items survive and the analyzer stays quiet for that file', () => {
  const existing = [d('a.ts', 'from lsp', 'lsp'), d('a.ts', 'stale analyzer'), d('b.ts', 'other')];
  const out = mergeFileDiagnostics(existing, 'a.ts', [d('a.ts', 'new analyzer')], true);
  assert.deepEqual(out.map((x) => x.message).sort(), ['from lsp', 'other']);
});

test('language-server items are dropped when no server is active for the file any more', () => {
  const out = mergeFileDiagnostics([d('a.ts', 'from lsp', 'lsp')], 'a.ts', [d('a.ts', 'analyzer')], false);
  assert.deepEqual(out.map((x) => x.message), ['analyzer']);
});

test('publishing server items replaces that file\'s items and leaves other files alone', () => {
  
  const existing = [d('a.ts', 'old lsp', 'lsp'), d('a.ts', 'analyzer'), d('b.ts', 'b lsp', 'lsp')];
  const out = replaceLspItems(existing, 'a.ts', [d('a.ts', 'new lsp', 'lsp')]);
  assert.deepEqual(out.map((x: DiagnosticItem) => x.message).sort(), ['b lsp', 'new lsp']);
});
