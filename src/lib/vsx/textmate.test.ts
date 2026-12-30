import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTextMateTokenizer, MAX_LINE_LENGTH } from './textmate';

const wasm = fs.readFileSync('node_modules/vscode-oniguruma/release/onig.wasm');
const wasmBuffer = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer;

const mini = {
  scopeName: 'source.mini',
  patterns: [
    { match: '\\b(let|const)\\b', name: 'keyword.control.mini' },
    { begin: '"', end: '"', name: 'string.quoted.double.mini', patterns: [{ match: '\\$\\{[^}]*\\}', name: 'meta.embedded.mini' }] },
    { match: '#.*$', name: 'comment.line.mini' },
    { include: 'source.other' },
  ],
};
const other = { scopeName: 'source.other', patterns: [{ match: '\\b\\d+\\b', name: 'constant.numeric.other' }] };

async function provider() {
  const t = await createTextMateTokenizer({
    wasm: wasmBuffer,
    grammars: [
      { scopeName: 'source.mini', path: 'mini.tmLanguage.json', content: JSON.stringify(mini) },
      { scopeName: 'source.other', path: 'other.tmLanguage.json', content: JSON.stringify(other) },
    ],
  });
  return (await t.createProvider('source.mini'))!;
}
const scopesOf = (tokens: Array<{ startIndex: number; scopes: string }>, line: string) =>
  tokens.map((t, i) => [line.slice(t.startIndex, tokens[i + 1]?.startIndex ?? line.length), t.scopes]);

test('tokenizes a line into scopes the theme can match by prefix', async () => {
  const p = await provider();
  const line = 'let x = "a" # note';
  const { tokens } = p.tokenize(line, p.getInitialState());
  const m = Object.fromEntries(scopesOf(tokens, line).map(([text, scope]) => [text, scope]));
  assert.equal(m['let'], 'keyword.control.mini');
  assert.equal(m['"a"'], 'string.quoted.double.mini');
  assert.equal(m['# note'], 'comment.line.mini');
});

test('state carries across lines (multi-line string)', async () => {
  const p = await provider();
  const l1 = 'x = "abc';
  const r1 = p.tokenize(l1, p.getInitialState());
  const l2 = 'def" let';
  const r2 = p.tokenize(l2, r1.endState);
  const m = scopesOf(r2.tokens, l2);
  assert.equal(m[0][1], 'string.quoted.double.mini');
  assert.ok(m.some(([text, scope]) => /let/.test(String(text)) && scope === 'keyword.control.mini'));
});

test('rules included from another installed grammar work', async () => {
  const p = await provider();
  const { tokens } = p.tokenize('x 42', p.getInitialState());
  assert.ok(tokens.some((t) => t.scopes === 'constant.numeric.other'));
});

test('the most specific non-meta scope is used so theme rules keep matching', async () => {
  const p = await provider();
  const line = '"a ${b} c"';
  const { tokens } = p.tokenize(line, p.getInitialState());
  const inner = scopesOf(tokens, line).find(([text]) => String(text).includes('${b}'))!;
  assert.equal(inner[1], 'string.quoted.double.mini');
});

test('very long lines are not scanned and leave the state untouched', async () => {
  const p = await provider();
  const initial = p.getInitialState();
  const r = p.tokenize('a'.repeat(MAX_LINE_LENGTH + 1), initial);
  assert.deepEqual(r.tokens, [{ startIndex: 0, scopes: '' }]);
  assert.ok(r.endState.equals(initial));
});

test('an unknown scope name gives no provider; a broken grammar is skipped, not thrown', async () => {
  const t = await createTextMateTokenizer({ wasm: wasmBuffer, grammars: [{ scopeName: 'source.bad', path: 'bad.json', content: '{oops' }] });
  assert.equal(await t.createProvider('source.nope'), null);
  assert.equal(await t.createProvider('source.bad'), null);
});

test('XML plist grammars (.tmLanguage) are understood too', async () => {
  const plist = `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>
    <key>scopeName</key><string>source.pl</string>
    <key>patterns</key><array><dict><key>match</key><string>\\bfoo\\b</string><key>name</key><string>keyword.pl</string></dict></array>
  </dict></plist>`;
  const t = await createTextMateTokenizer({ wasm: wasmBuffer, grammars: [{ scopeName: 'source.pl', path: 'x.tmLanguage', content: plist }] });
  const p = (await t.createProvider('source.pl'))!;
  const { tokens } = p.tokenize('foo', p.getInitialState());
  assert.equal(tokens[0].scopes, 'keyword.pl');
});
