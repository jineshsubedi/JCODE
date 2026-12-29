import crypto from 'node:crypto';
import type http from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type RawData } from 'ws';
import { TOKEN_HEADER } from '../auth.ts';
import { createTerminalManager, type TerminalManager } from './sessions.ts';

export const TERMINAL_WS_PATH = '/api/terminal/ws';

export interface TerminalSocketOptions {
  token: string | null;
  port: () => number;
  resolveCwd: (workspaceId: string) => string;
  env: NodeJS.ProcessEnv;
  manager?: TerminalManager;
}

function reject(socket: Duplex, status: number, message: string): void {
  const body = JSON.stringify({ error: message });
  socket.end(
    `HTTP/1.1 ${status} ${http_STATUS[status] ?? 'Error'}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
  );
}
const http_STATUS: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  503: 'Service Unavailable',
};

function tokenOk(expected: string, given: unknown): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * A terminal is a shell, so the handshake is strict: only this app's own page may open one
 * (Host + Origin), the per-launch token is required when set, and the working folder is
 * always a resolved workspace root, never a client-supplied path.
 */
export function attachTerminalSocket(server: http.Server, opts: TerminalSocketOptions): void {
  const manager = opts.manager ?? createTerminalManager();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://placeholder');
    if (url.pathname !== TERMINAL_WS_PATH) return;
    socket.on('error', () => undefined);

    const port = opts.port();
    const host = String(req.headers.host ?? '').toLowerCase();
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      reject(socket, 403, 'Forbidden host.');
      return;
    }
    const origin = req.headers.origin;
    if (origin !== undefined && origin !== `http://127.0.0.1:${port}` && origin !== `http://localhost:${port}`) {
      reject(socket, 403, 'Forbidden origin.');
      return;
    }
    if (opts.token !== null) {
      const given = req.headers[TOKEN_HEADER] ?? url.searchParams.get('token');
      if (!tokenOk(opts.token, given)) {
        reject(socket, 401, 'Missing or invalid token.');
        return;
      }
    }
    const workspace = url.searchParams.get('workspace');
    let cwd: string;
    try {
      if (!workspace) throw new Error('No workspace is open.');
      cwd = opts.resolveCwd(workspace);
    } catch (err) {
      reject(socket, 400, err instanceof Error ? err.message : 'Invalid workspace.');
      return;
    }
    const cols = Number(url.searchParams.get('cols'));
    const rows = Number(url.searchParams.get('rows'));

    manager
      .open({ cwd, cols, rows, env: opts.env })
      .then((term) => {
        if (socket.destroyed) {
          term.kill(); // client left while the shell was starting
          return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          const send = (obj: unknown) => {
            if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj));
          };
          term.onData((data) => send({ type: 'output', data }));
          term.onExit((code) => {
            send({ type: 'exit', code });
            ws.close();
          });
          ws.on('message', (raw: RawData) => {
            let msg: { type?: unknown; data?: unknown; cols?: unknown; rows?: unknown };
            try {
              msg = JSON.parse(raw.toString());
            } catch {
              return;
            }
            if (msg.type === 'input' && typeof msg.data === 'string') term.write(msg.data);
            else if (msg.type === 'resize') term.resize(Number(msg.cols), Number(msg.rows));
          });
          ws.on('close', () => term.kill());
          ws.on('error', () => term.kill());
        });
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Terminal unavailable.';
        reject(socket, 503, message);
      });
  });
}
