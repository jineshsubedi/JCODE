import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendExtensions, LANGUAGE_OPTIONS, INTEREST_OPTIONS, DESIGNATION_OPTIONS, referencedExtensionIds } from './extensionRecommendations';
import { EXTENSIONS_CATALOG } from '../data/extensionsCatalog';

const empty = { designation: '', interests: [], languages: [] };

test('TypeScript and Python get their language tooling first', () => {
  const ids = recommendExtensions({ ...empty, languages: ['TypeScript / JavaScript', 'Python'] }).map((r) => r.id);
  assert.ok(ids.includes('local-lsp'));
  assert.ok(ids.includes('python-pyright'));
  assert.ok(ids.indexOf('local-lsp') < ids.indexOf('error-lens'));
});

test('empty profile still gets the always-on defaults', () => {
  const ids = recommendExtensions(empty).map((r) => r.id);
  assert.ok(ids.length >= 2);
  assert.ok(ids.includes('error-lens'));
});

test('ids are unique, each has a reason, and the cap is respected', () => {
  const r = recommendExtensions(
    { designation: 'DevOps / SRE', interests: [...INTEREST_OPTIONS], languages: [...LANGUAGE_OPTIONS] },
    10
  );
  assert.ok(r.length <= 10);
  assert.equal(new Set(r.map((x) => x.id)).size, r.length);
  assert.ok(r.every((x) => x.reason.length > 0));
});

test('every id referenced by the mapping exists in the extensions catalog', () => {
  const known = new Set(EXTENSIONS_CATALOG.map((e) => e.id));
  const missing = referencedExtensionIds().filter((id) => !known.has(id));
  assert.deepEqual(missing, []);
});

test('options lists are non-empty and designation includes Student', () => {
  assert.ok(LANGUAGE_OPTIONS.length > 5 && INTEREST_OPTIONS.length > 3);
  assert.ok(DESIGNATION_OPTIONS.includes('Student'));
});
