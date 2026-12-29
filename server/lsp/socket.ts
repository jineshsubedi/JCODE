import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import type http from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocketServer, type RawData } from 'ws';
import { sanitizedChildEnv } from '../childEnv.ts';
import { checkHandshake, rejectUpgrade } from '../wsGuard.ts';
import { createFrameParser, encodeMessage } from './framing.ts';
import { LSP_SERVERS, resolveServer, type LspServerDef, type ResolvedServer } from './servers.ts';

export const LSP_WS_PATH = '/api/lsp/ws';
const MAX_SERVERS = 6;

export interface LspSocketOptions {
  token: string | null;
  port: () => number;
  resolveCwd: (workspaceId: string) => string;
  dataDir: string;
  env: NodeJS.ProcessEnv;
  servers?: LspServerDef[];
  /** Test seam; defaults to the real resolver (app-managed install, then PATH). */
  resolve?: (def: LspServerDef) => ResolvedServer | null;
  onCount?: (running: number) => void;
}

type JsonObject = Record<string, unknown>;
const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whatever the browser sends as `initialize`, the root is the workspace the user opened and the app's own options win. */
function forceInitialize(msg: JsonObject, cwd: string, serverOptions?: Record<string, unknown>): void {
  if (msg.method !== 'initialize' || !isObject(msg.params)) return;
  const uri = pathToFileURL(cwd).href;
  msg.params.rootUri = uri;
  msg.params.rootPath = cwd;
  msg.params.workspaceFolders = [{ uri, name: cwd.split(/[\\/]/).filter(Boolean).pop() ?? 'workspace' }];
  if (serverOptions) {
    const fromBrowser = isObject(msg.params.initializationOptions) ? msg.params.initializationOptions : {};
    msg.params.initializationOptions = { ...fromBrowser, ...serverOptions };
  }
}

/**
 * Bridges one language-server process to one browser WebSocket (one JSON-RPC message per text frame).
 * The same handshake rules as the terminal apply, since this launches programs.
 */
export function attachLspSocket(server: http.Server, opts: LspSocketOptions): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 * 1024 });
  const defs = opts.servers ?? LSP_SERVERS;
  const resolve =
    opts.resolve ??
    ((def: LspServerDef) =>
      resolveServer(def, { dataDir: opts.dataDir, env: process.env, platform: process.platform, exists: fs.existsSync }));
  let running = 0;
  const setRunning = (n: number) => {
    running = n;
    opts.onCount?.(n);
  };

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://placeholder');
    if (url.pathname !== LSP_WS_PATH) return;
    socket.on('error', () => undefined);

    const verdict = checkHandshake(req, { token: opts.token, port: opts.port() });
    if (!verdict.ok) return rejectUpgrade(socket, verdict.status, verdict.message);

    let cwd: string;
    try {
      const workspace = url.searchParams.get('workspace');
      if (!workspace) throw new Error('No workspace is open.');
      cwd = opts.resolveCwd(workspace);
    } catch (err) {
      return rejectUpgrade(socket, 400, err instanceof Error ? err.message : 'Invalid workspace.');
    }
    const def = defs.find((d) => d.id === url.searchParams.get('server'));
    if (!def) return rejectUpgrade(socket, 404, 'Unknown language server.');
    const found = resolve(def);
    if (!found) return rejectUpgrade(socket, 503, `${def.name} language server is not installed. ${def.hint}`);
    if (running >= MAX_SERVERS) return rejectUpgrade(socket, 503, 'Too many language servers are running.');

    const env = sanitizedChildEnv(opts.env);
    if (found.viaNode) env.ELECTRON_RUN_AS_NODE = '1'; // the packaged app has no system Node: reuse its own
    let child: ChildProcess;
    try {
      child = spawn(found.viaNode ? process.execPath : found.command, found.viaNode ? [found.command, ...found.args] : found.args, {
        cwd,
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      return rejectUpgrade(socket, 503, err instanceof Error ? err.message : 'Could not start the language server.');
    }
    setRunning(running + 1);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      setRunning(running - 1);
    };
    let stderrTail = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2000);
    });
    child.once('error', () => {
      release();
      if (!socket.destroyed && !ws) rejectUpgrade(socket, 503, `${def.name} language server failed to start.`);
    });
    child.once('exit', (code) => {
      release();
      if (code === 0 || code === null) return ws?.close();
      const lastLine = stderrTail.trim().split('\n').pop() ?? '';
      // A close reason may be at most 123 bytes.
      ws?.close(1011, Buffer.from(`Exited with code ${code}. ${lastLine}`).subarray(0, 120).toString('utf8'));
    });
    let ws: import('ws').WebSocket | null = null;

    child.once('spawn', () => {
      if (socket.destroyed) {
        child.kill();
        return;
      }
      wss.handleUpgrade(req, socket, head, (client) => {
        ws = client;
        const parser = createFrameParser(
          (msg) => {
            if (client.readyState === client.OPEN) client.send(JSON.stringify(msg));
          },
          { onError: () => client.close(1011, 'Language server protocol error') }
        );
        child.stdout?.on('data', (chunk: Buffer) => parser.push(chunk));
        client.on('message', (raw: RawData) => {
          let msg: unknown;
          try {
            msg = JSON.parse(raw.toString());
          } catch {
            return;
          }
          if (!isObject(msg) || !child.stdin?.writable) return;
          forceInitialize(msg, cwd, found.initializationOptions);
          child.stdin.write(encodeMessage(msg));
        });
        const stop = () => {
          if (child.exitCode !== null || child.killed) return;
          try {
            child.stdin?.write(encodeMessage({ jsonrpc: '2.0', id: 'bye', method: 'shutdown' }));
            child.stdin?.write(encodeMessage({ jsonrpc: '2.0', method: 'exit' }));
            child.stdin?.end();
          } catch {
            /* already closed */
          }
          setTimeout(() => {
            if (child.exitCode === null) child.kill('SIGKILL');
          }, 2000).unref();
        };
        client.on('close', stop);
        client.on('error', stop);
      });
    });
  });
}
