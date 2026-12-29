export interface LspPosition { line: number; character: number }
export interface LspRange { start: LspPosition; end: LspPosition }

const encodeSegments = (p: string) => p.split('/').map(encodeURIComponent).join('/');

/** `rootUri` is the workspace folder as a file URI; `relPath` is the editor's workspace-relative path. */
export function pathToUri(rootUri: string, relPath: string): string {
  return `${rootUri.replace(/\/+$/, '')}/${encodeSegments(relPath.replace(/^[/\\]+/, ''))}`;
}

const normalizeUri = (u: string): string => {
  try {
    return decodeURIComponent(u).replace(/^file:\/\/\/([A-Za-z]):/, (_m, d: string) => `file:///${d.toLowerCase()}:`);
  } catch {
    return u;
  }
};

/** Relative path for a URI inside the workspace, or null (outside the root, the root itself, or `..` tricks). */
export function uriToPath(rootUri: string, uri: string): string | null {
  const root = normalizeUri(rootUri).replace(/\/+$/, '');
  const target = normalizeUri(uri);
  if (!target.startsWith(`${root}/`)) return null;
  const rel = target.slice(root.length + 1);
  if (!rel || rel.split('/').some((seg) => seg === '..' || seg === '.')) return null;
  return rel;
}

const EXT_LANGUAGE: Record<string, string> = {
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'typescriptreact',
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascriptreact',
  py: 'python', pyi: 'python', go: 'go', rs: 'rust',
  c: 'c', h: 'c', cc: 'cpp', cpp: 'cpp', cxx: 'cpp', hpp: 'cpp', hh: 'cpp', hxx: 'cpp',
  json: 'json', md: 'markdown', css: 'css', html: 'html',
};

export function lspLanguageId(path: string): string {
  const name = path.split('/').pop() ?? path;
  const dot = name.lastIndexOf('.');
  return dot > 0 ? (EXT_LANGUAGE[name.slice(dot + 1).toLowerCase()] ?? 'plaintext') : 'plaintext';
}

// Both protocols count columns in UTF-16 code units, so only the base (0 vs 1) differs.
export const toLspPosition = (p: { lineNumber: number; column: number }): LspPosition => ({ line: p.lineNumber - 1, character: p.column - 1 });

export const fromLspRange = (r: LspRange) => ({
  startLineNumber: r.start.line + 1,
  startColumn: r.start.character + 1,
  endLineNumber: r.end.line + 1,
  endColumn: r.end.character + 1,
});

// LSP CompletionItemKind (1-based) -> monaco.languages.CompletionItemKind (0-based enum values).
const KIND_MAP: Record<number, number> = {
  1: 18, 2: 0, 3: 1, 4: 2, 5: 3, 6: 4, 7: 5, 8: 7, 9: 8, 10: 9, 11: 12, 12: 13, 13: 15, 14: 17,
  15: 25, 16: 19, 17: 20, 18: 21, 19: 23, 20: 16, 21: 14, 22: 6, 23: 10, 24: 11, 25: 24,
};
export const completionKind = (kind: number | undefined): number => (kind !== undefined ? (KIND_MAP[kind] ?? 18) : 18);

// monaco.MarkerSeverity: Hint 1, Info 2, Warning 4, Error 8.
export const markerSeverity = (s: number | undefined): number => ({ 1: 8, 2: 4, 3: 2, 4: 1 } as Record<number, number>)[s ?? 1] ?? 8;

export const problemSeverity = (s: number | undefined): 'error' | 'warning' | null =>
  s === undefined || s === 1 ? 'error' : s === 2 ? 'warning' : null;

type Markup = string | { kind?: string; value: string } | { language: string; value: string } | null | undefined;

export function markupToString(v: Markup | Markup[]): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(markupToString).filter(Boolean).join('\n\n');
  if (typeof v === 'string') return v;
  if ('language' in v) return `\`\`\`${v.language}\n${v.value}\n\`\`\``;
  return v.value;
}

export function lspWsUrl(loc: { protocol: string; host: string }, workspace: string, serverId: string): string {
  const scheme = loc.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${loc.host}/api/lsp/ws?workspace=${encodeURIComponent(workspace)}&server=${encodeURIComponent(serverId)}`;
}

export const monacoLanguageFor = (lspId: string): string =>
  lspId === 'typescriptreact' ? 'typescript' : lspId === 'javascriptreact' ? 'javascript' : lspId;
