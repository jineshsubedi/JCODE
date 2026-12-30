import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonc } from './jsonc.ts';

test('plain JSON parses', () => assert.deepEqual(parseJsonc('{"a":[1,2]}'), { a: [1, 2] }));

test('BOM, line and block comments and trailing commas are accepted', () => {
  const text = '\uFEFF{\n  // a comment\n  "a": 1, /* inline */\n  "b": [1, 2,],\n}\n';
  assert.deepEqual(parseJsonc(text), { a: 1, b: [1, 2] });
});

test('comment markers and commas inside strings are left alone', () => {
  assert.deepEqual(parseJsonc('{"url":"http://x//y","s":"/* not */","t":"a,]"}'), { url: 'http://x//y', s: '/* not */', t: 'a,]' });
});

test('escaped quotes do not end a string early', () => {
  assert.deepEqual(parseJsonc('{"q":"say \\"//hi\\""}'), { q: 'say "//hi"' });
});

test('invalid JSON still throws', () => assert.throws(() => parseJsonc('{"a":')));
