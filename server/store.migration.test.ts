import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('an existing flat chat history is migrated into one "Previous chat" conversation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ocs-mig-'));
  const legacy = Array.from({ length: 3 }, (_, i) => ({
    id: `m${i}`,
    role: i % 2 ? 'assistant' : 'user',
    content: `message ${i}`,
    mode: 'chat',
    timestamp: `2026-01-0${i + 1}T00:00:00.000Z`,
  }));
  fs.writeFileSync(path.join(dir, 'store.json'), JSON.stringify({ chatHistory: legacy }));
  process.env.OPENCODE_DATA_DIR = dir;
  const { readLocalStore, writeLocalStore } = await import('./store.ts');
  const store = readLocalStore();
  assert.equal(store.conversations.length, 1);
  assert.equal(store.conversations[0].title, 'Previous chat');
  assert.deepEqual(store.conversations[0].messages.map((m) => m.id), ['m0', 'm1', 'm2']);
  assert.deepEqual(store.chatHistory, []);
  writeLocalStore(store);
  const again = readLocalStore();
  assert.equal(again.conversations.length, 1);
  assert.equal(again.conversations[0].messages.length, 3);
});
