import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completionKind, fromLspRange, lspLanguageId, markerSeverity, markupToString, pathToUri, problemSeverity, toLspPosition, uriToPath,
} from './convert';

test('paths become file URIs under the workspace root, with escaping', () => {
  assert.equal(pathToUri('file:///work/proj', 'src/a b#1.ts'), 'file:///work/proj/src/a%20b%231.ts');
  assert.equal(pathToUri('file:///work/proj/', '/src/x.ts'), 'file:///work/proj/src/x.ts');
  assert.equal(pathToUri('file:///C:/Users/me/proj', 'lib/日本.ts'), 'file:///C:/Users/me/proj/lib/%E6%97%A5%E6%9C%AC.ts');
});

test('URIs inside the root map back to relative paths; anything else is null', () => {
  assert.equal(uriToPath('file:///work/proj', 'file:///work/proj/src/a%20b.ts'), 'src/a b.ts');
  assert.equal(uriToPath('file:///work/proj', 'file:///work/proj'), null);
  assert.equal(uriToPath('file:///work/proj', 'file:///work/other/x.ts'), null);
  assert.equal(uriToPath('file:///work/proj', 'file:///work/proj-evil/x.ts'), null, 'prefix match must respect the path boundary');
  assert.equal(uriToPath('file:///work/proj', 'file:///work/proj/../secret.ts'), null);
  assert.equal(uriToPath('file:///c%3A/Users/me/p', 'file:///C:/Users/me/p/x.ts'), 'x.ts', 'drive letter case/encoding differences');
});

test('language ids come from the file extension', () => {
  assert.equal(lspLanguageId('a/b.ts'), 'typescript');
  assert.equal(lspLanguageId('a/b.tsx'), 'typescriptreact');
  assert.equal(lspLanguageId('a/b.jsx'), 'javascriptreact');
  assert.equal(lspLanguageId('x.mjs'), 'javascript');
  assert.equal(lspLanguageId('m.py'), 'python');
  assert.equal(lspLanguageId('m.hpp'), 'cpp');
  assert.equal(lspLanguageId('m.h'), 'c');
  assert.equal(lspLanguageId('README.md'), 'markdown');
  assert.equal(lspLanguageId('Makefile'), 'plaintext');
});

test('positions convert between 0-based LSP and 1-based Monaco without touching UTF-16 columns', () => {
  assert.deepEqual(toLspPosition({ lineNumber: 3, column: 8 }), { line: 2, character: 7 });
  assert.deepEqual(
    fromLspRange({ start: { line: 0, character: 2 }, end: { line: 1, character: 5 } }),
    { startLineNumber: 1, startColumn: 3, endLineNumber: 2, endColumn: 6 }
  );
  // "😀" is 2 UTF-16 units in both systems, so the same offset is correct on both sides.
  const line = 'a😀b';
  assert.equal(line.indexOf('b'), 3);
  assert.equal(toLspPosition({ lineNumber: 1, column: line.indexOf('b') + 1 }).character, 3);
});

test('LSP completion kinds map to Monaco kinds', () => {
  assert.equal(completionKind(3), 1); // Function
  assert.equal(completionKind(2), 0); // Method
  assert.equal(completionKind(7), 5); // Class
  assert.equal(completionKind(6), 4); // Variable
  assert.equal(completionKind(14), 17); // Keyword
  assert.equal(completionKind(15), 25); // Snippet
  assert.equal(completionKind(undefined), 18); // Text
  assert.equal(completionKind(999), 18);
});

test('severities map for Monaco markers; the Problems list only takes errors and warnings', () => {
  assert.deepEqual([1, 2, 3, 4, undefined].map((s) => markerSeverity(s)), [8, 4, 2, 1, 8]);
  assert.deepEqual([1, 2, 3, 4, undefined].map((s) => problemSeverity(s)), ['error', 'warning', null, null, 'error']);
});

test('hover/doc markup in every LSP shape becomes markdown text', () => {
  assert.equal(markupToString('plain'), 'plain');
  assert.equal(markupToString({ kind: 'markdown', value: '**b**' }), '**b**');
  assert.equal(markupToString({ language: 'ts', value: 'let x' }), '```ts\nlet x\n```');
  assert.equal(markupToString(['a', { language: 'py', value: 'x = 1' }]), 'a\n\n```py\nx = 1\n```');
  assert.equal(markupToString(null), '');
  assert.equal(markupToString(undefined), '');
});

import { lspWsUrl, monacoLanguageFor } from './convert';

test('socket URL targets the right server and workspace; ws/wss follows the page protocol', () => {
  assert.equal(lspWsUrl({ protocol: 'http:', host: '127.0.0.1:3000' }, 'my ws', 'python'), 'ws://127.0.0.1:3000/api/lsp/ws?workspace=my%20ws&server=python');
  assert.ok(lspWsUrl({ protocol: 'https:', host: 'h' }, 'w', 'go').startsWith('wss://h/'));
});

test('LSP language ids fold back to the Monaco ids the editor uses', () => {
  assert.equal(monacoLanguageFor('typescriptreact'), 'typescript');
  assert.equal(monacoLanguageFor('javascriptreact'), 'javascript');
  assert.equal(monacoLanguageFor('python'), 'python');
});
