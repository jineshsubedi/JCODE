import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { readVsix, MAX_FILE_BYTES } from './vsix.ts';

const pkg = (extra: object) => ({ name: 'pack', publisher: 'acme', version: '1.0.0', ...extra });
const zip = (entries: Record<string, string | Uint8Array>) =>
  Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v]))));

const themePack = () =>
  zip({
    'extension/package.json': JSON.stringify(pkg({ contributes: { themes: [{ label: 'Night', uiTheme: 'vs-dark', path: './themes/night.json' }] } })),
    'extension/themes/night.json': '{ // c\n "colors": {"editor.background":"#101010"}, "tokenColors": [], }',
    'extension/README.md': '# ignored',
    'extension/node_modules/huge/index.js': 'x'.repeat(100),
  });

test('reads package.json and only the declared data files', () => {
  const r = readVsix(themePack());
  assert.equal(r.description.id, 'acme.pack');
  assert.deepEqual([...r.files.keys()].sort(), ['themes/night.json']);
  assert.match(r.files.get('themes/night.json')!.toString(), /editor\.background/);
});

test('nls placeholders resolve from package.nls.json', () => {
  const z = zip({
    'extension/package.json': JSON.stringify(pkg({ displayName: '%n%', contributes: { snippets: [{ language: 'a', path: './s.json' }] } })),
    'extension/package.nls.json': '{"n":"Nice Pack"}',
    'extension/s.json': '{}',
  });
  assert.equal(readVsix(z).description.name, 'Nice Pack');
});

test('a declared file that is missing is skipped with a warning', () => {
  const z = zip({ 'extension/package.json': JSON.stringify(pkg({ contributes: { snippets: [{ language: 'a', path: './gone.json' }] } })) });
  const r = readVsix(z);
  assert.equal(r.files.size, 0);
  assert.match(r.warnings.join(' '), /gone\.json/);
});

test('theme "include" targets inside the extension are read too', () => {
  const z = zip({
    'extension/package.json': JSON.stringify(pkg({ contributes: { themes: [{ label: 'T', uiTheme: 'vs', path: './t.json' }] } })),
    'extension/t.json': '{"include":"./base/b.json"}',
    'extension/base/b.json': '{"colors":{}}',
  });
  assert.deepEqual([...readVsix(z).files.keys()].sort(), ['base/b.json', 't.json']);
});

test('include that escapes the extension is ignored', () => {
  const z = zip({
    'extension/package.json': JSON.stringify(pkg({ contributes: { themes: [{ label: 'T', uiTheme: 'vs', path: './t.json' }] } })),
    'extension/t.json': '{"include":"../../secret.json"}',
  });
  assert.deepEqual([...readVsix(z).files.keys()], ['t.json']);
});

test('archives without extension/package.json are refused', () => {
  assert.throws(() => readVsix(zip({ 'extension/README.md': 'x' })), /package\.json/);
  assert.throws(() => readVsix(Buffer.from('not a zip at all')), /not a valid|zip/i);
});

test('code-only extensions are returned as described, so the caller can refuse them', () => {
  const z = zip({ 'extension/package.json': JSON.stringify(pkg({ main: './out.js' })) });
  assert.equal(readVsix(z).description.support, 'code-only');
});

test('an oversize declared file is refused', () => {
  const z = zip({
    'extension/package.json': JSON.stringify(pkg({ contributes: { snippets: [{ language: 'a', path: './big.json' }] } })),
    'extension/big.json': 'a'.repeat(MAX_FILE_BYTES + 1),
  });
  assert.throws(() => readVsix(z), /too large/);
});

test('a zip bomb that lies about its size is stopped by actual output, not the header', () => {
  const combined = Buffer.from(zipSync({
    'extension/package.json': strToU8(JSON.stringify(pkg({ contributes: { snippets: [{ language: 'a', path: './b.json' }] } }))),
    'extension/b.json': new Uint8Array(MAX_FILE_BYTES * 4), // compresses to a few KB
  }));
  assert.ok(combined.length < 100_000, 'the archive itself is small');
  let patched = 0;
  for (let i = 0; i + 50 < combined.length; i++) {
    const sig = combined.readUInt32LE(i);
    const local = sig === 0x04034b50;
    if (!local && sig !== 0x02014b50) continue;
    const nameLen = combined.readUInt16LE(i + (local ? 26 : 28));
    const name = combined.subarray(i + (local ? 30 : 46), i + (local ? 30 : 46) + nameLen).toString();
    if (name === 'extension/b.json') {
      combined.writeUInt32LE(10, i + (local ? 22 : 24)); // claim it inflates to 10 bytes
      patched++;
    }
  }
  assert.equal(patched, 2, 'both the local and central headers were falsified');
  assert.throws(() => readVsix(combined), /too large/);
});

test('too many declared files are refused', () => {
  const entries: Record<string, string> = {};
  const snippets = [];
  for (let i = 0; i < 201; i++) {
    entries[`extension/s${i}.json`] = '{}';
    snippets.push({ language: 'a', path: `./s${i}.json` });
  }
  entries['extension/package.json'] = JSON.stringify(pkg({ contributes: { snippets } }));
  assert.throws(() => readVsix(zip(entries)), /too many/i);
});
