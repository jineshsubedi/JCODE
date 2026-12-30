import type * as Monaco from 'monaco-editor';
import * as textmateNs from 'vscode-textmate';
import type { IGrammar, StateStack } from 'vscode-textmate';
import * as onigNs from 'vscode-oniguruma';

// Both packages are CommonJS bundles: depending on the loader (Node ESM, Vite) their exports sit on the namespace
// or on its `default`, so read them from whichever has them.
const pick = <T extends object>(ns: T): T => ((ns as unknown as { default?: T }).default ?? ns) as T;
const { INITIAL, Registry, parseRawGrammar } = pick(textmateNs);
const { createOnigScanner, createOnigString, loadWASM } = pick(onigNs);

export const MAX_LINE_LENGTH = 2000;
const LINE_TIME_LIMIT_MS = 50;

export interface GrammarSource {
  scopeName: string;
  /** File name, used only to tell JSON from XML plist grammars. */
  path: string;
  content: string;
}

let wasmReady: Promise<void> | null = null;
function ensureWasm(wasm: ArrayBuffer | Response): Promise<void> {
  wasmReady ??= loadWASM(wasm as never).catch((err) => {
    wasmReady = null;
    throw err;
  });
  return wasmReady;
}

class State implements Monaco.languages.IState {
  constructor(readonly stack: StateStack) {}
  clone(): State {
    return this; // StateStack is immutable
  }
  equals(other: Monaco.languages.IState): boolean {
    return other instanceof State && (other.stack === this.stack || other.stack.equals(this.stack));
  }
}

/**
 * Monaco themes match a token's name against rule prefixes, so the best token name is the deepest scope that a
 * theme is likely to style: skip `meta.*` wrappers (themes rarely color them) and the root `source.*`/`text.*`.
 */
function tokenScope(scopes: string[]): string {
  for (let i = scopes.length - 1; i > 0; i--) if (!scopes[i].startsWith('meta.')) return scopes[i];
  return scopes[scopes.length - 1] ?? '';
}

export async function createTextMateTokenizer(opts: { wasm: ArrayBuffer | Response; grammars: GrammarSource[] }) {
  await ensureWasm(opts.wasm);
  const bySource = new Map(opts.grammars.map((g) => [g.scopeName, g]));
  const registry = new Registry({
    onigLib: Promise.resolve({ createOnigScanner, createOnigString }),
    loadGrammar: async (scopeName) => {
      const src = bySource.get(scopeName);
      if (!src) return null;
      try {
        return parseRawGrammar(src.content, src.path);
      } catch {
        return null;
      }
    },
  });

  return {
    async createProvider(scopeName: string): Promise<Monaco.languages.TokensProvider | null> {
      if (!bySource.has(scopeName)) return null;
      let grammar: IGrammar | null = null;
      try {
        grammar = await registry.loadGrammar(scopeName);
      } catch {
        return null;
      }
      if (!grammar) return null;
      const g = grammar;
      return {
        getInitialState: () => new State(INITIAL),
        tokenize(line, state) {
          const prev = state as State;
          if (line.length > MAX_LINE_LENGTH) return { tokens: [{ startIndex: 0, scopes: '' }], endState: prev };
          const r = g.tokenizeLine(line, prev.stack, LINE_TIME_LIMIT_MS);
          if (r.stoppedEarly) return { tokens: [{ startIndex: 0, scopes: '' }], endState: prev };
          const tokens: Monaco.languages.IToken[] = [];
          for (const t of r.tokens) {
            const scopes = tokenScope(t.scopes);
            if (tokens.length && tokens[tokens.length - 1].scopes === scopes) continue; // same look: merge with the previous token
            tokens.push({ startIndex: t.startIndex, scopes });
          }
          return { tokens, endState: new State(r.ruleStack) };
        },
      };
    },
  };
}
