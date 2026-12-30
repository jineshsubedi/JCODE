import test from 'node:test';
import assert from 'node:assert/strict';
import { toSnippetItems } from './snippets';

test('one item per prefix; arrays of body lines join with newlines', () => {
  const items = toSnippetItems({
    'For Loop': { prefix: ['for', 'forloop'], body: ['for (const ${1:x} of ${2:xs}) {', '\t$0', '}'], description: 'A loop' },
    Log: { prefix: 'log', body: 'console.log($1)' },
  });
  assert.deepEqual(items.map((i) => i.label), ['for', 'forloop', 'log']);
  assert.equal(items[0].body, 'for (const ${1:x} of ${2:xs}) {\n\t$0\n}');
  assert.equal(items[0].name, 'For Loop');
  assert.equal(items[0].description, 'A loop');
  assert.equal(items[2].description, undefined);
});

test('entries without prefix or body, or of the wrong type, are skipped', () => {
  const items = toSnippetItems({ a: { body: 'x' }, b: { prefix: 'b' }, c: 5, d: { prefix: 7, body: 'x' }, e: { prefix: 'ok', body: 'y' } });
  assert.deepEqual(items.map((i) => i.label), ['ok']);
  assert.deepEqual(toSnippetItems(null), []);
  assert.deepEqual(toSnippetItems([1, 2]), []);
});
