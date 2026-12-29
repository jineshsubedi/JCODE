import path from 'node:path';

export interface ServerConfig {
  host: string;
  port: number;
  token: string | null;
  dataDir: string;
  workspacesRoot: string;
  staticDir: string;
  isProduction: boolean;
}

export function loadServerConfig(env: NodeJS.ProcessEnv, cwd: string): ServerConfig {
  const allowLan = env.OPENCODE_ALLOW_LAN === '1';
  const host = allowLan && env.HOST ? env.HOST : '127.0.0.1';
  const parsedPort = env.PORT !== undefined && env.PORT !== '' ? Number(env.PORT) : NaN;
  const port = Number.isInteger(parsedPort) && parsedPort >= 0 && parsedPort <= 65535 ? parsedPort : 3000;
  const dataDir = env.OPENCODE_DATA_DIR ? path.resolve(env.OPENCODE_DATA_DIR) : path.resolve(cwd, '.opencode');
  const workspacesRoot = env.OPENCODE_DATA_DIR ? path.join(dataDir, 'workspaces') : path.resolve(cwd, 'workspaces');
  return {
    host,
    port,
    token: env.OPENCODE_TOKEN ? env.OPENCODE_TOKEN : null,
    dataDir,
    workspacesRoot,
    staticDir: env.OPENCODE_STATIC_DIR ? path.resolve(env.OPENCODE_STATIC_DIR) : path.resolve(cwd, 'dist'),
    isProduction: env.NODE_ENV === 'production',
  };
}
