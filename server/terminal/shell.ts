import path from 'node:path';

export function resolveShell(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv
): { file: string; args: string[] } {
  if (platform === 'win32') return { file: 'powershell.exe', args: ['-NoLogo'] };
  const shell = env.SHELL;
  if (shell && path.posix.isAbsolute(shell)) return { file: shell, args: [] };
  return { file: '/bin/bash', args: [] };
}

function toInt(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

export function clampSize(cols: unknown, rows: unknown): { cols: number; rows: number } {
  return {
    cols: Math.min(500, Math.max(2, toInt(cols, 80))),
    rows: Math.min(200, Math.max(1, toInt(rows, 24))),
  };
}
