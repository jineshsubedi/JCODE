import type { VsxHttp } from './openvsx.ts';

export interface VsxHttpOptions {
  /** Refuse plain http (always true in production; false only for a loopback dev server). */
  requireHttps: boolean;
  maxRedirects?: number;
}

export class VsxHttpError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/**
 * JSON API requests may only redirect inside their own origin. The checksum file and the .vsix are named by the
 * registry and served from its file storage on another host (a 302, https only, a few hops). Trust therefore rests
 * on TLS to open-vsx.org and the registry's own redirects; the checksum catches truncated or corrupted downloads,
 * it is not independent proof of who built the file.
 */
export function createVsxHttp(opts: VsxHttpOptions): VsxHttp {
  const maxRedirects = opts.maxRedirects ?? 4;

  async function request(url: string, o: { sameOriginOnly: boolean; timeoutMs: number }): Promise<Response> {
    const origin = new URL(url).origin;
    let current = url;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const u = new URL(current);
      if (opts.requireHttps && u.protocol !== 'https:') throw new VsxHttpError('Only https connections are allowed.');
      if (o.sameOriginOnly && u.origin !== origin) throw new VsxHttpError('The registry redirected to another site; refused.');
      const res = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(o.timeoutMs), headers: { accept: '*/*' } });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        await res.body?.cancel();
        current = new URL(res.headers.get('location')!, current).toString();
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel();
        throw new VsxHttpError(res.status === 404 ? 'Not found.' : `The registry answered ${res.status}.`, res.status);
      }
      return res;
    }
    throw new VsxHttpError('Too many redirects.');
  }

  return {
    async getJson(url) {
      const res = await request(url, { sameOriginOnly: true, timeoutMs: 30_000 });
      return res.json();
    },
    async getText(url) {
      const res = await request(url, { sameOriginOnly: false, timeoutMs: 30_000 });
      return res.text();
    },
    async getBytes(url, maxBytes) {
      const res = await request(url, { sameOriginOnly: false, timeoutMs: 180_000 });
      if (!res.body) throw new VsxHttpError('The download was empty.');
      const chunks: Buffer[] = [];
      let total = 0;
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        total += chunk.length;
        if (total > maxBytes) throw new VsxHttpError('The download is larger than allowed; aborted.');
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    },
  };
}
