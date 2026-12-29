import { create } from 'zustand';
import { api } from '../../services/api';

export type LspServerInfo = Awaited<ReturnType<typeof api.getLspServers>>['servers'][number];
export type SessionState = { state: 'starting' | 'ready' | 'error'; message?: string };

interface LspState {
  workspace: string | null;
  rootUri: string | null;
  servers: LspServerInfo[];
  sessions: Record<string, SessionState>;
  installError: Record<string, string>;
  /** TypeScript's built-in service already set up; the server can only take over after a reload. */
  needsReload: boolean;
  setNeedsReload: (v: boolean) => void;
  refresh: (workspace: string) => Promise<void>;
  install: (id: string) => Promise<void>;
  setSession: (id: string, s: SessionState | null) => void;
}

export const useLspStore = create<LspState>((set, get) => ({
  workspace: null,
  rootUri: null,
  servers: [],
  sessions: {},
  installError: {},
  needsReload: false,
  setNeedsReload: (v) => set({ needsReload: v }),
  refresh: async (workspace) => {
    try {
      const res = await api.getLspServers(workspace);
      set({ workspace, rootUri: res.rootUri, servers: res.servers });
    } catch {
      set({ workspace, rootUri: null, servers: [] });
    }
  },
  install: async (id) => {
    const workspace = get().workspace;
    set((s) => ({ installError: { ...s.installError, [id]: '' }, servers: s.servers.map((x) => (x.id === id ? { ...x, installing: true } : x)) }));
    try {
      await api.installLspServer(id, true);
    } catch (err) {
      set((s) => ({ installError: { ...s.installError, [id]: err instanceof Error ? err.message : 'Install failed.' } }));
    }
    if (workspace) await get().refresh(workspace);
  },
  setSession: (id, st) =>
    set((s) => {
      const sessions = { ...s.sessions };
      if (st) sessions[id] = st;
      else delete sessions[id];
      return { sessions };
    }),
}));
