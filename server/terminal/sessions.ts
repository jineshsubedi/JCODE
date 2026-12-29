import crypto from 'node:crypto';
import fs from 'node:fs';
import { clampSize, resolveShell } from './shell.ts';

interface PtyProcess {
  onData(cb: (data: string) => void): unknown;
  onExit(cb: (e: { exitCode: number }) => void): unknown;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
}
export interface PtyModule {
  spawn(
    file: string,
    args: string[],
    opts: { name: string; cols: number; rows: number; cwd: string; env: NodeJS.ProcessEnv }
  ): PtyProcess;
}

export interface Terminal {
  id: string;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
  onData(cb: (data: string) => void): void;
  onExit(cb: (code: number) => void): void;
}

export interface TerminalManager {
  open(opts: { cwd: string; cols: number; rows: number; env: NodeJS.ProcessEnv }): Promise<Terminal>;
  killAll(): void;
  count(): number;
}

export function createTerminalManager(
  opts: { max?: number; loadPty?: () => Promise<PtyModule> } = {}
): TerminalManager {
  const max = opts.max ?? 8;
  const loadPty = opts.loadPty ?? (async () => (await import('node-pty')) as unknown as PtyModule);
  const live = new Map<string, Terminal>();

  return {
    async open({ cwd, cols, rows, env }) {
      if (live.size >= max) throw new Error('Too many terminals are open. Close one and try again.');
      let pty: PtyModule;
      try {
        pty = await loadPty();
      } catch (err) {
        throw new Error(`Terminal support is unavailable: ${err instanceof Error ? err.message : String(err)}`);
      }
      if (!fs.existsSync(cwd)) throw new Error('Workspace folder does not exist.');
      const size = clampSize(cols, rows);
      const shell = resolveShell(process.platform, env);
      const proc = pty.spawn(shell.file, shell.args, { name: 'xterm-256color', ...size, cwd, env });
      const id = crypto.randomUUID();
      const exitCallbacks: Array<(code: number) => void> = [];
      let exited = false;
      const term: Terminal = {
        id,
        write: (data) => {
          if (!exited) proc.write(data);
        },
        resize: (c, r) => {
          if (exited) return;
          const s = clampSize(c, r);
          try {
            proc.resize(s.cols, s.rows);
          } catch {
            /* the process may have just exited */
          }
        },
        kill: () => {
          if (exited) return;
          try {
            proc.kill();
          } catch {
            /* already gone */
          }
        },
        onData: (cb) => void proc.onData(cb),
        onExit: (cb) => void exitCallbacks.push(cb),
      };
      proc.onExit(({ exitCode }) => {
        exited = true;
        live.delete(id);
        for (const cb of exitCallbacks) cb(exitCode);
      });
      live.set(id, term);
      return term;
    },
    killAll() {
      for (const t of [...live.values()]) t.kill();
    },
    count: () => live.size,
  };
}
