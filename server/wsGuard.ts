import crypto from 'node:crypto';
import type http from 'node:http';
import type { Duplex } from 'node:stream';
import { TOKEN_HEADER } from './auth.ts';

export type HandshakeResult = { ok: true } | { ok: false; status: 401 | 403; message: string };

function tokenOk(expected: string, given: unknown): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Shared WebSocket handshake rules for endpoints that can run programs (terminal, language servers):
 * Host (DNS rebinding), Origin (cross-site hijack) and the per-launch token (header only: URLs get logged).
 */
export function checkHandshake(
  req: http.IncomingMessage,
  opts: { token: string | null; port: number }
): HandshakeResult {
  const host = String(req.headers.host ?? '').toLowerCase();
  if (host !== `127.0.0.1:${opts.port}` && host !== `localhost:${opts.port}`) {
    return { ok: false, status: 403, message: 'Forbidden host.' };
  }
  const origin = req.headers.origin;
  if (origin !== undefined && origin !== `http://127.0.0.1:${opts.port}` && origin !== `http://localhost:${opts.port}`) {
    return { ok: false, status: 403, message: 'Forbidden origin.' };
  }
  if (opts.token !== null && !tokenOk(opts.token, req.headers[TOKEN_HEADER])) {
    return { ok: false, status: 401, message: 'Missing or invalid token.' };
  }
  return { ok: true };
}

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  503: 'Service Unavailable',
};

/** Refuse a WebSocket upgrade with a small JSON body. */
export function rejectUpgrade(socket: Duplex, status: number, message: string): void {
  const body = JSON.stringify({ error: message });
  socket.end(
    `HTTP/1.1 ${status} ${STATUS_TEXT[status] ?? 'Error'}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
  );
}
