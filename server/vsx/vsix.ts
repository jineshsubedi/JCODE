import { Unzip, UnzipInflate } from 'fflate';
import { parseJsonc } from './jsonc.ts';
import { describeExtension, safeRelPath, type ExtDescription } from './manifest.ts';

export const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_DECLARED_FILES = 200;
const MAX_ENTRIES = 20000;

export interface VsixContents {
  description: ExtDescription;
  /** Declared data files, keyed by path relative to the extension root. Nothing else is ever read. */
  files: Map<string, Buffer>;
  warnings: string[];
}

/**
 * Reads only the named entries (relative to `extension/`). Entries are inflated as a stream and abandoned as soon
 * as the real output passes the cap, so the sizes recorded in the zip headers are never trusted.
 */
function scan(bytes: Buffer, wanted: Set<string>): Map<string, Buffer> {
  const found = new Map<string, Buffer>();
  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  let entries = 0;
  let failure: Error | null = null;
  unzip.onfile = (file) => {
    if (failure) return;
    if (++entries > MAX_ENTRIES) {
      failure = new Error('The extension archive has too many entries.');
      return;
    }
    const rel = file.name.startsWith('extension/') ? file.name.slice('extension/'.length) : null;
    if (!rel || !wanted.has(rel) || found.has(rel)) return;
    const chunks: Buffer[] = [];
    let total = 0;
    file.ondata = (err, chunk, final) => {
      if (failure) return;
      if (err) {
        failure = new Error(`The extension archive is corrupt (${rel}).`);
        return;
      }
      total += chunk.length;
      if (total > MAX_FILE_BYTES) {
        failure = new Error(`${rel} is too large to install (limit ${MAX_FILE_BYTES / 1024 / 1024} MB).`);
        file.terminate();
        return;
      }
      chunks.push(Buffer.from(chunk));
      if (final) found.set(rel, Buffer.concat(chunks));
    };
    try {
      file.start();
    } catch {
      failure = new Error(`The extension archive is corrupt (${rel}).`);
    }
  };
  try {
    unzip.push(new Uint8Array(bytes), true);
  } catch (err) {
    throw failure ?? new Error(`This is not a valid extension archive (${err instanceof Error ? err.message : 'zip error'}).`);
  }
  if (failure) throw failure;
  return found;
}

const asText = (b: Buffer): string => b.toString('utf8');

export function readVsix(bytes: Buffer): VsixContents {
  if (bytes.length > MAX_ARCHIVE_BYTES) throw new Error('The extension archive is too large to install.');
  if (bytes.length < 22 || bytes.readUInt32LE(0) !== 0x04034b50) throw new Error('This is not a valid extension archive (zip header missing).');

  const first = scan(bytes, new Set(['package.json', 'package.nls.json']));
  const pkgBytes = first.get('package.json');
  if (!pkgBytes) throw new Error('The archive has no extension/package.json.');
  let pkg: unknown;
  try {
    pkg = parseJsonc(asText(pkgBytes));
  } catch {
    throw new Error('The extension\'s package.json is not valid JSON.');
  }
  let nls: Record<string, string> = {};
  const nlsBytes = first.get('package.nls.json');
  if (nlsBytes) {
    try {
      const raw = parseJsonc(asText(nlsBytes));
      if (typeof raw === 'object' && raw) {
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
          if (typeof v === 'string') nls[k] = v;
          else if (v && typeof (v as { message?: unknown }).message === 'string') nls[k] = (v as { message: string }).message;
        }
      }
    } catch {
      nls = {};
    }
  }
  const description = describeExtension(pkg, nls);
  if (!description) throw new Error('The extension\'s package.json is missing a valid name, publisher or version.');

  const declared = new Set<string>();
  for (const t of description.themes) declared.add(t.path);
  for (const g of description.grammars) declared.add(g.path);
  for (const s of description.snippets) declared.add(s.path);
  for (const l of description.languages) if (l.configuration) declared.add(l.configuration);
  if (declared.size > MAX_DECLARED_FILES) throw new Error('The extension declares too many files to install.');

  const files = scan(bytes, declared);
  const warnings: string[] = [];
  for (const p of declared) if (!files.has(p)) warnings.push(`Declared file ${p} is missing from the archive; skipped.`);

  // Theme "include" chains (inside the extension only).
  const themeDirs = new Map<string, string>();
  let pending = description.themes.map((t) => t.path);
  for (let depth = 0; depth < 5 && pending.length; depth++) {
    const next = new Set<string>();
    for (const p of pending) {
      const data = files.get(p);
      if (!data) continue;
      let inc: unknown;
      try {
        inc = (parseJsonc(asText(data)) as { include?: unknown }).include;
      } catch {
        continue;
      }
      if (typeof inc !== 'string') continue;
      const dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
      const target = safeRelPath(dir ? `${dir}/${inc}` : inc);
      if (target && !files.has(target)) {
        next.add(target);
        themeDirs.set(target, p);
      }
    }
    if (!next.size) break;
    if (files.size + next.size > MAX_DECLARED_FILES) throw new Error('The extension declares too many files to install.');
    const more = scan(bytes, next);
    for (const [k, v] of more) files.set(k, v);
    pending = [...more.keys()];
  }
  return { description, files, warnings };
}
