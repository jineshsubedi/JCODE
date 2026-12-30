import * as monaco from 'monaco-editor';
import onigWasmUrl from 'vscode-oniguruma/release/onig.wasm?url';
import type { ExtContents } from '../../../shared/vsxTypes';
import { setExtensionFileTypes } from '../language';
import { toLanguageConfiguration } from './langConfig';
import { planRegistrations, type RegistrationPlan } from './plan';
import { createTextMateTokenizer } from './textmate';
import { toMonacoTheme } from './themeConvert';

let builtinLanguages: Set<string> | null = null;
const registered = new Map<string, Set<string>>(); // language id -> file types already given to Monaco
let disposables: monaco.IDisposable[] = [];

function registerLanguage(l: RegistrationPlan['languages'][number]): void {
  const have = registered.get(l.id);
  const parts = [...l.aliases.map((a) => `a:${a}`), ...l.extensions.map((e) => `e:${e}`), ...l.filenames.map((f) => `f:${f}`)];
  const fresh = parts.filter((p) => !have?.has(p));
  if (have && !fresh.length) return;
  monaco.languages.register({
    id: l.id,
    aliases: l.aliases.filter((a) => !have?.has(`a:${a}`)),
    extensions: l.extensions.filter((e) => !have?.has(`e:${e}`)),
    filenames: l.filenames.filter((f) => !have?.has(`f:${f}`)),
  });
  registered.set(l.id, new Set([...(have ?? []), ...parts]));
}

/**
 * Applies everything the installed extensions contribute. Safe to call again after an install or uninstall:
 * providers and configurations are replaced; Monaco cannot forget a language id, so an uninstalled language
 * stays known (as plain text) until the editor reloads.
 */
export async function applyInstalled(contents: ExtContents[]): Promise<RegistrationPlan> {
  for (const d of disposables) d.dispose();
  disposables = [];
  builtinLanguages ??= new Set(monaco.languages.getLanguages().map((l) => l.id));
  const plan = planRegistrations(contents, builtinLanguages);

  for (const l of plan.languages) registerLanguage(l);
  setExtensionFileTypes(plan.fileTypes);

  for (const c of plan.configs) disposables.push(monaco.languages.setLanguageConfiguration(c.languageId, toLanguageConfiguration(c.json)));

  if (plan.tokenizers.length) {
    try {
      const wasm = await (await fetch(onigWasmUrl)).arrayBuffer();
      const tm = await createTextMateTokenizer({ wasm, grammars: plan.grammarSources });
      for (const t of plan.tokenizers) {
        const provider = await tm.createProvider(t.scopeName);
        if (provider) disposables.push(monaco.languages.setTokensProvider(t.languageId, provider));
        else plan.warnings.push(`The grammar ${t.scopeName} could not be loaded; ${t.languageId} stays unhighlighted.`);
      }
    } catch (err) {
      plan.warnings.push(`Syntax highlighting from extensions is unavailable (${err instanceof Error ? err.message : 'tokenizer failed'}).`);
    }
  }

  const byLanguage = new Map<string, RegistrationPlan['snippets'][number]['items']>();
  for (const s of plan.snippets) byLanguage.set(s.languageId, [...(byLanguage.get(s.languageId) ?? []), ...s.items]);
  for (const [languageId, items] of byLanguage) {
    disposables.push(
      monaco.languages.registerCompletionItemProvider(languageId, {
        provideCompletionItems(model, position) {
          const word = model.getWordUntilPosition(position);
          const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
          return {
            suggestions: items.map((i) => ({
              label: { label: i.label, description: i.name },
              kind: monaco.languages.CompletionItemKind.Snippet,
              insertText: i.body,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              documentation: i.description ?? { value: '```\n' + i.body + '\n```' },
              range,
            })),
          };
        },
      })
    );
  }

  for (const t of plan.themes) {
    try {
      monaco.editor.defineTheme(t.name, toMonacoTheme(t.json as never, t.uiTheme));
    } catch (err) {
      plan.warnings.push(`Theme ${t.label} could not be applied (${err instanceof Error ? err.message : 'invalid theme'}).`);
    }
  }
  return plan;
}
