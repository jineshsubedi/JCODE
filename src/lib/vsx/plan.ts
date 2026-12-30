import type { ExtContents, UiTheme } from '../../../shared/vsxTypes';
import { toSnippetItems, type SnippetItem } from './snippets';
import type { GrammarSource } from './textmate';

export interface RegistrationPlan {
  /** Languages Monaco does not know yet. */
  languages: Array<{ id: string; aliases: string[]; extensions: string[]; filenames: string[] }>;
  configs: Array<{ languageId: string; json: unknown }>;
  tokenizers: Array<{ languageId: string; scopeName: string }>;
  snippets: Array<{ languageId: string; items: SnippetItem[] }>;
  themes: Array<{ name: string; label: string; extId: string; uiTheme: UiTheme; json: unknown }>;
  grammarSources: GrammarSource[];
  fileTypes: Array<{ id: string; extensions: string[]; filenames: string[] }>;
  warnings: string[];
}

/** VS Code language ids that Monaco names differently. */
const VSCODE_TO_MONACO: Record<string, string> = {
  typescriptreact: 'typescript',
  javascriptreact: 'javascript',
  shellscript: 'shell',
  jsonc: 'json',
};

/** Languages with Monaco language services behind them: an extension never replaces their tokenizer or configuration. */
const PROTECTED = new Set(['plaintext', 'typescript', 'javascript', 'json', 'css', 'scss', 'less', 'html']);

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))];

/**
 * Decides what the installed extensions add to the editor. Unknown languages are registered. Languages Monaco
 * ships only as a light tokenizer (GraphQL, Python, Go...) take the extension's grammar and configuration; those
 * with language services (TypeScript, JSON, CSS, HTML...) keep their own. Every language can receive snippets.
 */
export function planRegistrations(all: ExtContents[], known: Set<string>): RegistrationPlan {
  const plan: RegistrationPlan = { languages: [], configs: [], tokenizers: [], snippets: [], themes: [], grammarSources: [], fileTypes: [], warnings: [] };
  const newLangs = new Map<string, RegistrationPlan['languages'][number]>();

  for (const ext of all) {
    for (const w of ext.warnings) plan.warnings.push(`${ext.id}: ${w}`);
    for (const l of ext.languages) {
      if (known.has(l.id)) continue;
      const have = newLangs.get(l.id);
      if (have) {
        have.aliases = union(have.aliases, l.aliases);
        have.extensions = union(have.extensions, l.extensions);
        have.filenames = union(have.filenames, l.filenames);
      } else {
        newLangs.set(l.id, { id: l.id, aliases: [...l.aliases], extensions: [...l.extensions], filenames: [...l.filenames] });
      }
    }
  }
  plan.languages = [...newLangs.values()];
  const eligible = (id: string) => newLangs.has(id) || (known.has(id) && !PROTECTED.has(id));

  const types = new Map<string, { id: string; extensions: string[]; filenames: string[] }>();
  for (const ext of all) {
    for (const l of ext.languages) {
      if (PROTECTED.has(l.id) || (!l.extensions.length && !l.filenames.length)) continue;
      const t = types.get(l.id) ?? { id: l.id, extensions: [], filenames: [] };
      t.extensions = union(t.extensions, l.extensions);
      t.filenames = union(t.filenames, l.filenames);
      types.set(l.id, t);
    }
  }
  plan.fileTypes = [...types.values()];

  const usedThemeNames = new Set<string>();
  const configured = new Set<string>();
  const tokenized = new Set<string>();
  for (const ext of all) {
    for (const l of ext.languages) {
      if (eligible(l.id) && l.configuration !== undefined && !configured.has(l.id)) {
        configured.add(l.id);
        plan.configs.push({ languageId: l.id, json: l.configuration });
      }
    }
    for (const g of ext.grammars) {
      plan.grammarSources.push({ scopeName: g.scopeName, path: g.path, content: g.content });
      if (g.language && eligible(g.language) && !tokenized.has(g.language)) {
        tokenized.add(g.language);
        plan.tokenizers.push({ languageId: g.language, scopeName: g.scopeName });
      }
    }
    for (const s of ext.snippets) {
      const items = toSnippetItems(s.json);
      const languageId = VSCODE_TO_MONACO[s.language] ?? s.language;
      if (items.length) plan.snippets.push({ languageId, items });
    }
    for (const t of ext.themes) {
      // Monaco only accepts letters, digits and hyphens in a theme name.
      const stem = `vsx-${slug(ext.id)}-${slug(t.label) || 'theme'}`;
      let name = stem;
      for (let n = 2; usedThemeNames.has(name); n++) name = `${stem}-${n}`;
      usedThemeNames.add(name);
      plan.themes.push({ name, label: t.label, extId: ext.id, uiTheme: t.uiTheme, json: t.json });
    }
  }
  return plan;
}
