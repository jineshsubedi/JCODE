import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadServerConfig } from './config.ts';

const cwd = path.resolve('/x');

test('defaults: loopback host, port 3000, no token, paths under cwd', () => {
  const c = loadServerConfig({}, cwd);
  assert.equal(c.host, '127.0.0.1');
  assert.equal(c.port, 3000);
  assert.equal(c.token, null);
  assert.equal(c.dataDir, path.join(cwd, '.opencode'));
  assert.equal(c.workspacesRoot, path.join(cwd, 'workspaces'));
  assert.equal(c.staticDir, path.join(cwd, 'dist'));
  assert.equal(c.isProduction, false);
});

test('HOST=0.0.0.0 is ignored unless OPENCODE_ALLOW_LAN=1', () => {
  assert.equal(loadServerConfig({ HOST: '0.0.0.0' }, cwd).host, '127.0.0.1');
  assert.equal(loadServerConfig({ HOST: '0.0.0.0', OPENCODE_ALLOW_LAN: '1' }, cwd).host, '0.0.0.0');
});

test('PORT=0 is honored and a non-numeric PORT falls back to 3000', () => {
  assert.equal(loadServerConfig({ PORT: '0' }, cwd).port, 0);
  assert.equal(loadServerConfig({ PORT: 'abc' }, cwd).port, 3000);
});

test('OPENCODE_DATA_DIR relocates data and workspaces', () => {
  const d = path.resolve('/data');
  const c = loadServerConfig({ OPENCODE_DATA_DIR: d }, cwd);
  assert.equal(c.dataDir, d);
  assert.equal(c.workspacesRoot, path.join(d, 'workspaces'));
});

test('empty OPENCODE_TOKEN means no token; NODE_ENV=production sets isProduction', () => {
  assert.equal(loadServerConfig({ OPENCODE_TOKEN: '' }, cwd).token, null);
  assert.equal(loadServerConfig({ OPENCODE_TOKEN: 'abc' }, cwd).token, 'abc');
  assert.equal(loadServerConfig({ NODE_ENV: 'production' }, cwd).isProduction, true);
});
