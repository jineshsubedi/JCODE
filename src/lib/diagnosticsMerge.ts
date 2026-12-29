import type { DiagnosticItem } from '../types/ide';

/**
 * Combines the offline analyzer's result for one file with what is already known. While a language
 * server is active for that file it owns the diagnostics (its items are kept, the analyzer's dropped).
 */
export function mergeFileDiagnostics(
  existing: DiagnosticItem[],
  path: string,
  analyzerItems: DiagnosticItem[],
  lspActive: boolean
): DiagnosticItem[] {
  if (lspActive) return existing.filter((d) => d.path !== path || d.origin === 'lsp');
  return [...existing.filter((d) => d.path !== path), ...analyzerItems];
}

/** Replaces the language-server items for one file; the analyzer's items for it are dropped (the server owns the file now). */
export function replaceLspItems(existing: DiagnosticItem[], path: string, items: DiagnosticItem[]): DiagnosticItem[] {
  return [...existing.filter((d) => d.path !== path), ...items];
}
