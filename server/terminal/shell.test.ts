import test from 'node:test';
import assert from 'node:assert/strict';
import { clampSize, resolveShell } from './shell.ts';

test('linux uses an absolute $SHELL', () => {
  assert.deepEqual(resolveShell('linux', { SHELL: '/usr/bin/zsh' }), { file: '/usr/bin/zsh', args: [] });
});

test('linux ignores a relative or missing $SHELL and falls back to bash', () => {
  assert.equal(resolveShell('linux', { SHELL: 'zsh' }).file, '/bin/bash');
  assert.equal(resolveShell('linux', {}).file, '/bin/bash');
});

test('windows prefers PowerShell, with no logo banner', () => {
  assert.deepEqual(resolveShell('win32', { COMSPEC: 'C:\\Windows\\System32\\cmd.exe' }), {
    file: 'powershell.exe',
    args: ['-NoLogo'],
  });
});

test('clampSize keeps integers in range and defaults hostile values', () => {
  assert.deepEqual(clampSize(120, 40), { cols: 120, rows: 40 });
  assert.deepEqual(clampSize(0, -5), { cols: 2, rows: 1 });
  assert.deepEqual(clampSize(1e9, 1e9), { cols: 500, rows: 200 });
  assert.deepEqual(clampSize(Number.NaN, 'abc'), { cols: 80, rows: 24 });
  assert.deepEqual(clampSize(80.7, 24.2), { cols: 80, rows: 24 });
});
