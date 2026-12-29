import { EXTENSIONS_CATALOG } from '../data/extensionsCatalog';

export const INSTALLED_STORAGE_KEY = 'opencode.installedExtensions';

export function loadInstalled(storage: Pick<Storage, 'getItem'> | null): Record<string, boolean> {
  const defaults: Record<string, boolean> = {};
  for (const item of EXTENSIONS_CATALOG) defaults[item.id] = item.defaultInstalled;
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(INSTALLED_STORAGE_KEY);
    if (!raw) return defaults;
    const saved: unknown = JSON.parse(raw);
    if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return defaults;
    return { ...defaults, ...(saved as Record<string, boolean>) };
  } catch {
    return defaults;
  }
}
