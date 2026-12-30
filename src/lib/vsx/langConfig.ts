import type * as Monaco from 'monaco-editor';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPair = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'string';

function regex(v: unknown): RegExp | undefined {
  try {
    if (typeof v === 'string' && v) return new RegExp(v);
    if (isObj(v) && typeof v.pattern === 'string') return new RegExp(v.pattern, typeof v.flags === 'string' ? v.flags : undefined);
  } catch {
    /* invalid pattern: ignored */
  }
  return undefined;
}

// monaco.languages.IndentAction: None, Indent, IndentOutdent, Outdent
const INDENT: Record<string, number> = { none: 0, indent: 1, indentOutdent: 2, outdent: 3 };

function pairs(v: unknown, allowNotIn: boolean): Array<{ open: string; close: string; notIn?: string[] }> | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Array<{ open: string; close: string; notIn?: string[] }> = [];
  for (const p of v) {
    if (isPair(p)) out.push({ open: p[0], close: p[1] });
    else if (isObj(p) && typeof p.open === 'string' && typeof p.close === 'string') {
      const notIn = allowNotIn && Array.isArray(p.notIn) ? p.notIn.filter((x): x is string => typeof x === 'string') : undefined;
      out.push({ open: p.open, close: p.close, ...(notIn?.length ? { notIn } : {}) });
    }
  }
  return out.length ? out : undefined;
}

export function toLanguageConfiguration(json: unknown): Monaco.languages.LanguageConfiguration {
  if (!isObj(json)) return {};
  const c: Monaco.languages.LanguageConfiguration = {};

  if (isObj(json.comments)) {
    const comments: Monaco.languages.CommentRule = {};
    if (typeof json.comments.lineComment === 'string') comments.lineComment = json.comments.lineComment;
    if (isPair(json.comments.blockComment)) comments.blockComment = json.comments.blockComment;
    if (comments.lineComment || comments.blockComment) c.comments = comments;
  }
  if (Array.isArray(json.brackets)) {
    const b = json.brackets.filter(isPair);
    if (b.length) c.brackets = b;
  }
  const auto = pairs(json.autoClosingPairs, true);
  if (auto) c.autoClosingPairs = auto;
  const sur = pairs(json.surroundingPairs, false);
  if (sur) c.surroundingPairs = sur;

  if (isObj(json.folding) && isObj(json.folding.markers)) {
    const start = regex(json.folding.markers.start);
    const end = regex(json.folding.markers.end);
    if (start && end) c.folding = { markers: { start, end } };
  }
  const word = regex(json.wordPattern);
  if (word) c.wordPattern = word;

  if (isObj(json.indentationRules)) {
    const inc = regex(json.indentationRules.increaseIndentPattern);
    const dec = regex(json.indentationRules.decreaseIndentPattern);
    if (inc && dec) {
      c.indentationRules = {
        increaseIndentPattern: inc,
        decreaseIndentPattern: dec,
        indentNextLinePattern: regex(json.indentationRules.indentNextLinePattern),
        unIndentedLinePattern: regex(json.indentationRules.unIndentedLinePattern),
      };
    }
  }
  if (Array.isArray(json.onEnterRules)) {
    const rules: Monaco.languages.OnEnterRule[] = [];
    for (const r of json.onEnterRules) {
      if (!isObj(r) || !isObj(r.action)) continue;
      const before = regex(r.beforeText);
      const indent = typeof r.action.indent === 'string' ? INDENT[r.action.indent] : undefined;
      if (!before || indent === undefined) continue;
      rules.push({
        beforeText: before,
        afterText: regex(r.afterText),
        previousLineText: regex(r.previousLineText),
        action: { indentAction: indent as Monaco.languages.IndentAction, appendText: typeof r.action.appendText === 'string' ? r.action.appendText : undefined, removeText: typeof r.action.removeText === 'number' ? r.action.removeText : undefined },
      });
    }
    if (rules.length) c.onEnterRules = rules;
  }
  return c;
}
