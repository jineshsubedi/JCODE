import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExtContents } from '../../../shared/vsxTypes';
import { planRegistrations } from './plan';

const empty = (id: string): ExtContents => ({ id, themes: [], grammars: [], snippets: [], languages: [], warnings: [] });
const known = new Set(['plaintext', 'typescript', 'javascript', 'python']);

test('a language Monaco does not know is registered with its configuration and grammar', () => {
  const ext: ExtContents = {
    ...empty('acme.foo'),
    languages: [{ id: 'foo', aliases: ['Foo'], extensions: ['.foo'], filenames: ['Foofile'], configuration: { comments: { lineComment: '#' } } }],
    grammars: [{ language: 'foo', scopeName: 'source.foo', path: 'g.json', content: '{}' }],
  };
  const p = planRegistrations([ext], known);
  assert.deepEqual(p.languages, [{ id: 'foo', aliases: ['Foo'], extensions: ['.foo'], filenames: ['Foofile'] }]);
  assert.deepEqual(p.configs, [{ languageId: 'foo', json: { comments: { lineComment: '#' } } }]);
  assert.deepEqual(p.tokenizers, [{ languageId: 'foo', scopeName: 'source.foo' }]);
  assert.deepEqual(p.grammarSources, [{ scopeName: 'source.foo', path: 'g.json', content: '{}' }]);
});

test('a language with built-in services (TypeScript) keeps its own tokenizer and configuration, but still gets snippets and file types', () => {
  const ext: ExtContents = {
    ...empty('acme.ts'),
    languages: [{ id: 'typescript', aliases: [], extensions: ['.ts'], filenames: [], configuration: { comments: {} } }],
    grammars: [{ language: 'typescript', scopeName: 'source.ts', path: 'g.json', content: '{}' }],
    snippets: [{ language: 'typescript', json: { Log: { prefix: 'log', body: 'console.log($1)' } } }],
  };
  const p = planRegistrations([ext], known);
  assert.deepEqual(p.languages, []);
  assert.deepEqual(p.configs, []);
  assert.deepEqual(p.tokenizers, []);
  assert.equal(p.snippets[0].languageId, 'typescript');
  assert.equal(p.snippets[0].items[0].label, 'log');
});

test('a language Monaco ships only as a light tokenizer (GraphQL) is not re-registered, but the extension supplies its grammar, config and file types', () => {
  const ext: ExtContents = {
    ...empty('graphql.syntax'),
    languages: [{ id: 'graphql', aliases: [], extensions: ['.graphql', '.gql'], filenames: [], configuration: { comments: { lineComment: '#' } } }],
    grammars: [{ language: 'graphql', scopeName: 'source.graphql', path: 'g.json', content: '{}' }],
  };
  const p = planRegistrations([ext], new Set([...known, 'graphql']));
  assert.deepEqual(p.languages, []);
  assert.deepEqual(p.tokenizers, [{ languageId: 'graphql', scopeName: 'source.graphql' }]);
  assert.deepEqual(p.configs, [{ languageId: 'graphql', json: { comments: { lineComment: '#' } } }]);
  assert.deepEqual(p.fileTypes, [{ id: 'graphql', extensions: ['.graphql', '.gql'], filenames: [] }]);
});

test('two extensions declaring the same new language share one registration with merged file types', () => {
  const a: ExtContents = { ...empty('a.x'), languages: [{ id: 'foo', aliases: ['Foo'], extensions: ['.foo'], filenames: [] }] };
  const b: ExtContents = { ...empty('b.y'), languages: [{ id: 'foo', aliases: ['foo'], extensions: ['.foo', '.fo'], filenames: ['Foofile'] }] };
  const p = planRegistrations([a, b], known);
  assert.equal(p.languages.length, 1);
  assert.deepEqual(p.languages[0], { id: 'foo', aliases: ['Foo', 'foo'], extensions: ['.foo', '.fo'], filenames: ['Foofile'] });
});

test('a grammar in one extension serves a language declared by another', () => {
  const lang: ExtContents = { ...empty('a.lang'), languages: [{ id: 'bar', aliases: [], extensions: ['.bar'], filenames: [] }] };
  const gram: ExtContents = { ...empty('b.gram'), grammars: [{ language: 'bar', scopeName: 'source.bar', path: 'b.json', content: '{}' }] };
  assert.deepEqual(planRegistrations([lang, gram], known).tokenizers, [{ languageId: 'bar', scopeName: 'source.bar' }]);
});

test('grammars without a language (injections, includes) are only kept as sources', () => {
  const ext: ExtContents = { ...empty('a.b'), grammars: [{ scopeName: 'source.inc', path: 'i.json', content: '{}' }] };
  const p = planRegistrations([ext], known);
  assert.deepEqual(p.tokenizers, []);
  assert.equal(p.grammarSources.length, 1);
});

test('themes get stable unique names Monaco accepts (letters, digits, hyphens) and keep their data', () => {
  const ext: ExtContents = { ...empty('acme.pack'), themes: [{ label: 'Night', uiTheme: 'vs-dark', json: { colors: {} } }, { label: 'Night!', uiTheme: 'vs', json: {} }, { label: 'Dark+ (Modern)', uiTheme: 'vs-dark', json: {} }] };
  const p = planRegistrations([ext], known);
  assert.deepEqual(p.themes.map((t) => [t.name, t.label, t.extId, t.uiTheme]), [
    ['vsx-acme-pack-night', 'Night', 'acme.pack', 'vs-dark'],
    ['vsx-acme-pack-night-2', 'Night!', 'acme.pack', 'vs'],
    ['vsx-acme-pack-dark-modern', 'Dark+ (Modern)', 'acme.pack', 'vs-dark'],
  ]);
  for (const t of p.themes) assert.match(t.name, /^[a-z0-9-]+$/i);
});

test('snippet files with nothing usable add no provider; warnings are collected', () => {
  const ext: ExtContents = { ...empty('a.b'), snippets: [{ language: 'python', json: {} }], warnings: ['x is broken'] };
  const p = planRegistrations([ext], known);
  assert.deepEqual(p.snippets, []);
  assert.deepEqual(p.warnings, ['a.b: x is broken']);
});

test('extension-declared file types are exposed for file-type detection', () => {
  const ext: ExtContents = { ...empty('a.b'), languages: [{ id: 'foo', aliases: [], extensions: ['.foo'], filenames: ['Foofile'] }] };
  assert.deepEqual(planRegistrations([ext], known).fileTypes, [{ id: 'foo', extensions: ['.foo'], filenames: ['Foofile'] }]);
});

test('VS Code language ids that Monaco spells differently map to Monaco ids for snippets', () => {
  const snip = { Log: { prefix: 'l', body: 'x' } };
  const ext: ExtContents = { ...empty('a.b'), snippets: [{ language: 'typescriptreact', json: snip }, { language: 'shellscript', json: snip }, { language: 'jsonc', json: snip }] };
  const p = planRegistrations([ext], new Set([...known, 'shell', 'json']));
  assert.deepEqual(p.snippets.map((x) => x.languageId), ['typescript', 'shell', 'json']);
});
