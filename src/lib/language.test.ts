import test from 'node:test';
import assert from 'node:assert/strict';
import { getLanguageFromPath, setExtensionFileTypes } from './language';

test('built-in file types are unchanged', () => {
  assert.equal(getLanguageFromPath('src/a.ts'), 'typescript');
  assert.equal(getLanguageFromPath('x.unknown'), 'plaintext');
});

test('file types declared by installed extensions are recognised by extension and by file name', () => {
  setExtensionFileTypes([{ id: 'foo', extensions: ['.foo', '.FOO2'], filenames: ['Foofile'] }]);
  assert.equal(getLanguageFromPath('a/b.foo'), 'foo');
  assert.equal(getLanguageFromPath('a/b.foo2'), 'foo');
  assert.equal(getLanguageFromPath('deep/dir/Foofile'), 'foo');
  assert.equal(getLanguageFromPath('a.ts'), 'typescript', 'built-ins still win');
  setExtensionFileTypes([]);
  assert.equal(getLanguageFromPath('a/b.foo'), 'plaintext');
});
