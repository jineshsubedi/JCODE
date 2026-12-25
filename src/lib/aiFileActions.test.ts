import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAiFileActions, sanitizeAiRelativePath } from './aiFileActions.ts';

test('parses XML <file> create and update proposals including nested fences', () => {
  const reply = [
    'I will create a helper and update the entry file.',
    '<file path="src/utils/math.ts" action="create">',
    '```ts',
    'export const add = (a: number, b: number) => a + b;',
    '```',
    '</file>',
    '<file path="src/index.ts" action="update">',
    "import { add } from './utils/math.ts';",
    'console.log(add(2, 3));',
    '</file>',
  ].join('\n');

  const actions = parseAiFileActions(reply);
  assert.equal(actions.length, 2);
  assert.equal(actions[0].path, 'src/utils/math.ts');
  assert.equal(actions[0].action, 'create');
  assert.equal(actions[0].content, 'export const add = (a: number, b: number) => a + b;\n');
  assert.equal(actions[1].path, 'src/index.ts');
  assert.equal(actions[1].action, 'update');
});

test('parses fenced blocks with path= header or first-line file comment', () => {
  const reply = [
    '```ts path=src/greet.ts',
    'export const hi = () => "hi";',
    '```',
    '```python',
    '# file: scripts/run.py',
    'print("ok")',
    '```',
  ].join('\n');

  const actions = parseAiFileActions(reply);
  assert.equal(actions.length, 2);
  assert.equal(actions[0].path, 'src/greet.ts');
  assert.equal(actions[1].path, 'scripts/run.py');
  assert.equal(actions[1].content, 'print("ok")\n');
});

test('rejects absolute paths and parent traversal attempts', () => {
  assert.equal(sanitizeAiRelativePath('/etc/passwd'), null);
  assert.equal(sanitizeAiRelativePath('../secret.env'), null);
  assert.equal(sanitizeAiRelativePath('src/../../outside.ts'), null);
  assert.equal(sanitizeAiRelativePath('C:\\Windows\\System32\\cmd.exe'), null);

  const actions = parseAiFileActions('<file path="../evil.ts" action="create">bad</file>');
  assert.equal(actions.length, 0);
});

test('deduplicates repeated file paths keeping latest proposal', () => {
  const reply = [
    '<file path="src/a.ts" action="create">const v = 1;</file>',
    '<file path="src/a.ts" action="update">const v = 2;</file>',
  ].join('\n');

  const actions = parseAiFileActions(reply);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].content, 'const v = 2;\n');
});

test('returns empty array for plain chat answers with no file paths', () => {
  const reply = 'Here is an example:\n```ts\nconst x = 42;\n```';
  assert.deepEqual(parseAiFileActions(reply), []);
});
