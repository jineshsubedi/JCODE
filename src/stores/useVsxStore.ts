import { create } from 'zustand';
import type { ExtContents, InstalledExt, VsxSearchHit } from '../../shared/vsxTypes';
import { api } from '../services/api';
import { applyInstalled } from '../lib/vsx/runtime';
import { getLanguageFromPath } from '../lib/language';
import { useIdeStore } from './useIdeStore';

const THEME_KEY = 'opencode.vsx.colorTheme';

export interface VsxTheme {
  name: string;
  label: string;
  extId: string;
  uiTheme: string;
}

interface VsxState {
  /** Which list the Extensions sidebar shows; kept here so switching sidebars does not reset it. */
  source: 'tools' | 'openvsx';
  query: string;
  setSource: (s: 'tools' | 'openvsx') => void;
  setQuery: (q: string) => void;
  hits: VsxSearchHit[];
  searching: boolean;
  searched: boolean;
  searchError: string | null;
  installed: InstalledExt[];
  installing: Record<string, boolean>;
  actionError: string | null;
  themes: VsxTheme[];
  warnings: string[];
  selectedTheme: string | null;
  search: (q: string) => Promise<void>;
  loadInstalled: () => Promise<void>;
  install: (hit: VsxSearchHit) => Promise<void>;
  uninstall: (id: string) => Promise<void>;
  selectTheme: (name: string | null) => void;
}

const readTheme = (): string | null => {
  try {
    return window.localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
};
const writeTheme = (v: string | null): void => {
  try {
    if (v) window.localStorage.setItem(THEME_KEY, v);
    else window.localStorage.removeItem(THEME_KEY);
  } catch {
    /* storage unavailable: the choice just won't persist */
  }
};

export const useVsxStore = create<VsxState>((set, get) => ({
  source: 'tools',
  query: '',
  setSource: (source) => set({ source }),
  setQuery: (query) => set({ query }),
  hits: [],
  searching: false,
  searched: false,
  searchError: null,
  installed: [],
  installing: {},
  actionError: null,
  themes: [],
  warnings: [],
  selectedTheme: typeof window === 'undefined' ? null : readTheme(),

  search: async (q) => {
    set({ searching: true, searchError: null });
    try {
      const { hits } = await api.searchExtensions(q);
      set({ hits, searching: false, searched: true });
    } catch (err) {
      set({ hits: [], searching: false, searched: true, searchError: err instanceof Error ? err.message : 'Search failed.' });
    }
  },

  loadInstalled: async () => {
    try {
      const { extensions } = await api.listInstalledExtensions();
      const contents: ExtContents[] = [];
      for (const e of extensions) {
        try {
          contents.push(await api.getExtensionContents(e.id));
        } catch {
          /* one broken extension must not hide the others */
        }
      }
      const plan = await applyInstalled(contents);
      const themes = plan.themes.map((t) => ({ name: t.name, label: t.label, extId: t.extId, uiTheme: t.uiTheme }));
      set({ installed: extensions, themes, warnings: plan.warnings });
      // File types may have changed: re-detect the language of open tabs that were plain text.
      useIdeStore.setState((st) => ({
        tabs: st.tabs.map((t) => {
          if (t.kind !== 'file' || !t.path || (t.language && t.language !== 'plaintext')) return t;
          const language = getLanguageFromPath(t.path);
          return language === t.language ? t : { ...t, language };
        }),
      }));
      const sel = get().selectedTheme;
      if (sel && !themes.some((t) => t.name === sel)) get().selectTheme(null); // its extension is gone
    } catch {
      set({ installed: [], themes: [] });
    }
  },

  install: async (hit) => {
    set((s) => ({ installing: { ...s.installing, [hit.id]: true }, actionError: null }));
    try {
      await api.installExtension(hit.namespace, hit.name, undefined, true);
      await get().loadInstalled();
      useIdeStore.getState().notify(`Installed ${hit.displayName}`, 'success');
    } catch (err) {
      set({ actionError: err instanceof Error ? err.message : 'Install failed.' });
    } finally {
      set((s) => ({ installing: { ...s.installing, [hit.id]: false } }));
    }
  },

  uninstall: async (id) => {
    set({ actionError: null });
    try {
      await api.uninstallExtension(id);
      await get().loadInstalled();
      useIdeStore.getState().notify(`Removed ${id}`, 'info');
    } catch (err) {
      set({ actionError: err instanceof Error ? err.message : 'Could not remove it.' });
    }
  },

  selectTheme: (name) => {
    writeTheme(name);
    set({ selectedTheme: name });
  },
}));

/** The Monaco theme name to use: the chosen extension theme if it exists, otherwise the app's own. */
export function useEditorTheme(appTheme: 'dark' | 'light'): string {
  const selected = useVsxStore((s) => s.selectedTheme);
  const known = useVsxStore((s) => s.themes.some((t) => t.name === selected));
  if (selected && known) return selected;
  return appTheme === 'dark' ? 'opencode-dark' : 'vs';
}
