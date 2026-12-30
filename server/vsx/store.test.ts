import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { createExtensionStore } from './store.ts';

const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const zip = (entries: Record<string, string>) => Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, strToU8(v)]))));
const pkg = (extra: object, version = '1.0.0') => JSON.stringify({ name: 'pack', publisher: 'acme', version, ...extra });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vsx-store-'));

const themeVsix = (version = '1.0.0') =>
  zip({
    'extension/package.json': pkg({ contributes: { themes: [{ label: 'Night', uiTheme: 'vs-dark', path: './t.json' }] } }, version),
    'extension/t.json': '{"include":"./base.json","colors":{"editor.background":"#000"},"tokenColors":[{"scope":"a","settings":{"foreground":"#111"}}]}',
    'extension/base.json': '{"colors":{"editor.foreground":"#fff","editor.background":"#222"},"tokenColors":[{"scope":"b","settings":{"foreground":"#222"}}]}',
    'extension/node_modules/x/index.js': 'evil()',
  });

test('install writes only declared files and lists the extension', async () => {
  const dir = tmp();
  const store = createExtensionStore(dir);
  const bytes = themeVsix();
  const d = await store.install(bytes, sha(bytes));
  assert.equal(d.id, 'acme.pack');
  const files: string[] = [];
  const walk = (p: string) => fs.readdirSync(p, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(p, e.name)) : files.push(path.relative(dir, path.join(p, e.name)))));
  walk(dir);
  assert.ok(!files.some((f) => f.includes('node_modules') || f.includes('evil')), files.join(', '));
  assert.deepEqual(store.list().map((e) => [e.id, e.version, e.support]), [['acme.pack', '1.0.0', 'data']]);
});

test('a wrong sha256 installs nothing', async () => {
  const dir = tmp();
  const store = createExtensionStore(dir);
  await assert.rejects(() => store.install(themeVsix(), 'f'.repeat(64)), /checksum/i);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.deepEqual(store.list(), []);
});

test('a code-only extension is refused with a clear message and installs nothing', async () => {
  const dir = tmp();
  const store = createExtensionStore(dir);
  const bytes = zip({ 'extension/package.json': pkg({ main: './x.js', contributes: { commands: [] } }) });
  await assert.rejects(() => store.install(bytes, sha(bytes)), (e: any) => e.code === 'unsupported' && /needs code/i.test(e.message));
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('reinstalling replaces the previous version atomically', async () => {
  const dir = tmp();
  const store = createExtensionStore(dir);
  const v1 = themeVsix('1.0.0');
  const v2 = themeVsix('2.0.0');
  await store.install(v1, sha(v1));
  await store.install(v2, sha(v2));
  assert.deepEqual(store.list().map((e) => e.version), ['2.0.0']);
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.startsWith('.')), []);
});

test('contents merges theme include (child overrides colors, token rules appended after the base)', async () => {
  const store = createExtensionStore(tmp());
  const b = themeVsix();
  await store.install(b, sha(b));
  const c = store.contents('acme.pack')!;
  const t = c.themes[0].json as { colors: Record<string, string>; tokenColors: Array<{ scope: string }> };
  assert.deepEqual(t.colors, { 'editor.background': '#000', 'editor.foreground': '#fff' });
  assert.deepEqual(t.tokenColors.map((r) => r.scope), ['b', 'a']);
});

test('contents returns grammars, snippets and language configuration; a broken JSON file becomes a warning', async () => {
  const store = createExtensionStore(tmp());
  const b = zip({
    'extension/package.json': pkg({
      contributes: {
        languages: [{ id: 'foo', extensions: ['.foo'], configuration: './lc.json' }],
        grammars: [{ language: 'foo', scopeName: 'source.foo', path: './g.tmLanguage.json' }],
        snippets: [{ language: 'foo', path: './s.json' }, { language: 'foo', path: './bad.json' }],
      },
    }),
    'extension/lc.json': '{ // c\n "comments": {"lineComment": "#"}, }',
    'extension/g.tmLanguage.json': '{"scopeName":"source.foo","patterns":[]}',
    'extension/s.json': '{"Log":{"prefix":"log","body":["console.log($1)"]}}',
    'extension/bad.json': '{oops',
  });
  await store.install(b, sha(b));
  const c = store.contents('acme.pack')!;
  assert.deepEqual((c.languages[0].configuration as any).comments, { lineComment: '#' });
  assert.equal(c.grammars[0].path, 'g.tmLanguage.json');
  assert.match(c.grammars[0].content, /source\.foo/);
  assert.equal(c.snippets.length, 1);
  assert.match(c.warnings.join(' '), /bad\.json/);
});

test('remove deletes the extension; ids that could escape the folder are ignored', async () => {
  const dir = tmp();
  const store = createExtensionStore(dir);
  const b = themeVsix();
  await store.install(b, sha(b));
  const sentinel = path.join(path.dirname(dir), 'keep.txt');
  fs.writeFileSync(sentinel, 'x');
  assert.equal(store.remove('../keep.txt'), false);
  assert.equal(store.remove('..'), false);
  assert.ok(fs.existsSync(sentinel));
  assert.equal(store.remove('acme.pack'), true);
  assert.deepEqual(store.list(), []);
  assert.equal(store.contents('acme.pack'), null);
  fs.rmSync(sentinel);
});
