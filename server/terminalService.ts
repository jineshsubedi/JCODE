import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { sanitizedChildEnv } from './childEnv.ts';

const execFileBase = promisify(execFile);
const execFileAsync = (file: string, args: string[], opts: { cwd?: string; timeout?: number; maxBuffer?: number }) =>
  execFileBase(file, args, { ...opts, env: sanitizedChildEnv(process.env), encoding: 'utf8' });

/**
 * Parses a command string into executable + arguments without invoking a shell,
 * preventing shell command injection (;, &&, ||, backticks, $()).
 */
const ALLOWED_COMMANDS = new Set([
  'ls',
  'pwd',
  'node',
  'npm',
  'npx',
  'git',
  'cat',
  'echo',
  'mkdir',
  'touch',
  'find',
  'grep',
  'wc',
  'head',
  'tail',
  'whoami',
  'uname',
]);

export function parseCommandTokens(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else if (ch === ';' || ch === '|' || ch === '&' || ch === '`' || ch === '$') {
      throw new Error('Shell chaining and substitution operators are disabled for workspace safety. Run one command at a time.');
    } else {
      current += ch;
    }
  }
  if (quote) throw new Error('Unclosed quote in command.');
  if (current) tokens.push(current);
  return tokens;
}

export async function runWorkspaceCommand(
  workspaceRoot: string,
  command: string
): Promise<{ stdout: string; stderr: string; exitCode: number; durationMs: number }> {
  const trimmed = command.trim();
  if (!trimmed) {
    throw new Error('Command cannot be empty.');
  }
  const tokens = parseCommandTokens(trimmed);
  const bin = tokens[0];
  const args = tokens.slice(1);

  if (!ALLOWED_COMMANDS.has(bin)) {
    throw new Error(
      `Command "${bin}" is not allowed in the sandboxed web terminal. Allowed commands: ${Array.from(ALLOWED_COMMANDS).join(', ')}. Use the Electron desktop build for unrestricted local shell access.`
    );
  }

  // Block path escapes in common file-reading commands
  for (const arg of args) {
    if (arg.startsWith('/') && bin !== 'node' && bin !== 'git') {
      throw new Error('Absolute paths outside the workspace are blocked.');
    }
    if (arg.includes('..')) {
      throw new Error('Parent directory traversal (..) is blocked in workspace terminal commands.');
    }
  }

  const started = Date.now();
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, {
      cwd: workspaceRoot,
      timeout: 12000,
      maxBuffer: 1024 * 1024,
    });
    return {
      stdout: stdout ?? '',
      stderr: stderr ?? '',
      exitCode: 0,
      durationMs: Date.now() - started,
    };
  } catch (err: unknown) {
    const execErr = err as { stdout?: string; stderr?: string; code?: number; message?: string };
    return {
      stdout: execErr.stdout ?? '',
      stderr: execErr.stderr || execErr.message || 'Command failed.',
      exitCode: typeof execErr.code === 'number' ? execErr.code : 1,
      durationMs: Date.now() - started,
    };
  }
}
