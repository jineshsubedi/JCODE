import { create } from 'zustand';
import { INSTALLED_STORAGE_KEY, loadInstalled } from '../lib/installedExtensions';

interface ExtensionsState {
  installed: Record<string, boolean>;
  setInstalled: (id: string, on: boolean) => void;
  installMany: (ids: string[]) => void;
}

const browserStorage = typeof window === 'undefined' ? null : window.localStorage;

function persist(installed: Record<string, boolean>): void {
  try {
    browserStorage?.setItem(INSTALLED_STORAGE_KEY, JSON.stringify(installed));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export const useExtensionsStore = create<ExtensionsState>((set) => ({
  installed: loadInstalled(browserStorage),
  setInstalled: (id, on) =>
    set((s) => {
      const installed = { ...s.installed, [id]: on };
      persist(installed);
      return { installed };
    }),
  installMany: (ids) =>
    set((s) => {
      const installed = { ...s.installed };
      for (const id of ids) installed[id] = true;
      persist(installed);
      return { installed };
    }),
}));
