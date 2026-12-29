import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import net from 'node:net';

export function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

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

export async function startBackend(opts: {
  execPath: string;
  serverEntry: string;
  dataDir: string;
  staticDir: string;
}): Promise<RunningBackend> {
  const port = await findFreePort();
  const token = crypto.randomBytes(32).toString('hex');
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(opts.execPath, [opts.serverEntry], {
    env: buildBackendEnv({ baseEnv: process.env, port, token, dataDir: opts.dataDir, staticDir: opts.staticDir }),
    stdio: 'ignore',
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

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (exited) throw new Error('The backend process exited before it became ready.');
    try {
      const res = await fetch(`${url}/api/system/hardware`, { headers: { 'x-opencode-token': token } });
      if (res.ok) return { url, token, stop };
    } catch {
      // still starting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  stop();
  throw new Error('The backend did not become ready within 15 seconds.');
}
