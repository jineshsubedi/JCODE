import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as tar from 'tar';
import type { LspServerDef, PackageSpec } from './servers.ts';

export function tarballUrl(pkg: PackageSpec): string {
  const base = pkg.name.startsWith('@') ? pkg.name.split('/')[1] : pkg.name;
  return `https://registry.npmjs.org/${pkg.name}/-/${base}-${pkg.version}.tgz`;
}

function verifyIntegrity(bytes: Buffer, expected: string, label: string): void {
  const actual = `sha512-${crypto.createHash('sha512').update(bytes).digest('base64')}`;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error(`Downloaded ${label} failed its integrity check; nothing was installed.`);
  }
}

async function extractVerified(bytes: Buffer, dest: string, label: string): Promise<void> {
  fs.mkdirSync(dest, { recursive: true });
  let problem: string | null = null;
  const extractor = tar.x({
    cwd: dest,
    strip: 1, // npm tarballs keep everything under "package/"
    filter: (_p, entry) => {
      const type = (entry as { type?: string }).type;
      if (type === 'File' || type === 'Directory') return true;
      problem = `${label} contains an unsupported entry (${type ?? 'unknown'}); nothing was installed.`;
      return false;
    },
    onwarn: (_code: string, message: string) => {
      problem = `${label} contains an unsafe path (${message}); nothing was installed.`;
    },
  });
  await new Promise<void>((resolve, reject) => {
    extractor.on('error', reject);
    extractor.on('close', () => resolve());
    extractor.end(bytes);
  });
  if (problem) throw new Error(problem);
}

/**
 * Downloads each pinned package, checks its sha512, and extracts it with a strict filter
 * (regular files and folders only, no escaping paths). Installs atomically: either the whole
 * server is replaced or nothing changes.
 */
export async function installServer(
  def: LspServerDef,
  opts: { dataDir: string; fetchBytes: (url: string) => Promise<Buffer> }
): Promise<void> {
  if (!def.packages?.length || !def.entry) throw new Error(`${def.name} cannot be installed by the app.`);
  const lspRoot = path.join(opts.dataDir, 'lsp');
  const stage = path.join(lspRoot, `${def.id}.tmp-${crypto.randomBytes(4).toString('hex')}`);
  const final = path.join(lspRoot, def.id);
  try {
    for (const pkg of def.packages) {
      const label = `${pkg.name}@${pkg.version}`;
      const bytes = await opts.fetchBytes(tarballUrl(pkg));
      verifyIntegrity(bytes, pkg.integrity, label);
      await extractVerified(bytes, path.join(stage, 'node_modules', ...pkg.name.split('/')), label);
    }
    const entry = path.join(stage, 'node_modules', ...def.packages[0].name.split('/'), def.entry);
    if (!fs.existsSync(entry)) throw new Error(`${def.packages[0].name} is missing its entry script (${def.entry}); nothing was installed.`);

    const backup = `${final}.old-${crypto.randomBytes(4).toString('hex')}`;
    const hadOld = fs.existsSync(final);
    if (hadOld) fs.renameSync(final, backup);
    try {
      fs.renameSync(stage, final);
    } catch (err) {
      if (hadOld) fs.renameSync(backup, final);
      throw err;
    }
    if (hadOld) fs.rmSync(backup, { recursive: true, force: true });
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
