import type { Express, Response } from 'express';
import { z } from 'zod';
import { createVsxHttp } from './http.ts';
import { createOpenVsxClient, type VsxHttp } from './openvsx.ts';
import { isValidIdPart } from './manifest.ts';
import { createExtensionStore, VsxError } from './store.ts';

export const OPEN_VSX_URL = 'https://open-vsx.org';
const MAX_VSIX_BYTES = 50 * 1024 * 1024;

export interface VsxRouteDeps {
  /** Where installed extensions live (`<dataDir>/extensions`). */
  dir: string;
  /** Registry base URL; only the launcher can set it (never the browser). */
  baseUrl?: string;
  http?: VsxHttp;
}

const installBody = z.object({
  namespace: z.string().refine(isValidIdPart),
  name: z.string().refine(isValidIdPart),
  version: z.string().max(64).regex(/^[A-Za-z0-9][A-Za-z0-9._+-]*$/).optional(),
  confirmed: z.literal(true),
});

export function registerVsxRoutes(app: Express, deps: VsxRouteDeps): void {
  const baseUrl = deps.baseUrl ?? OPEN_VSX_URL;
  const loopback = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(new URL(baseUrl).origin);
  const http = deps.http ?? createVsxHttp({ requireHttps: !loopback });
  const client = createOpenVsxClient({ baseUrl, http });
  const store = createExtensionStore(deps.dir);
  const installing = new Set<string>();

  const fail = (res: Response, err: unknown, fallback: string) => {
    if (err instanceof VsxError) return res.status(422).json({ error: err.message });
    const status = (err as { status?: number }).status;
    if (status === 404) return res.status(404).json({ error: 'That extension was not found on Open VSX.' });
    return res.status(502).json({ error: err instanceof Error && err.message ? err.message : fallback });
  };

  app.get('/api/extensions/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > 100) return res.status(400).json({ error: 'Type something to search for (up to 100 characters).' });
    try {
      res.json({ hits: await client.search(q) });
    } catch (err) {
      fail(res, err, 'Could not reach Open VSX.');
    }
  });

  app.get('/api/extensions/installed', (_req, res) => {
    res.json({ extensions: store.list() });
  });

  app.get('/api/extensions/installed/:id/contents', (req, res) => {
    const c = store.contents(req.params.id);
    if (!c) return res.status(404).json({ error: 'Not installed.' });
    res.json(c);
  });

  app.post('/api/extensions/install', async (req, res) => {
    const parsed = installBody.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Installing needs a valid extension id and confirmed: true.' });
    }
    const { namespace, name, version } = parsed.data;
    const key = `${namespace}.${name}`;
    if (installing.has(key)) return res.status(409).json({ error: 'That extension is already being installed.' });
    installing.add(key);
    try {
      const r = await client.resolve(namespace, name, version);
      const bytes = await client.download(r.downloadUrl, MAX_VSIX_BYTES);
      const installed = await store.install(bytes, r.sha256);
      res.json({ extension: installed });
    } catch (err) {
      fail(res, err, 'Install failed.');
    } finally {
      installing.delete(key);
    }
  });

  app.delete('/api/extensions/installed/:id', (req, res) => {
    if (!store.remove(req.params.id)) return res.status(404).json({ error: 'Not installed.' });
    res.json({ ok: true });
  });
}
