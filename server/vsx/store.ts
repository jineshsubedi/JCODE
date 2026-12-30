import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseJsonc } from './jsonc.ts';
import { isValidIdPart, safeRelPath, type ExtDescription } from './manifest.ts';
import { readVsix } from './vsix.ts';

export class VsxError extends Error {
  constructor(message: string, readonly code: 'unsupported' | 'checksum' | 'invalid') {
    super(message);
  }
}

export interface InstalledExt extends ExtDescription {
  installedAt: string;
  warnings: string[];
}

export interface ExtContents {
  id: string;
  themes: Array<{ label: string; uiTheme: string; json: unknown }>;
  grammars: Array<{ language?: string; scopeName: string; path: string; content: string; embeddedLanguages?: Record<string, string> }>;
  snippets: Array<{ language: string; json: unknown }>;
  languages: Array<{ id: string; aliases: string[]; extensions: string[]; filenames: string[]; configuration?: unknown }>;
  warnings: string[];
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]*\.[A-Za-z0-9][A-Za-z0-9._-]*$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function createExtensionStore(dir: string) {
  const idOk = (id: string) => ID.test(id) && !id.includes('..') && isValidIdPart(id.split('.')[0]);
  const root = (id: string) => path.join(dir, id);
  const rm = (p: string) => fs.rmSync(p, { recursive: true, force: true });

  function readFileIn(id: string, rel: string): string | null {
    const safe = safeRelPath(rel);
    if (!safe) return null;
    const base = path.join(root(id), 'files');
    const full = path.resolve(base, safe);
    if (!full.startsWith(base + path.sep)) return null;
    try {
      return fs.readFileSync(full, 'utf8');
    } catch {
      return null;
    }
  }

  function loadTheme(id: string, rel: string, warnings: string[], depth = 0, seen = new Set<string>()): Record<string, unknown> | null {
    if (depth > 5 || seen.has(rel)) return null;
    seen.add(rel);
    const text = readFileIn(id, rel);
    if (text === null) return null;
    let json: unknown;
    try {
      json = parseJsonc(text);
    } catch {
      warnings.push(`Theme file ${rel} is not valid JSON; skipped.`);
      return null;
    }
    if (!isObj(json)) return null;
    let base: Record<string, unknown> | null = null;
    if (typeof json.include === 'string') {
      const dir0 = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
      const target = safeRelPath(dir0 ? `${dir0}/${json.include}` : json.include);
      base = target ? loadTheme(id, target, warnings, depth + 1, seen) : null;
    }
    const own = (v: unknown): unknown[] => {
      if (Array.isArray(v)) return v;
      if (typeof v === 'string') warnings.push(`Theme ${rel} points to a separate .tmTheme file for token colors; that is not supported, so only its editor colors apply.`);
      return [];
    };
    return {
      ...base,
      ...json,
      colors: { ...(isObj(base?.colors) ? base.colors : {}), ...(isObj(json.colors) ? json.colors : {}) },
      tokenColors: [...own(base?.tokenColors), ...own(json.tokenColors)],
    };
  }

  return {
    async install(bytes: Buffer, expectedSha256: string): Promise<InstalledExt> {
      const actual = crypto.createHash('sha256').update(bytes).digest('hex');
      if (actual !== expectedSha256.toLowerCase()) throw new VsxError('Checksum mismatch: the download does not match what the registry published, so nothing was installed.', 'checksum');
      let parsed: ReturnType<typeof readVsix>;
      try {
        parsed = readVsix(bytes);
      } catch (err) {
        throw new VsxError(err instanceof Error ? err.message : 'The extension archive could not be read.', 'invalid');
      }
      const d = parsed.description;
      if (d.support === 'code-only') {
        throw new VsxError(`${d.name} is not supported: it needs code to run (and has no themes, grammars or snippets this editor can use).`, 'unsupported');
      }
      if (!idOk(d.id)) throw new VsxError('The extension id is not valid.', 'invalid');

      fs.mkdirSync(dir, { recursive: true });
      const tag = crypto.randomBytes(6).toString('hex');
      const tmp = path.join(dir, `.tmp-${tag}`);
      try {
        const filesDir = path.join(tmp, 'files');
        for (const [rel, data] of parsed.files) {
          const safe = safeRelPath(rel);
          const full = safe && path.resolve(filesDir, safe);
          if (!full || !full.startsWith(filesDir + path.sep)) continue;
          fs.mkdirSync(path.dirname(full), { recursive: true });
          fs.writeFileSync(full, data);
        }
        const record: InstalledExt = { ...d, installedAt: new Date().toISOString(), warnings: parsed.warnings };
        fs.writeFileSync(path.join(tmp, 'description.json'), JSON.stringify(record));
        const final = root(d.id);
        const old = path.join(dir, `.old-${tag}`);
        if (fs.existsSync(final)) fs.renameSync(final, old);
        fs.renameSync(tmp, final);
        rm(old);
        return record;
      } catch (err) {
        rm(tmp);
        throw err;
      }
    },

    list(): InstalledExt[] {
      let names: string[] = [];
      try {
        names = fs.readdirSync(dir);
      } catch {
        return [];
      }
      const out: InstalledExt[] = [];
      for (const n of names) {
        if (n.startsWith('.') || !idOk(n)) continue;
        try {
          out.push(JSON.parse(fs.readFileSync(path.join(dir, n, 'description.json'), 'utf8')) as InstalledExt);
        } catch {
          /* broken entry: skipped, never fatal */
        }
      }
      return out.sort((a, b) => a.id.localeCompare(b.id));
    },

    contents(id: string): ExtContents | null {
      if (!idOk(id)) return null;
      let d: InstalledExt;
      try {
        d = JSON.parse(fs.readFileSync(path.join(root(id), 'description.json'), 'utf8')) as InstalledExt;
      } catch {
        return null;
      }
      const warnings = [...d.warnings];
      const json = (rel: string): unknown | undefined => {
        const text = readFileIn(id, rel);
        if (text === null) return undefined;
        try {
          return parseJsonc(text);
        } catch {
          warnings.push(`${rel} is not valid JSON; skipped.`);
          return undefined;
        }
      };
      const themes: ExtContents['themes'] = [];
      for (const t of d.themes) {
        const merged = loadTheme(id, t.path, warnings);
        if (merged) themes.push({ label: t.label, uiTheme: t.uiTheme, json: merged });
      }
      const grammars: ExtContents['grammars'] = [];
      for (const g of d.grammars) {
        const content = readFileIn(id, g.path);
        if (content !== null) grammars.push({ ...g, content });
      }
      const snippets: ExtContents['snippets'] = [];
      for (const s of d.snippets) {
        const j = json(s.path);
        if (j !== undefined) snippets.push({ language: s.language, json: j });
      }
      const languages: ExtContents['languages'] = d.languages.map((l) => ({
        id: l.id,
        aliases: l.aliases,
        extensions: l.extensions,
        filenames: l.filenames,
        configuration: l.configuration ? json(l.configuration) : undefined,
      }));
      return { id, themes, grammars, snippets, languages, warnings };
    },

    remove(id: string): boolean {
      if (!idOk(id) || !fs.existsSync(root(id))) return false;
      rm(root(id));
      return true;
    },
  };
}
