export type UiTheme = 'vs' | 'vs-dark' | 'hc-black' | 'hc-light';

export interface ExtDescription {
  id: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  hasCode: boolean;
  themes: Array<{ label: string; uiTheme: UiTheme; path: string }>;
  grammars: Array<{ language?: string; scopeName: string; path: string; embeddedLanguages?: Record<string, string> }>;
  snippets: Array<{ language: string; path: string }>;
  languages: Array<{ id: string; aliases: string[]; extensions: string[]; filenames: string[]; configuration?: string }>;
  support: 'data' | 'data-and-code' | 'code-only';
}

const ID_PART = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const UI_THEMES: UiTheme[] = ['vs', 'vs-dark', 'hc-black', 'hc-light'];

export const isValidIdPart = (s: unknown): s is string => typeof s === 'string' && ID_PART.test(s) && !s.includes('..');

const obj = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const strs = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string');

/** Normalizes a path declared in package.json to a relative path inside `extension/`, or null if it escapes. */
export function safeRelPath(p: unknown): string | null {
  if (typeof p !== 'string' || !p || p.includes('\0')) return null;
  if (p.startsWith('/') || p.startsWith('\\') || /^[A-Za-z]:/.test(p)) return null;
  const out: string[] = [];
  for (const seg of p.replace(/\\/g, '/').split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!out.length) return null;
      out.pop();
    } else out.push(seg);
  }
  return out.length ? out.join('/') : null;
}

export function describeExtension(pkg: unknown, nls: Record<string, string> = {}): ExtDescription | null {
  const p = obj(pkg);
  if (!p || !isValidIdPart(p.name) || !isValidIdPart(p.publisher) || typeof p.version !== 'string') return null;
  const tr = (v: unknown): string | undefined => {
    const s = str(v);
    const m = s && /^%(.+)%$/.exec(s);
    return m ? (nls[m[1]] ?? s) : s;
  };
  const c = obj(p.contributes) ?? {};

  const themes: ExtDescription['themes'] = [];
  for (const t of arr(c.themes)) {
    const o = obj(t);
    const label = o && tr(o.label ?? o.id);
    const path = o && safeRelPath(o.path);
    if (!o || !label || !path) continue;
    themes.push({ label, uiTheme: UI_THEMES.includes(o.uiTheme as UiTheme) ? (o.uiTheme as UiTheme) : 'vs-dark', path });
  }

  const grammars: ExtDescription['grammars'] = [];
  for (const g of arr(c.grammars)) {
    const o = obj(g);
    const path = o && safeRelPath(o.path);
    const scopeName = o && str(o.scopeName);
    if (!o || !path || !scopeName) continue;
    const embedded = obj(o.embeddedLanguages);
    grammars.push({
      language: str(o.language),
      scopeName,
      path,
      embeddedLanguages: embedded ? Object.fromEntries(Object.entries(embedded).filter(([, v]) => typeof v === 'string')) as Record<string, string> : undefined,
    });
  }

  const snippets: ExtDescription['snippets'] = [];
  for (const s of arr(c.snippets)) {
    const o = obj(s);
    const path = o && safeRelPath(o.path);
    const language = o && str(o.language);
    if (path && language) snippets.push({ language, path });
  }

  const languages: ExtDescription['languages'] = [];
  for (const l of arr(c.languages)) {
    const o = obj(l);
    const id = o && str(o.id);
    if (!o || !id) continue;
    languages.push({
      id,
      aliases: strs(o.aliases),
      extensions: strs(o.extensions),
      filenames: strs(o.filenames),
      configuration: safeRelPath(o.configuration) ?? undefined,
    });
  }

  const hasCode = typeof p.main === 'string' || typeof p.browser === 'string';
  const hasData = themes.length + grammars.length + snippets.length + languages.length > 0;
  return {
    id: `${p.publisher}.${p.name}`,
    name: tr(p.displayName) || (p.name as string),
    publisher: p.publisher as string,
    version: p.version,
    description: tr(p.description) ?? '',
    hasCode,
    themes,
    grammars,
    snippets,
    languages,
    support: !hasData ? 'code-only' : hasCode ? 'data-and-code' : 'data',
  };
}
