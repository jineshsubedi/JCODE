import test from 'node:test';
import assert from 'node:assert/strict';
import { toLanguageConfiguration } from './langConfig';

test('comments, brackets and pairs convert', () => {
  const c = toLanguageConfiguration({
    comments: { lineComment: '//', blockComment: ['/*', '*/'] },
    brackets: [['{', '}'], ['[', ']']],
    autoClosingPairs: [['{', '}'], { open: '"', close: '"', notIn: ['string', 'comment'] }],
    surroundingPairs: [['(', ')'], { open: '`', close: '`' }],
  });
  assert.deepEqual(c.comments, { lineComment: '//', blockComment: ['/*', '*/'] });
  assert.deepEqual(c.brackets, [['{', '}'], ['[', ']']]);
  assert.deepEqual(c.autoClosingPairs, [{ open: '{', close: '}' }, { open: '"', close: '"', notIn: ['string', 'comment'] }]);
  assert.deepEqual(c.surroundingPairs, [{ open: '(', close: ')' }, { open: '`', close: '`' }]);
});

test('folding markers, word pattern and indentation rules become regular expressions', () => {
  const c = toLanguageConfiguration({
    folding: { markers: { start: '^\\s*#region', end: '^\\s*#endregion' } },
    wordPattern: '(-?\\d*\\.\\d\\w*)|([^\\s]+)',
    indentationRules: { increaseIndentPattern: '\\{\\s*$', decreaseIndentPattern: '^\\s*\\}' },
  });
  assert.ok(c.folding!.markers!.start instanceof RegExp);
  assert.ok(c.folding!.markers!.end.test('#endregion'));
  assert.ok(c.wordPattern!.test('foo-bar'));
  assert.ok(c.indentationRules!.increaseIndentPattern.test('if x {'));
});

test('wordPattern can be an object with flags', () => {
  const c = toLanguageConfiguration({ wordPattern: { pattern: 'abc', flags: 'i' } });
  assert.ok(c.wordPattern!.test('ABC'));
});

test('an invalid regular expression drops only that setting', () => {
  const c = toLanguageConfiguration({ wordPattern: '([', comments: { lineComment: '#' }, indentationRules: { increaseIndentPattern: '(', decreaseIndentPattern: '}' } });
  assert.equal(c.wordPattern, undefined);
  assert.equal(c.indentationRules, undefined);
  assert.deepEqual(c.comments, { lineComment: '#' });
});

test('onEnter rules map their action to Monaco indent actions', () => {
  const c = toLanguageConfiguration({ onEnterRules: [{ beforeText: '^\\s*//', action: { indent: 'none', appendText: '// ' } }, { beforeText: '\\{$', afterText: '^\\}', action: { indent: 'indentOutdent' } }, { beforeText: 'x', action: { indent: 'wat' } }] });
  assert.equal(c.onEnterRules!.length, 2);
  assert.equal(c.onEnterRules![0].action.indentAction, 0);
  assert.equal(c.onEnterRules![0].action.appendText, '// ');
  assert.equal(c.onEnterRules![1].action.indentAction, 2);
  assert.ok(c.onEnterRules![1].afterText instanceof RegExp);
});

test('garbage input gives an empty configuration', () => {
  assert.deepEqual(toLanguageConfiguration(null), {});
  assert.deepEqual(toLanguageConfiguration({ comments: 5, brackets: 'x', autoClosingPairs: [1, ['a']] }), {});
});
