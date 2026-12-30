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

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))];

/**
 * Decides what the installed extensions add to the editor. Languages Monaco already ships keep their own
 * tokenizer and configuration (an extension never degrades them); they still receive snippets.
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
  plan.fileTypes = plan.languages.map((l) => ({ id: l.id, extensions: l.extensions, filenames: l.filenames }));

  const usedThemeNames = new Set<string>();
  const configured = new Set<string>();
  const tokenized = new Set<string>();
  for (const ext of all) {
    for (const l of ext.languages) {
      if (newLangs.has(l.id) && l.configuration !== undefined && !configured.has(l.id)) {
        configured.add(l.id);
        plan.configs.push({ languageId: l.id, json: l.configuration });
      }
    }
    for (const g of ext.grammars) {
      plan.grammarSources.push({ scopeName: g.scopeName, path: g.path, content: g.content });
      if (g.language && newLangs.has(g.language) && !tokenized.has(g.language)) {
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
