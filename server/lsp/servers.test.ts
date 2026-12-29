import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { LSP_SERVERS, findServerForLanguage, resolveServer, type LspServerDef } from './servers.ts';

const ts = LSP_SERVERS.find((s) => s.id === 'typescript')!;
const go = LSP_SERVERS.find((s) => s.id === 'go')!;
const ctx = (files: string[], over: Partial<Parameters<typeof resolveServer>[1]> = {}) => ({
  dataDir: '/data',
  env: { PATH: '/usr/local/bin:/usr/bin' } as NodeJS.ProcessEnv,
  platform: 'linux' as NodeJS.Platform,
  exists: (p: string) => files.includes(p),
  ...over,
});

test('the registry covers the planned languages with pinned, integrity-checked packages', () => {
  const langs = LSP_SERVERS.flatMap((s) => s.languages);
  for (const l of ['typescript', 'javascript', 'python', 'go', 'rust', 'c', 'cpp']) assert.ok(langs.includes(l), l);
  for (const def of LSP_SERVERS) for (const p of def.packages ?? []) {
    assert.match(p.version, /^\d+\.\d+\.\d+$/, `${p.name} must be pinned exactly`);
    assert.match(p.integrity, /^sha512-[A-Za-z0-9+/]+=*$/);
  }
});

test('findServerForLanguage maps Monaco language ids to a server', () => {
  assert.equal(findServerForLanguage('typescript')?.id, 'typescript');
  assert.equal(findServerForLanguage('javascript')?.id, 'typescript');
  assert.equal(findServerForLanguage('cpp')?.id, 'cpp');
  assert.equal(findServerForLanguage('markdown'), undefined);
});

test('an app-managed install wins over PATH and runs through node', () => {
  const entry = path.join('/data', 'lsp', 'typescript', 'node_modules', 'typescript-language-server', 'lib', 'cli.mjs');
  const tsserver = path.join('/data', 'lsp', 'typescript', 'node_modules', 'typescript', 'lib', 'tsserver.js');
  const r = resolveServer(ts, ctx([entry, tsserver, '/usr/bin/typescript-language-server']))!;
  assert.equal(r.source, 'app');
  assert.equal(r.viaNode, true);
  assert.equal(r.command, entry);
  assert.deepEqual(r.args, ['--stdio']);
  assert.equal((r.initializationOptions as any).tsserver.path, tsserver, 'use the app-managed TypeScript, never one from the project');
  assert.equal((r.initializationOptions as any).disableAutomaticTypingAcquisition, true, 'no background npm downloads');
});

test('falls back to a binary on PATH', () => {
  const r = resolveServer(go, ctx(['/usr/bin/gopls']))!;
  assert.deepEqual({ source: r.source, viaNode: r.viaNode, command: r.command }, { source: 'path', viaNode: false, command: '/usr/bin/gopls' });
});

test('returns null when nothing is installed', () => {
  assert.equal(resolveServer(go, ctx([])), null);
});

test('never resolves anything from the opened workspace (untrusted project)', () => {
  const seen: string[] = [];
  resolveServer(ts, ctx([], { exists: (p) => (seen.push(p), false) }));
  assert.ok(seen.every((p) => p.startsWith('/data') || p.startsWith('/usr')), seen.join(', '));
  const evilCtx = ctx(['/work/project/node_modules/.bin/typescript-language-server']);
  assert.equal(resolveServer(ts, evilCtx), null);
});

test('on Windows only real .exe files are launched (no cmd shims, no shell)', () => {
  const def: LspServerDef = go;
  const r = resolveServer(def, ctx(['C:\\Go\\bin\\gopls.exe'], { platform: 'win32', env: { PATH: 'C:\\Go\\bin' } }))!;
  assert.match(r.command, /gopls\.exe$/);
  assert.equal(resolveServer(def, ctx(['C:\\npm\\gopls.cmd'], { platform: 'win32', env: { PATH: 'C:\\npm' } })), null);
});
