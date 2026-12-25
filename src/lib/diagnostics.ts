import type { DiagnosticItem } from '../types/ide';

/**
 * Lightweight offline syntax & hygiene analyzer for JSON, JS, TS, and CSS files
 * so the Problems panel provides real immediate feedback without external servers.
 */
export function analyzeFileDiagnostics(filePath: string, content: string): DiagnosticItem[] {
  const items: DiagnosticItem[] = [];
  const lower = filePath.toLowerCase();

  if (lower.endsWith('.json')) {
    try {
      JSON.parse(content);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax.';
      items.push({
        path: filePath,
        line: 1,
        column: 1,
        severity: 'error',
        message: msg,
        source: 'json-check',
      });
    }
    return items;
  }

  const lines = content.split('\n');
  let braceBalance = 0;
  let parenBalance = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/\bconsole\.log\(/.test(line) && (lower.endsWith('.ts') || lower.endsWith('.tsx'))) {
      items.push({
        path: filePath,
        line: i + 1,
        column: line.indexOf('console.log') + 1,
        severity: 'warning',
        message: 'Debug console.log statement detected.',
        source: 'hygiene',
      });
    }
    if (/\bTODO\b|\bFIXME\b/.test(line)) {
      items.push({
        path: filePath,
        line: i + 1,
        column: Math.max(1, line.search(/\b(TODO|FIXME)\b/) + 1),
        severity: 'warning',
        message: `Unresolved note: ${line.trim().slice(0, 80)}`,
        source: 'notes',
      });
    }
    // Strip strings/comments crudely before counting delimiters
    const stripped = line.replace(/\/\/.*$/, '').replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '');
    for (const ch of stripped) {
      if (ch === '{') braceBalance += 1;
      if (ch === '}') braceBalance -= 1;
      if (ch === '(') parenBalance += 1;
      if (ch === ')') parenBalance -= 1;
    }
  }

  if (
    braceBalance !== 0 &&
    (lower.endsWith('.ts') || lower.endsWith('.tsx') || lower.endsWith('.js') || lower.endsWith('.css'))
  ) {
    items.push({
      path: filePath,
      line: lines.length,
      column: 1,
      severity: 'error',
      message: `Unbalanced curly braces (delta: ${braceBalance > 0 ? '+' : ''}${braceBalance}).`,
      source: 'syntax-check',
    });
  }

  if (
    parenBalance !== 0 &&
    (lower.endsWith('.ts') || lower.endsWith('.tsx') || lower.endsWith('.js'))
  ) {
    items.push({
      path: filePath,
      line: lines.length,
      column: 1,
      severity: 'error',
      message: `Unbalanced parentheses (delta: ${parenBalance > 0 ? '+' : ''}${parenBalance}).`,
      source: 'syntax-check',
    });
  }

  return items;
}
