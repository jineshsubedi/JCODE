import test from 'node:test';
import assert from 'node:assert/strict';
import { loadInstalled, INSTALLED_STORAGE_KEY } from './installedExtensions';
import { EXTENSIONS_CATALOG } from '../data/extensionsCatalog';

const store = (value: string | null) => ({ getItem: (k: string) => (k === INSTALLED_STORAGE_KEY ? value : null) });

test('no storage or empty value gives catalog defaults', () => {
  const d = loadInstalled(null);
  assert.equal(Object.keys(d).length, EXTENSIONS_CATALOG.length);
  for (const e of EXTENSIONS_CATALOG) assert.equal(d[e.id], e.defaultInstalled);
  assert.deepEqual(loadInstalled(store(null)), d);
});

test('corrupt JSON falls back to defaults', () => {
  assert.deepEqual(loadInstalled(store('{not json')), loadInstalled(null));
});

test('saved values override defaults and unknown ids are kept', () => {
  const id = EXTENSIONS_CATALOG.find((e) => !e.defaultInstalled)!.id;
  const d = loadInstalled(store(JSON.stringify({ [id]: true, 'gone-ext': true })));
  assert.equal(d[id], true);
  assert.equal(d['gone-ext'], true);
});

test('non-object saved JSON (array, number) is ignored', () => {
  assert.deepEqual(loadInstalled(store('[1,2]')), loadInstalled(null));
  assert.deepEqual(loadInstalled(store('5')), loadInstalled(null));
});
