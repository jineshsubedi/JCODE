import test from 'node:test';
import assert from 'node:assert/strict';
import { describeExtension } from './manifest.ts';

const base = { name: 'pack', publisher: 'acme', version: '1.2.3', description: 'A pack' };

test('a theme pack is data-only', () => {
  const d = describeExtension({ ...base, contributes: { themes: [{ label: 'Night', uiTheme: 'vs-dark', path: './themes/night.json' }] } })!;
  assert.equal(d.id, 'acme.pack');
  assert.equal(d.support, 'data');
  assert.equal(d.hasCode, false);
  assert.deepEqual(d.themes, [{ label: 'Night', uiTheme: 'vs-dark', path: 'themes/night.json' }]);
});

test('unknown uiTheme falls back to vs-dark; themes without path or label are dropped', () => {
  const d = describeExtension({ ...base, contributes: { themes: [{ label: 'X', path: './x.json' }, { label: 'NoPath' }, { path: './y.json' }] } })!;
  assert.deepEqual(d.themes.map((t) => [t.label, t.uiTheme]), [['X', 'vs-dark']]);
});

test('a language pack lists languages, grammars and snippets', () => {
  const d = describeExtension({
    ...base,
    contributes: {
      languages: [{ id: 'foo', aliases: ['Foo', 'foo'], extensions: ['.foo'], filenames: ['Foofile'], configuration: './language-configuration.json' }],
      grammars: [{ language: 'foo', scopeName: 'source.foo', path: './syntaxes/foo.tmLanguage.json', embeddedLanguages: { 'meta.embedded': 'javascript' } }],
      snippets: [{ language: 'foo', path: './snippets/foo.json' }],
    },
  })!;
  assert.equal(d.languages[0].configuration, 'language-configuration.json');
  assert.deepEqual(d.languages[0].extensions, ['.foo']);
  assert.equal(d.grammars[0].path, 'syntaxes/foo.tmLanguage.json');
  assert.deepEqual(d.grammars[0].embeddedLanguages, { 'meta.embedded': 'javascript' });
  assert.deepEqual(d.snippets, [{ language: 'foo', path: 'snippets/foo.json' }]);
});

test('data plus main is data-and-code; code with no data is code-only', () => {
  const withBoth = describeExtension({ ...base, main: './out/extension.js', contributes: { snippets: [{ language: 'a', path: './s.json' }] } })!;
  assert.equal(withBoth.support, 'data-and-code');
  assert.equal(withBoth.hasCode, true);
  const codeOnly = describeExtension({ ...base, main: './out/extension.js', contributes: { commands: [{ command: 'x', title: 'X' }] } })!;
  assert.equal(codeOnly.support, 'code-only');
  const browserOnly = describeExtension({ ...base, browser: './web.js', contributes: {} })!;
  assert.equal(browserOnly.support, 'code-only');
});

test('declared paths that are absolute or escape the extension are dropped', () => {
  const d = describeExtension({
    ...base,
    contributes: {
      themes: [{ label: 'A', uiTheme: 'vs', path: '../../etc/passwd' }, { label: 'B', uiTheme: 'vs', path: '/etc/passwd' }, { label: 'C', uiTheme: 'vs', path: 'C:\\win.json' }, { label: 'D', uiTheme: 'vs', path: './ok/../ok2.json' }],
    },
  })!;
  assert.deepEqual(d.themes.map((t) => t.path), ['ok2.json']);
});

test('%key% placeholders resolve through the nls table', () => {
  const d = describeExtension({ ...base, displayName: '%name%', description: '%desc%', contributes: { themes: [{ label: '%t.night%', uiTheme: 'vs-dark', path: './n.json' }] } }, { name: 'Pack', desc: 'Nice', 't.night': 'Night' })!;
  assert.equal(d.name, 'Pack');
  assert.equal(d.description, 'Nice');
  assert.equal(d.themes[0].label, 'Night');
});

test('garbage manifests are refused', () => {
  assert.equal(describeExtension(null), null);
  assert.equal(describeExtension({ name: 'x' }), null);
  assert.equal(describeExtension({ name: '../x', publisher: 'a', version: '1' }), null);
});
