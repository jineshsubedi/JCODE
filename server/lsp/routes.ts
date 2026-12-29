import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { Express } from 'express';
import { z } from 'zod';
import { installServer } from './installer.ts';
import { LSP_SERVERS, resolveServer, type LspServerDef, type ResolvedServer } from './servers.ts';

export interface LspRouteDeps {
  dataDir: string;
  resolveCwd: (workspaceId: string) => string;
  resolve?: (def: LspServerDef) => ResolvedServer | null;
  install?: (def: LspServerDef) => Promise<void>;
}

const MAX_DOWNLOAD = 80 * 1024 * 1024;

/** Downloads one URL into memory with a size cap and a timeout; only ever called with URLs built from pinned packages. */
export async function fetchBytes(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(180_000), redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}) for ${new URL(url).pathname.split('/').pop()}.`);
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.length;
    if (total > MAX_DOWNLOAD) throw new Error('Download is larger than expected; aborted.');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export function registerLspRoutes(app: Express, deps: LspRouteDeps): void {
  const resolve =
    deps.resolve ??
    ((def: LspServerDef) =>
      resolveServer(def, { dataDir: deps.dataDir, env: process.env, platform: process.platform, exists: fs.existsSync }));
  const install = deps.install ?? ((def: LspServerDef) => installServer(def, { dataDir: deps.dataDir, fetchBytes }));
  const installing = new Set<string>();

  app.get('/api/lsp/servers', (req, res) => {
    let cwd: string;
    try {
      cwd = deps.resolveCwd(String(req.query.workspace ?? ''));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid workspace.' });
      return;
    }
    res.json({
      rootUri: pathToFileURL(cwd).href,
      servers: LSP_SERVERS.map((def) => {
        const found = resolve(def);
        return {
          id: def.id,
          name: def.name,
          languages: def.languages,
          status: found ? 'ready' : 'not-installed',
          source: found?.source ?? null,
          installable: Boolean(def.packages?.length),
          packages: (def.packages ?? []).map((p) => ({ name: p.name, version: p.version })),
          hint: def.hint,
          installing: installing.has(def.id),
        };
      }),
    });
  });

  app.post('/api/lsp/install', async (req, res) => {
    const parsed = z.object({ id: z.string(), confirmed: z.literal(true) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Explicit confirmation is required before downloading a language server.' });
      return;
    }
    const def = LSP_SERVERS.find((d) => d.id === parsed.data.id);
    if (!def) {
      res.status(404).json({ error: 'Unknown language server.' });
      return;
    }
    if (!def.packages?.length) {
      res.status(400).json({ error: `${def.name} cannot be installed by the app. ${def.hint}` });
      return;
    }
    if (installing.has(def.id)) {
      res.status(409).json({ error: `${def.name} is already being installed.` });
      return;
    }
    installing.add(def.id);
    try {
      await install(def);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Install failed.' });
    } finally {
      installing.delete(def.id);
    }
  });
}
