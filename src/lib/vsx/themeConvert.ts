import type * as Monaco from 'monaco-editor';

type ThemeJson = { colors?: unknown; tokenColors?: unknown };
export type UiTheme = 'vs' | 'vs-dark' | 'hc-black' | 'hc-light';

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** TextMate scope prefix -> Monaco (Monarch) token names that mean the same thing. */
const MONACO_ALIASES: Array<[string, string[]]> = [
  ['constant.numeric', ['number']],
  ['storage', ['keyword']],
  ['entity.name.type', ['type']],
  ['entity.name.class', ['type']],
  ['support.type', ['type']],
  ['support.class', ['type']],
  ['entity.name.tag', ['tag']],
  ['entity.other.attribute-name', ['attribute.name']],
  ['string.regexp', ['regexp']],
  ['punctuation', ['delimiter']],
  ['keyword.operator', ['operator', 'delimiter']],
  ['invalid', ['invalid']],
];

function scopesOf(scope: unknown): string[] {
  const raw = Array.isArray(scope) ? scope : typeof scope === 'string' ? scope.split(',') : [];
  const out: string[] = [];
  for (const s of raw) {
    if (typeof s !== 'string') continue;
    const t = s.trim();
    if (!t || /[|()&]/.test(t) || /(^|\s)-/.test(t)) continue; // selector syntax Monaco cannot express
    const parts = t.split(/\s+/).filter((p) => p !== '>');
    out.push(parts[parts.length - 1]);
  }
  return out;
}

export function toMonacoTheme(json: ThemeJson, uiTheme: UiTheme): Monaco.editor.IStandaloneThemeData {
  const colors: Record<string, string> = {};
  if (isObj(json.colors)) {
    for (const [k, v] of Object.entries(json.colors)) if (typeof v === 'string' && HEX.test(v)) colors[k] = v;
  }
  const rules: Monaco.editor.ITokenThemeRule[] = [];
  if (Array.isArray(json.tokenColors)) {
    for (const entry of json.tokenColors) {
      if (!isObj(entry) || !isObj(entry.settings)) continue;
      const { foreground, background, fontStyle } = entry.settings as Record<string, unknown>;
      const fg = typeof foreground === 'string' && HEX.test(foreground) ? foreground : undefined;
      const hasScope = entry.scope !== undefined && entry.scope !== '';
      if (!hasScope) {
        if (fg && !colors['editor.foreground']) colors['editor.foreground'] = fg;
        if (typeof background === 'string' && HEX.test(background) && !colors['editor.background']) colors['editor.background'] = background;
        continue;
      }
      const style = typeof fontStyle === 'string' ? fontStyle : undefined;
      if (!fg && style === undefined) continue;
      for (const scope of scopesOf(entry.scope)) {
        const make = (token: string): Monaco.editor.ITokenThemeRule => ({
          token,
          ...(fg ? { foreground: fg.slice(1) } : {}),
          ...(style !== undefined ? { fontStyle: style } : {}),
        });
        rules.push(make(scope));
        for (const [prefix, extra] of MONACO_ALIASES) {
          if (scope === prefix || scope.startsWith(`${prefix}.`)) for (const e of extra) rules.push(make(e));
        }
      }
    }
  }
  return { base: uiTheme, inherit: true, rules, colors };
}
