import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('readLocalStore creates a fresh data dir and returns defaults', async () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ocs-store-')), 'not-yet-created');
  process.env.OPENCODE_DATA_DIR = dir;
  const { readLocalStore } = await import('./store.ts');
  const store = readLocalStore();
  assert.ok(store.settings);
  assert.ok(fs.existsSync(dir));
});
