import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolveInsideWorkspace } from './security.ts';

import { sanitizedChildEnv } from './childEnv.ts';

const execFileBase = promisify(execFile);
const execFileAsync = (file: string, args: string[], opts: { cwd?: string; timeout?: number; maxBuffer?: number }) =>
  execFileBase(file, args, { ...opts, env: sanitizedChildEnv(process.env), encoding: 'utf8' });

export interface GitStatusResult {
  isRepo: boolean;
  branch: string;
  changes: Array<{
    path: string;
    status: string;
    staged: boolean;
  }>;
  error?: string;
}

export async function getGitStatus(workspaceRoot: string): Promise<GitStatusResult> {
  try {
    const { stdout: branchOut } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: workspaceRoot,
      timeout: 3000,
    });
    const { stdout: statusOut } = await execFileAsync('git', ['status', '--porcelain'], {
      cwd: workspaceRoot,
      timeout: 3000,
    });
    const changes = statusOut
      .split('\n')
      .filter((line) => line.length >= 4)
      .map((line) => {
        const indexChar = line[0];
        const workChar = line[1];
        const filePath = line.slice(3).trim();
        const staged = indexChar !== ' ' && indexChar !== '?';
        const code = indexChar !== ' ' ? indexChar : workChar;
        const label =
          code === 'M'
            ? 'Modified'
            : code === 'A'
              ? 'Added'
              : code === 'D'
                ? 'Deleted'
                : code === '?'
                  ? 'Untracked'
                  : code;
        return { path: filePath, status: label, staged };
      });
    return { isRepo: true, branch: branchOut.trim() || 'HEAD', changes };
  } catch {
    return { isRepo: false, branch: 'no-git', changes: [] };
  }
}

export async function getGitDiff(workspaceRoot: string, relPath?: string): Promise<string> {
  const args = ['diff'];
  if (relPath) {
    resolveInsideWorkspace(workspaceRoot, relPath);
    args.push('--', relPath);
  }
  try {
    const { stdout } = await execFileAsync('git', args, { cwd: workspaceRoot, timeout: 4000 });
    return stdout || 'No unstaged changes.';
  } catch (err) {
    return err instanceof Error ? err.message : 'Unable to compute git diff.';
  }
}

export async function stageGitFile(workspaceRoot: string, relPath: string): Promise<void> {
  resolveInsideWorkspace(workspaceRoot, relPath);
  await execFileAsync('git', ['add', '--', relPath], { cwd: workspaceRoot, timeout: 3000 });
}

export async function unstageGitFile(workspaceRoot: string, relPath: string): Promise<void> {
  resolveInsideWorkspace(workspaceRoot, relPath);
  await execFileAsync('git', ['reset', 'HEAD', '--', relPath], { cwd: workspaceRoot, timeout: 3000 });
}

export async function commitGitChanges(workspaceRoot: string, message: string): Promise<string> {
  const trimmed = message.trim();
  if (!trimmed) throw new Error('Commit message cannot be empty.');
  const { stdout } = await execFileAsync('git', ['commit', '-m', trimmed], {
    cwd: workspaceRoot,
    timeout: 5000,
  });
  return stdout.trim();
}

export async function initGitRepo(workspaceRoot: string): Promise<void> {
  await execFileAsync('git', ['init', '-b', 'main'], { cwd: workspaceRoot, timeout: 4000 });
}
