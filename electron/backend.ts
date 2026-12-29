import { spawn } from 'node:child_process';
import crypto from 'node:crypto';

export function buildBackendEnv(input: {
  baseEnv: NodeJS.ProcessEnv;
  port: number;
  token: string;
  dataDir: string;
  staticDir: string;
}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...input.baseEnv };
  delete env.OPENCODE_ALLOW_LAN;
  return {
    ...env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(input.port),
    OPENCODE_TOKEN: input.token,
    OPENCODE_DATA_DIR: input.dataDir,
    OPENCODE_STATIC_DIR: input.staticDir,
    ELECTRON_RUN_AS_NODE: '1',
  };
}

export interface RunningBackend {
  url: string;
  token: string;
  stop(): void;
}

export async function startBackend(
  opts: { execPath: string; serverEntry: string; dataDir: string; staticDir: string },
  timeoutMs = 15000
): Promise<RunningBackend> {
  const token = crypto.randomBytes(32).toString('hex');
  // PORT=0: the backend binds a free port itself and reports it over IPC, so there is no
  // window in which another program could take a pre-picked port. The IPC channel also lets
  // the backend notice a dead launcher and exit instead of being orphaned.
  const child = spawn(opts.execPath, [opts.serverEntry], {
    env: buildBackendEnv({ baseEnv: process.env, port: 0, token, dataDir: opts.dataDir, staticDir: opts.staticDir }),
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
  });
  let exited = false;
  child.on('exit', () => {
    exited = true;
  });
  child.on('error', () => {
    exited = true;
  });
  const stop = () => {
    if (!exited) child.kill();
  };

  const port = await new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error(`The backend did not become ready within ${Math.round(timeoutMs / 1000)} seconds.`));
    }, timeoutMs);
    child.on('message', (msg) => {
      const m = msg as { type?: string; port?: number };
      if (m && m.type === 'ready' && typeof m.port === 'number') {
        clearTimeout(timer);
        resolve(m.port);
      }
    });
    child.on('exit', () => {
      clearTimeout(timer);
      reject(new Error('The backend process exited before it became ready.'));
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  const url = `http://127.0.0.1:${port}`;
  const res = await fetch(`${url}/api/system/hardware`, { headers: { 'x-opencode-token': token } }).catch(() => null);
  if (!res || !res.ok) {
    stop();
    throw new Error('The backend started but did not accept the launch token.');
  }
  return { url, token, stop };
}

/** Request URL patterns that get the per-launch token header: the backend's HTTP API and its terminal WebSocket. */
export function tokenInjectionUrls(backendUrl: string): string[] {
  const origin = backendUrl.replace(/\/+$/, '');
  return [`${origin}/*`, `${origin.replace(/^http:/, 'ws:')}/*`];
}
