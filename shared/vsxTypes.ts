// Types shared by the backend (server/vsx) and the browser (src/lib/vsx).
export type UiTheme = 'vs' | 'vs-dark' | 'hc-black' | 'hc-light';

export interface ExtDescription {
  id: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  hasCode: boolean;
  themes: Array<{ label: string; uiTheme: UiTheme; path: string }>;
  grammars: Array<{ language?: string; scopeName: string; path: string; embeddedLanguages?: Record<string, string> }>;
  snippets: Array<{ language: string; path: string }>;
  languages: Array<{ id: string; aliases: string[]; extensions: string[]; filenames: string[]; configuration?: string }>;
  support: 'data' | 'data-and-code' | 'code-only';
}

export interface InstalledExt extends ExtDescription {
  installedAt: string;
  warnings: string[];
}

export interface ExtContents {
  id: string;
  themes: Array<{ label: string; uiTheme: UiTheme; json: unknown }>;
  grammars: Array<{ language?: string; scopeName: string; path: string; content: string; embeddedLanguages?: Record<string, string> }>;
  snippets: Array<{ language: string; json: unknown }>;
  languages: Array<{ id: string; aliases: string[]; extensions: string[]; filenames: string[]; configuration?: unknown }>;
  warnings: string[];
}

export interface VsxSearchHit {
  id: string;
  namespace: string;
  name: string;
  displayName: string;
  version: string;
  description: string;
  downloads: number;
  iconUrl?: string;
}
