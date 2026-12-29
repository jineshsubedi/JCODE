import crypto from 'node:crypto';
import type { RequestHandler } from 'express';

export const TOKEN_HEADER = 'x-opencode-token';

export interface GuardOptions {
  token: string | null;
  port: number | (() => number);
}

function tokensMatch(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function createRequestGuard(opts: GuardOptions): RequestHandler {
  return (req, res, next) => {
    const port = typeof opts.port === 'function' ? opts.port() : opts.port;
    const host = String(req.headers.host ?? '').toLowerCase();
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.status(403).json({ error: 'Forbidden host.' });
      return;
    }
    if (opts.token !== null) {
      const given = req.headers[TOKEN_HEADER];
      if (typeof given !== 'string' || !tokensMatch(opts.token, given)) {
        res.status(401).json({ error: 'Missing or invalid token.' });
        return;
      }
    }
    next();
  };
}
