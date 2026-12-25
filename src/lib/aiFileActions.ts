export interface ParsedFileAction {
  path: string;
  action: 'create' | 'update';
  content: string;
  source: 'xml-file' | 'fenced-path' | 'comment-path';
}

/**
 * Validates and normalizes a workspace-relative file path proposed by an AI model.
 * Returns null if the path escapes the workspace, is absolute, or is empty.
 */
export function sanitizeAiRelativePath(raw: string): string | null {
  const cleaned = raw.trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\\/g, '/');
  if (!cleaned || cleaned.includes('\0')) return null;
  if (cleaned.startsWith('/') || cleaned.startsWith('~') || /^[a-zA-Z]:/.test(cleaned)) {
    return null;
  }
  const stripped = cleaned.replace(/^\.\//, '');
  if (!stripped || stripped === '.') return null;
  const segments = stripped.split('/');
  if (segments.some((seg) => seg === '' || seg === '.' || seg === '..')) {
    return null;
  }
  return segments.join('/');
}

function normalizeCodeContent(raw: string): string {
  // Trim only a single leading/trailing blank line introduced by tag/fence formatting
  let out = raw.replace(/^\r?\n/, '').replace(/\r?\n$/, '');
  if (out.length > 0 && !out.endsWith('\n')) {
    out += '\n';
  }
  return out;
}

/**
 * Extracts structured file create/update proposals from a local model response.
 * Supports:
 *   1. <file path="src/app.ts" action="create|update">...</file>
 *   2. ```ts path=src/app.ts  (or file=src/app.ts or ```ts:src/app.ts)
 *   3. Fenced code blocks starting with // file: src/app.ts (or # file:, -- file:, <!-- file: -->)
 *
 * Deduplicates by normalized relative path (latest proposal wins).
 */
export function parseAiFileActions(responseText: string): ParsedFileAction[] {
  if (!responseText || typeof responseText !== 'string') return [];
  const byPath = new Map<string, ParsedFileAction>();

  // 1. XML-style <file path="..." action="...">...</file>
  const xmlRegex = /<file\s+([^>]*?)>([\s\S]*?)<\/file>/gi;
  let xmlMatch: RegExpExecArray | null;
  while ((xmlMatch = xmlRegex.exec(responseText)) !== null) {
    const attrs = xmlMatch[1] ?? '';
    const body = xmlMatch[2] ?? '';
    const pathMatch = attrs.match(/\bpath\s*=\s*["']([^"']+)["']/i);
    if (!pathMatch) continue;
    const safePath = sanitizeAiRelativePath(pathMatch[1]);
    if (!safePath) continue;

    const actionMatch = attrs.match(/\baction\s*=\s*["'](create|update|modify|write)["']/i);
    const rawAction = actionMatch?.[1]?.toLowerCase() ?? 'update';
    const action: 'create' | 'update' = rawAction === 'create' ? 'create' : 'update';

    // Strip optional nested markdown code fence inside <file> tags (common with small local models)
    let inner = body;
    const nestedFence = inner.match(/^\s*```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```\s*$/);
    if (nestedFence) {
      inner = nestedFence[1];
    }

    byPath.set(safePath, {
      path: safePath,
      action,
      content: normalizeCodeContent(inner),
      source: 'xml-file',
    });
  }

  // 2. Fenced code blocks with header path or leading file comment
  const fenceRegex = /```([^\n`]*)\r?\n([\s\S]*?)```/g;
  let fenceMatch: RegExpExecArray | null;
  while ((fenceMatch = fenceRegex.exec(responseText)) !== null) {
    const info = (fenceMatch[1] ?? '').trim();
    const body = fenceMatch[2] ?? '';

    // Skip blocks that sit inside an already parsed <file> block
    const matchIndex = fenceMatch.index;
    const before = responseText.slice(0, matchIndex);
    const lastOpen = before.lastIndexOf('<file ');
    const lastClose = before.lastIndexOf('</file>');
    if (lastOpen > lastClose) continue;

    // Form 2a: ```ts path=src/foo.ts or file=src/foo.ts or ```ts:src/foo.ts
    const attrPath = info.match(/(?:path|file)\s*=\s*["']?([^\s"']+)["']?/i);
    const colonPath = info.match(/^[a-zA-Z0-9_+-]+:([^\s]+)$/);
    const headerCandidate = attrPath?.[1] ?? colonPath?.[1] ?? null;

    if (headerCandidate) {
      const safePath = sanitizeAiRelativePath(headerCandidate);
      if (safePath && !byPath.has(safePath)) {
        byPath.set(safePath, {
          path: safePath,
          action: 'update',
          content: normalizeCodeContent(body),
          source: 'fenced-path',
        });
      }
      continue;
    }

    // Form 2b: First line comment like "// file: src/foo.ts" or "# filepath: app.py"
    const lines = body.split(/\r?\n/);
    const firstLine = (lines[0] ?? '').trim();
    const commentMatch = firstLine.match(
      /^(?:\/\/|#|\/\*|--|<!--)\s*(?:file|filepath|path)\s*:\s*([^\s*]+?)(?:\s*\*\/|\s*-->)?$/i
    );
    if (commentMatch) {
      const safePath = sanitizeAiRelativePath(commentMatch[1]);
      if (safePath && !byPath.has(safePath)) {
        const rest = lines.slice(1).join('\n');
        byPath.set(safePath, {
          path: safePath,
          action: 'update',
          content: normalizeCodeContent(rest),
          source: 'comment-path',
        });
      }
    }
  }

  return Array.from(byPath.values());
}

/**
 * Strips raw <file>...</file> bodies from chat display when actions have already
 * been extracted into interactive cards, keeping prose readable.
 */
export function stripXmlFileBodiesForDisplay(responseText: string): string {
  return responseText
    .replace(/<file\s+[^>]*>[\s\S]*?<\/file>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
