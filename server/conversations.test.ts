import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TITLE,
  appendMessage,
  createConversation,
  deleteConversation,
  migrateLegacyChat,
  pruneConversations,
  renameConversation,
  summarize,
  titleFromMessage,
  type StoredMessage,
} from './conversations.ts';

const msg = (id: string, role: StoredMessage['role'], content: string): StoredMessage => ({
  id,
  role,
  content,
  mode: 'chat',
  timestamp: '2026-01-01T00:00:00.000Z',
});

test('titleFromMessage uses the first line, collapses spaces and truncates', () => {
  assert.equal(titleFromMessage('  Explain   this\nsecond line'), 'Explain this');
  assert.equal(titleFromMessage(''), DEFAULT_TITLE);
  const long = titleFromMessage('x'.repeat(100));
  assert.ok(long.length <= 48 && long.endsWith('…'));
});

test('legacy flat history migrates into one "Previous chat" and is cleared (nothing lost)', () => {
  const legacy = [msg('1', 'user', 'hi'), msg('2', 'assistant', 'hello')];
  const r = migrateLegacyChat([], legacy, '2026-01-02T00:00:00.000Z');
  assert.equal(r.conversations.length, 1);
  assert.equal(r.conversations[0].title, 'Previous chat');
  assert.deepEqual(r.conversations[0].messages.map((m) => m.id), ['1', '2']);
  assert.deepEqual(r.legacy, []);
});

test('migration does nothing when conversations already exist or legacy is empty', () => {
  const existing = createConversation([], 'c1', '2026-01-01T00:00:00.000Z');
  const r = migrateLegacyChat(existing, [msg('1', 'user', 'x')], 'now');
  assert.equal(r.conversations.length, 1);
  assert.equal(r.conversations[0].id, 'c1');
  assert.equal(migrateLegacyChat([], [], 'now').conversations.length, 0);
});

test('appendMessage auto-titles from the first user message only and bumps updatedAt', () => {
  let list = createConversation([], 'c1', '2026-01-01T00:00:00.000Z');
  list = appendMessage(list, 'c1', msg('1', 'user', 'How do I sort a list?'), '2026-01-03T00:00:00.000Z');
  assert.equal(list[0].title, 'How do I sort a list?');
  assert.equal(list[0].updatedAt, '2026-01-03T00:00:00.000Z');
  list = appendMessage(list, 'c1', msg('2', 'user', 'Another question'), '2026-01-04T00:00:00.000Z');
  assert.equal(list[0].title, 'How do I sort a list?');
});

test('appendMessage caps messages at 200 and rejects unknown conversations', () => {
  let list = createConversation([], 'c1', 't');
  for (let i = 0; i < 205; i++) list = appendMessage(list, 'c1', msg(String(i), 'assistant', 'x'), 't');
  assert.equal(list[0].messages.length, 200);
  assert.equal(list[0].messages[0].id, '5');
  assert.throws(() => appendMessage(list, 'nope', msg('z', 'user', 'x'), 't'), /not found/i);
});

test('rename trims and falls back to the default title; delete removes; deleting last leaves empty list', () => {
  let list = createConversation([], 'c1', 't');
  list = renameConversation(list, 'c1', '  My chat  ');
  assert.equal(list[0].title, 'My chat');
  list = renameConversation(list, 'c1', '   ');
  assert.equal(list[0].title, DEFAULT_TITLE);
  list = deleteConversation(list, 'c1');
  assert.deepEqual(list, []);
  assert.deepEqual(deleteConversation(list, 'missing'), []);
});

test('prune keeps the most recently updated 50; summarize sorts newest first without messages', () => {
  let list = [] as ReturnType<typeof createConversation>;
  for (let i = 0; i < 55; i++) list = createConversation(list, `c${i}`, `2026-01-01T00:00:${String(i).padStart(2, '0')}.000Z`);
  const pruned = pruneConversations(list);
  assert.equal(pruned.length, 50);
  assert.ok(!pruned.some((c) => c.id === 'c0'));
  const s = summarize(pruned);
  assert.equal(s[0].id, 'c54');
  assert.equal((s[0] as unknown as { messages?: unknown }).messages, undefined);
  assert.equal(s[0].messageCount, 0);
});

test('migrated conversation id is stable across reads (so it can be opened before it is first saved)', () => {
  const legacy = [msg('1', 'user', 'hi')];
  const a = migrateLegacyChat([], legacy, '2026-01-02T00:00:00.000Z');
  const b = migrateLegacyChat([], legacy, '2026-06-09T12:34:56.000Z');
  assert.equal(a.conversations[0].id, b.conversations[0].id);
});
