import { create } from 'zustand';
import { api } from '../services/api';
import { analyzeFileDiagnostics } from '../lib/diagnostics';
import { getLanguageFromPath } from '../lib/language';
import type {
  ActivityId,
  AgentLogEntry,
  BottomTabId,
  CatalogModel,
  ChatMessage,
  DiagnosticItem,
  DownloadJob,
  EditorTab,
  FileNode,
  GitStatusResult,
  HardwareProfile,
  IdeSettings,
  PendingDiffApproval,
  RuntimeStatus,
  TerminalEntry,
  WorkspaceEntry,
} from '../types/ide';

const DEFAULT_SETTINGS: IdeSettings = {
  theme: 'dark',
  fontSize: 13,
  tabSize: 2,
  minimap: true,
  wordWrap: false,
  autocompleteEnabled: true,
  autocompleteDebounceMs: 320,
  autocompleteModel: 'qwen2.5-coder:1.5b',
  defaultChatModel: 'qwen2.5-coder:7b',
  runtimeProvider: 'ollama',
  runtimeEndpoint: 'http://127.0.0.1:11434',
  contextWindow: 8192,
  gpuLayers: 35,
  temperature: 0.2,
  telemetryEnabled: false,
  localOnlyMode: true,
  requireCommandApproval: true,
  onboardingCompleted: false,
};

interface IdeState {
  ready: boolean;
  workspaces: WorkspaceEntry[];
  workspacesRoot: string;
  activeWorkspace: string;
  activeWorkspacePath: string;
  fileTree: FileNode[];
  expandedFolders: Record<string, boolean>;
  activity: ActivityId;
  sidebarOpen: boolean;
  assistantOpen: boolean;
  bottomPanelOpen: boolean;
  bottomTab: BottomTabId;
  splitEditorOpen: boolean;
  markdownPreviewOpen: boolean;
  commandPaletteOpen: boolean;
  quickOpenOpen: boolean;
  openFolderModalOpen: boolean;
  onboardingOpen: boolean;
  tabs: EditorTab[];
  activeTabId: string | null;
  secondaryTabId: string | null;
  recentFiles: string[];
  cursorPosition: { line: number; column: number };
  selectedCode: string;
  goToLineTarget: { tabId: string; line: number; ts: number } | null;
  editorActionRequest: { action: 'find' | 'format'; ts: number } | null;
  diagnostics: DiagnosticItem[];
  outputLogs: string[];
  aiActivityLogs: string[];
  hardware: HardwareProfile | null;
  runtimeStatus: RuntimeStatus | null;
  settings: IdeSettings;
  catalogModels: CatalogModel[];
  catalogQuery: string;
  catalogSourceNote: string;
  catalogRegistryStatus: 'live' | 'offline-fallback';
  catalogLoading: boolean;
  catalogLoadingMore: boolean;
  catalogHasMore: boolean;
  catalogNextOffset: number;
  downloadJobs: DownloadJob[];
  chatHistory: ChatMessage[];
  chatSending: boolean;
  assistantMode: 'chat' | 'agent';
  agentHistory: AgentLogEntry[];
  gitStatus: GitStatusResult | null;
  terminalHistory: TerminalEntry[];
  pendingDiff: PendingDiffApproval | null;
  pendingDownloadModel: CatalogModel | null;
  toast: { message: string; tone: 'info' | 'error' | 'success' } | null;

  initialize: () => Promise<void>;
  setActivity: (id: ActivityId) => void;
  toggleSidebar: () => void;
  toggleAssistant: () => void;
  toggleBottomPanel: () => void;
  setBottomTab: (tab: BottomTabId) => void;
  toggleSplitEditor: () => void;
  toggleMarkdownPreview: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setQuickOpenOpen: (open: boolean) => void;
  setOpenFolderModalOpen: (open: boolean) => void;
  setOnboardingOpen: (open: boolean) => void;
  setAssistantMode: (mode: 'chat' | 'agent') => void;
  setCursorPosition: (pos: { line: number; column: number }) => void;
  setSelectedCode: (code: string) => void;
  goToLine: (line: number, filePath?: string) => Promise<void>;
  requestEditorAction: (action: 'find' | 'format') => void;
  toggleFolder: (path: string) => void;
  collapseAllFolders: () => void;
  notify: (message: string, tone?: 'info' | 'error' | 'success') => void;
  logOutput: (line: string) => void;
  logAiActivity: (line: string) => void;

  refreshTree: () => Promise<void>;
  switchWorkspace: (id: string) => Promise<void>;
  openLocalFolder: (folderPath: string) => Promise<void>;
  pickAndOpenLocalFolder: () => Promise<void>;
  removeWorkspace: (id: string) => Promise<void>;
  createSampleProject: () => Promise<void>;
  createWorkspace: (name: string, template: 'typescript' | 'python' | 'empty') => Promise<void>;
  openFile: (filePath: string) => Promise<void>;
  openSpecialTab: (kind: 'marketplace' | 'runtime' | 'rest' | 'database', title: string) => void;
  openDiffTab: (title: string, original: string, modified: string, filePath?: string) => void;
  closeTab: (id: string) => void;
  closeOtherTabs: (id: string) => void;
  closeAllTabs: () => void;
  setActiveTab: (id: string) => void;
  updateTabContent: (id: string, content: string) => void;
  saveActiveFile: () => Promise<void>;
  createEntry: (relPath: string, type: 'file' | 'folder') => Promise<void>;
  renameEntry: (oldPath: string, newPath: string) => Promise<void>;
  deleteEntry: (relPath: string) => Promise<void>;

  refreshHardware: () => Promise<void>;
  refreshRuntime: () => Promise<void>;
  discoverModels: (query: string, opts?: { append?: boolean }) => Promise<void>;
  loadMoreModels: () => Promise<void>;
  updateSettings: (patch: Partial<IdeSettings>) => Promise<void>;
  requestDownloadModel: (model: CatalogModel | null) => void;
  confirmDownloadModel: (model: CatalogModel, quantization: string) => Promise<void>;
  cancelDownloadJob: (id: string) => void;

  refreshGit: () => Promise<void>;
  runTerminalCommand: (command: string) => Promise<void>;
  clearTerminal: () => void;
  sendChatMessage: (prompt: string, contextFiles: string[], contextSnippet: string) => Promise<void>;
  clearChatHistory: () => Promise<void>;
  recordAgentAction: (entry: Omit<AgentLogEntry, 'id' | 'timestamp'>) => Promise<void>;
  setPendingDiff: (diff: PendingDiffApproval | null) => void;
  applyPendingDiff: () => Promise<void>;
}

export const useIdeStore = create<IdeState>((set, get) => ({
  ready: false,
  workspaces: [],
  workspacesRoot: '',
  activeWorkspace: '',
  activeWorkspacePath: '',
  fileTree: [],
  expandedFolders: {},
  activity: 'explorer',
  sidebarOpen: true,
  assistantOpen: true,
  bottomPanelOpen: true,
  bottomTab: 'terminal',
  splitEditorOpen: false,
  markdownPreviewOpen: false,
  commandPaletteOpen: false,
  quickOpenOpen: false,
  openFolderModalOpen: false,
  onboardingOpen: false,
  tabs: [],
  activeTabId: null,
  secondaryTabId: null,
  recentFiles: [],
  cursorPosition: { line: 1, column: 1 },
  selectedCode: '',
  goToLineTarget: null,
  editorActionRequest: null,
  diagnostics: [],
  outputLogs: ['OpenCode Studio initialized (local-first mode, telemetry disabled).'],
  aiActivityLogs: ['Ready. Waiting for local AI runtime connection.'],
  hardware: null,
  runtimeStatus: null,
  settings: DEFAULT_SETTINGS,
  catalogModels: [],
  catalogQuery: '',
  catalogSourceNote: '',
  catalogRegistryStatus: 'offline-fallback',
  catalogLoading: false,
  catalogLoadingMore: false,
  catalogHasMore: false,
  catalogNextOffset: 0,
  downloadJobs: [],
  chatHistory: [],
  chatSending: false,
  assistantMode: 'chat',
  agentHistory: [],
  gitStatus: null,
  terminalHistory: [],
  pendingDiff: null,
  pendingDownloadModel: null,
  toast: null,

  initialize: async () => {
    const autostart =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';

    try {
      const [wsRes, storeRes, hwRes] = await Promise.all([
        api.listWorkspaces(),
        api.getStore(),
        api.getHardware(),
      ]);

      if (storeRes.settings.theme === 'light') {
        document.documentElement.classList.add('light-theme');
        document.documentElement.classList.remove('dark');
      }

      const activeWs = wsRes.defaultWorkspace ?? '';
      let tree: FileNode[] = [];
      let workspacePath = '';

      if (activeWs) {
        try {
          const treeRes = await api.getFileTree(activeWs);
          tree = treeRes.tree;
          workspacePath = treeRes.workspacePath;
        } catch {
          tree = [];
        }
      }

      // Auto-expand top-level src folder if present for nicer UX
      const initialExpanded: Record<string, boolean> = {};
      for (const node of tree) {
        if (node.type === 'folder' && (node.name === 'src' || node.name === 'app' || node.name === 'lib')) {
          initialExpanded[node.path] = true;
        }
      }

      set({
        ready: true,
        workspaces: wsRes.workspaces,
        workspacesRoot: wsRes.workspacesRoot,
        activeWorkspace: activeWs,
        activeWorkspacePath: workspacePath,
        fileTree: tree,
        expandedFolders: initialExpanded,
        settings: storeRes.settings,
        chatHistory: storeRes.chatHistory,
        agentHistory: storeRes.agentHistory,
        hardware: hwRes,
        onboardingOpen: autostart ? false : !storeRes.settings.onboardingCompleted,
      });

      // Open README or first code file automatically only if a workspace is already open
      if (activeWs && tree.length > 0) {
        const flatFiles: string[] = [];
        const walk = (nodes: FileNode[]) => {
          for (const n of nodes) {
            if (n.type === 'file') flatFiles.push(n.path);
            else if (n.children) walk(n.children);
          }
        };
        walk(tree);
        const preferred =
          flatFiles.find((p) => p === 'README.md') ??
          flatFiles.find((p) => /\.(ts|tsx|js|jsx|py|go|rs)$/.test(p)) ??
          flatFiles[0];
        if (preferred) {
          await get().openFile(preferred);
        }
      }

      void get().refreshRuntime();
      if (activeWs) void get().refreshGit();
      void get().discoverModels('');
    } catch (err) {
      set({ ready: true });
      get().notify(err instanceof Error ? err.message : 'Failed to initialize workspace.', 'error');
    }
  },

  setActivity: (id) => {
    if (id === 'models') {
      get().openSpecialTab('marketplace', 'Model Marketplace');
      set({ activity: id });
      return;
    }
    if (id === 'assistant') {
      set((s) => ({ assistantOpen: !s.assistantOpen || s.activity !== 'assistant', activity: id }));
      return;
    }
    set((s) => ({
      activity: id,
      sidebarOpen: s.activity === id ? !s.sidebarOpen : true,
    }));
  },

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  toggleAssistant: () => set((s) => ({ assistantOpen: !s.assistantOpen })),
  toggleBottomPanel: () => set((s) => ({ bottomPanelOpen: !s.bottomPanelOpen })),
  setBottomTab: (tab) => set({ bottomTab: tab, bottomPanelOpen: true }),
  toggleSplitEditor: () => set((s) => ({ splitEditorOpen: !s.splitEditorOpen })),
  toggleMarkdownPreview: () => set((s) => ({ markdownPreviewOpen: !s.markdownPreviewOpen })),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setQuickOpenOpen: (open) => set({ quickOpenOpen: open }),
  setOpenFolderModalOpen: (open) => set({ openFolderModalOpen: open }),
  setOnboardingOpen: (open) => set({ onboardingOpen: open }),
  setAssistantMode: (mode) => set({ assistantMode: mode }),
  setCursorPosition: (pos) => set({ cursorPosition: pos }),
  setSelectedCode: (code) => set({ selectedCode: code }),

  goToLine: async (line, filePath) => {
    const safeLine = Math.max(1, Math.floor(line));
    if (filePath) {
      await get().openFile(filePath);
    }
    const tabId = filePath ? `file:${filePath}` : get().activeTabId;
    if (!tabId) return;
    set({ goToLineTarget: { tabId, line: safeLine, ts: Date.now() } });
  },

  requestEditorAction: (action) => {
    set({ editorActionRequest: { action, ts: Date.now() } });
  },

  toggleFolder: (folderPath) =>
    set((s) => ({
      expandedFolders: { ...s.expandedFolders, [folderPath]: !s.expandedFolders[folderPath] },
    })),

  collapseAllFolders: () => set({ expandedFolders: {} }),

  notify: (message, tone = 'info') => {
    set({ toast: { message, tone } });
    setTimeout(() => {
      if (get().toast?.message === message) set({ toast: null });
    }, 3600);
  },

  logOutput: (line) =>
    set((s) => ({ outputLogs: [...s.outputLogs.slice(-150), `[${new Date().toLocaleTimeString()}] ${line}`] })),

  logAiActivity: (line) =>
    set((s) => ({ aiActivityLogs: [...s.aiActivityLogs.slice(-150), `[${new Date().toLocaleTimeString()}] ${line}`] })),

  refreshTree: async () => {
    const ws = get().activeWorkspace;
    if (!ws) return;
    const res = await api.getFileTree(ws);
    set({ fileTree: res.tree, activeWorkspacePath: res.workspacePath });
  },

  switchWorkspace: async (id) => {
    if (!id) {
      set({
        activeWorkspace: '',
        activeWorkspacePath: '',
        fileTree: [],
        tabs: [],
        activeTabId: null,
        secondaryTabId: null,
        gitStatus: null,
      });
      void api.selectWorkspace(null);
      return;
    }
    const treeRes = await api.getFileTree(id);
    const expanded: Record<string, boolean> = {};
    for (const node of treeRes.tree) {
      if (node.type === 'folder' && (node.name === 'src' || node.name === 'app' || node.name === 'lib')) {
        expanded[node.path] = true;
      }
    }
    set({
      activeWorkspace: id,
      activeWorkspacePath: treeRes.workspacePath,
      fileTree: treeRes.tree,
      expandedFolders: expanded,
      tabs: [],
      activeTabId: null,
      secondaryTabId: null,
      recentFiles: [],
      diagnostics: [],
    });
    void api.selectWorkspace(id);
    get().logOutput(`Opened workspace: ${treeRes.workspacePath}`);
    void get().refreshGit();
  },

  openLocalFolder: async (folderPath) => {
    const res = await api.openLocalWorkspace(folderPath);
    set({ workspaces: res.workspaces, openFolderModalOpen: false });
    await get().switchWorkspace(res.workspace.id);
    get().notify(`Opened folder "${res.workspace.name}".`, 'success');
  },

  pickAndOpenLocalFolder: async () => {
    if (typeof window !== 'undefined' && window.opencodeDesktop?.openWorkspaceDialog) {
      const picked = await window.opencodeDesktop.openWorkspaceDialog();
      if (picked) {
        try {
          await get().openLocalFolder(picked);
        } catch (err) {
          get().notify(err instanceof Error ? err.message : 'Could not open folder.', 'error');
        }
      }
      return;
    }
    set({ openFolderModalOpen: true });
  },

  removeWorkspace: async (id) => {
    const res = await api.removeWorkspace(id);
    set({ workspaces: res.workspaces });
    if (get().activeWorkspace === id) {
      await get().switchWorkspace(res.defaultWorkspace ?? '');
    }
    get().notify('Removed folder from workspace list (files on disk were not deleted).', 'info');
  },

  createSampleProject: async () => {
    const res = await api.createSampleWorkspace();
    set({ workspaces: res.workspaces });
    await get().switchWorkspace(res.id);
    get().notify(`Created sample project "${res.id}".`, 'success');
  },

  createWorkspace: async (name, template) => {
    const res = await api.createWorkspace(name, template);
    set({ workspaces: res.workspaces });
    await get().switchWorkspace(res.id);
    get().notify(`Created workspace "${res.id}".`, 'success');
  },

  openFile: async (filePath) => {
    const existing = get().tabs.find((t) => t.kind === 'file' && t.path === filePath);
    if (existing) {
      set((s) => ({
        activeTabId: existing.id,
        recentFiles: [filePath, ...s.recentFiles.filter((p) => p !== filePath)].slice(0, 20),
      }));
      return;
    }
    try {
      const ws = get().activeWorkspace;
      if (!ws) return;
      const res = await api.readFile(ws, filePath);
      const id = `file:${filePath}`;
      const language = getLanguageFromPath(filePath);
      const title = filePath.split('/').pop() ?? filePath;
      const tab: EditorTab = {
        id,
        kind: 'file',
        title,
        path: filePath,
        content: res.content,
        savedContent: res.content,
        language,
        dirty: false,
      };
      const fileDiagnostics = analyzeFileDiagnostics(filePath, res.content);
      set((s) => ({
        tabs: [...s.tabs, tab],
        activeTabId: id,
        recentFiles: [filePath, ...s.recentFiles.filter((p) => p !== filePath)].slice(0, 20),
        diagnostics: [...s.diagnostics.filter((d) => d.path !== filePath), ...fileDiagnostics],
      }));
    } catch (err) {
      get().notify(err instanceof Error ? err.message : 'Unable to open file.', 'error');
    }
  },

  openSpecialTab: (kind, title) => {
    const id = `special:${kind}`;
    const existing = get().tabs.find((t) => t.id === id);
    if (existing) {
      set({ activeTabId: id });
      return;
    }
    set((s) => ({
      tabs: [...s.tabs, { id, kind, title }],
      activeTabId: id,
    }));
  },

  openDiffTab: (title, original, modified, filePath) => {
    const id = `diff:${filePath ?? title}:${Date.now()}`;
    set((s) => ({
      tabs: [
        ...s.tabs,
        {
          id,
          kind: 'diff',
          title: `Diff: ${title}`,
          path: filePath,
          language: filePath ? getLanguageFromPath(filePath) : 'plaintext',
          diffOriginal: original,
          diffModified: modified,
        },
      ],
      activeTabId: id,
    }));
  },

  closeTab: (id) => {
    set((s) => {
      const idx = s.tabs.findIndex((t) => t.id === id);
      const nextTabs = s.tabs.filter((t) => t.id !== id);
      let nextActive = s.activeTabId;
      if (s.activeTabId === id) {
        nextActive = nextTabs[Math.max(0, idx - 1)]?.id ?? null;
      }
      return {
        tabs: nextTabs,
        activeTabId: nextActive,
        secondaryTabId: s.secondaryTabId === id ? nextTabs[0]?.id ?? null : s.secondaryTabId,
      };
    });
  },

  closeOtherTabs: (id) => {
    set((s) => ({
      tabs: s.tabs.filter((t) => t.id === id),
      activeTabId: id,
      secondaryTabId: null,
    }));
  },

  closeAllTabs: () => set({ tabs: [], activeTabId: null, secondaryTabId: null }),

  setActiveTab: (id) => set({ activeTabId: id }),

  updateTabContent: (id, content) => {
    set((s) => {
      const target = s.tabs.find((t) => t.id === id);
      if (!target) return s;
      const nextTabs = s.tabs.map((t) =>
        t.id === id ? { ...t, content, dirty: content !== t.savedContent } : t
      );
      const fileDiagnostics = target.path ? analyzeFileDiagnostics(target.path, content) : [];
      return {
        tabs: nextTabs,
        diagnostics: target.path
          ? [...s.diagnostics.filter((d) => d.path !== target.path), ...fileDiagnostics]
          : s.diagnostics,
      };
    });
  },

  saveActiveFile: async () => {
    const s = get();
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    if (!tab || tab.kind !== 'file' || !tab.path || tab.content === undefined) return;
    try {
      await api.writeFile(s.activeWorkspace, tab.path, tab.content);
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === tab.id ? { ...t, savedContent: tab.content, dirty: false } : t
        ),
      }));
      get().logOutput(`Saved ${tab.path}`);
      get().notify(`Saved ${tab.path}`, 'success');
      void get().refreshGit();
    } catch (err) {
      get().notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  },

  createEntry: async (relPath, type) => {
    await api.createEntry(get().activeWorkspace, relPath, type);
    await get().refreshTree();
    if (type === 'file') await get().openFile(relPath);
    get().logOutput(`Created ${type}: ${relPath}`);
    void get().refreshGit();
  },

  renameEntry: async (oldPath, newPath) => {
    await api.renameEntry(get().activeWorkspace, oldPath, newPath);
    await get().refreshTree();
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.path === oldPath
          ? {
              ...t,
              id: `file:${newPath}`,
              path: newPath,
              title: newPath.split('/').pop() ?? newPath,
              language: getLanguageFromPath(newPath),
            }
          : t
      ),
      activeTabId: s.activeTabId === `file:${oldPath}` ? `file:${newPath}` : s.activeTabId,
    }));
    get().logOutput(`Renamed ${oldPath} → ${newPath}`);
    void get().refreshGit();
  },

  deleteEntry: async (relPath) => {
    await api.deleteEntry(get().activeWorkspace, relPath);
    await get().refreshTree();
    const tab = get().tabs.find((t) => t.path === relPath);
    if (tab) get().closeTab(tab.id);
    get().logOutput(`Deleted ${relPath}`);
    void get().refreshGit();
  },

  refreshHardware: async () => {
    const hw = await api.getHardware();
    set({ hardware: hw });
  },

  refreshRuntime: async () => {
    const { runtimeProvider, runtimeEndpoint, defaultChatModel } = get().settings;
    const status = await api.checkRuntime(runtimeProvider, runtimeEndpoint);
    set({ runtimeStatus: status });
    // If the user's configured default isn't installed locally but another model IS installed, suggest cleanly
    if (
      status.online &&
      status.models.length > 0 &&
      !status.models.some((m) => m.name === defaultChatModel)
    ) {
      get().logAiActivity(
        `Connected to ${status.provider} (${status.models.length} local model(s)). Pick an installed model in the Chat selector.`
      );
    } else {
      get().logAiActivity(
        status.online
          ? `Connected to ${status.provider} (${status.version ?? 'ready'}) with ${status.models.length} local model(s).`
          : `${status.provider} offline at ${status.endpoint}.`
      );
    }
  },

  discoverModels: async (query, opts) => {
    const append = Boolean(opts?.append);
    if (append) {
      set({ catalogLoadingMore: true });
    } else {
      set({ catalogLoading: true, catalogQuery: query });
    }
    try {
      const offset = append ? get().catalogNextOffset : 0;
      const res = await api.discoverModels(query, { limit: 24, offset });
      if (append) {
        const existingKeys = new Set(get().catalogModels.map((m) => m.hfRepo || m.id));
        const additions = res.models.filter((m) => !existingKeys.has(m.hfRepo || m.id));
        const nextModels = [...get().catalogModels, ...additions];
        set({
          catalogModels: nextModels,
          catalogSourceNote:
            additions.length > 0
              ? `Showing ${nextModels.length} models (${additions.length} newly loaded from Hugging Face Hub).`
              : res.sourceNote,
          catalogRegistryStatus: res.registryStatus,
          catalogHasMore: Boolean(res.hasMore),
          catalogNextOffset: res.nextOffset ?? offset,
          catalogLoadingMore: false,
        });
      } else {
        set({
          catalogModels: res.models,
          catalogSourceNote: res.sourceNote,
          catalogRegistryStatus: res.registryStatus,
          catalogHasMore: Boolean(res.hasMore),
          catalogNextOffset: res.nextOffset ?? res.models.length,
          catalogLoading: false,
        });
      }
    } catch {
      set(append ? { catalogLoadingMore: false } : { catalogLoading: false });
    }
  },

  loadMoreModels: async () => {
    const { catalogLoadingMore, catalogLoading, catalogHasMore, catalogQuery } = get();
    if (catalogLoadingMore || catalogLoading || !catalogHasMore) return;
    await get().discoverModels(catalogQuery, { append: true });
  },

  updateSettings: async (patch) => {
    try {
      const res = await api.updateSettings(patch);
      set({ settings: res.settings });
      if (patch.theme) {
        if (patch.theme === 'light') {
          document.documentElement.classList.add('light-theme');
          document.documentElement.classList.remove('dark');
        } else {
          document.documentElement.classList.remove('light-theme');
          document.documentElement.classList.add('dark');
        }
      }
      if (patch.runtimeEndpoint || patch.runtimeProvider) {
        void get().refreshRuntime();
      }
    } catch (err) {
      get().notify(err instanceof Error ? err.message : 'Could not update setting.', 'error');
    }
  },

  requestDownloadModel: (model) => set({ pendingDownloadModel: model }),

  confirmDownloadModel: async (model, quantization) => {
    const quant = model.quantizations.find((q) => q.label === quantization) ?? model.quantizations[0];
    const tag = model.ollamaTag ?? model.hfRepo;
    const jobId = `dl-${Date.now()}`;
    set((s) => ({
      pendingDownloadModel: null,
      bottomTab: 'downloads',
      bottomPanelOpen: true,
      downloadJobs: [
        {
          id: jobId,
          modelName: `${model.name} (${quant.label})`,
          tag,
          totalGb: quant.sizeGb,
          downloadedGb: 0,
          speedMbPs: 0,
          status: 'downloading',
          startedAt: new Date().toISOString(),
        },
        ...s.downloadJobs,
      ],
    }));

    const runtime = get().runtimeStatus;
    if (!runtime?.online || get().settings.runtimeProvider !== 'ollama' || !model.ollamaTag) {
      const errMsg = !model.ollamaTag
        ? `Use llama.cpp or Ollama CLI to import GGUF from Hugging Face: ${model.hfRepo}`
        : `Local Ollama runtime is offline at ${get().settings.runtimeEndpoint}. Start Ollama and run: ollama pull ${model.ollamaTag}`;
      set((s) => ({
        downloadJobs: s.downloadJobs.map((j) =>
          j.id === jobId ? { ...j, status: 'error', error: errMsg } : j
        ),
      }));
      get().notify(errMsg, 'error');
      return;
    }

    try {
      await api.pullOllamaModel(model.ollamaTag, get().settings.runtimeEndpoint, true);
      set((s) => ({
        downloadJobs: s.downloadJobs.map((j) =>
          j.id === jobId ? { ...j, status: 'completed', downloadedGb: j.totalGb } : j
        ),
      }));
      void get().refreshRuntime();
      get().notify(`Downloaded ${model.ollamaTag} via local Ollama.`, 'success');
    } catch (err) {
      set((s) => ({
        downloadJobs: s.downloadJobs.map((j) =>
          j.id === jobId
            ? { ...j, status: 'error', error: err instanceof Error ? err.message : 'Download failed.' }
            : j
        ),
      }));
    }
  },

  cancelDownloadJob: (id) => {
    set((s) => ({
      downloadJobs: s.downloadJobs.map((j) => (j.id === id ? { ...j, status: 'cancelled' } : j)),
    }));
  },

  refreshGit: async () => {
    const ws = get().activeWorkspace;
    if (!ws) {
      set({ gitStatus: null });
      return;
    }
    try {
      const status = await api.getGitStatus(ws);
      set({ gitStatus: status });
    } catch {
      set({ gitStatus: null });
    }
  },

  runTerminalCommand: async (command) => {
    const ws = get().activeWorkspace;
    if (!ws) {
      get().notify('Open a local folder first before running terminal commands.', 'error');
      return;
    }
    try {
      const result = await api.runTerminal(ws, command);
      const entry: TerminalEntry = {
        id: `cmd-${Date.now()}`,
        command,
        ...result,
        timestamp: new Date().toLocaleTimeString(),
      };
      set((s) => ({
        terminalHistory: [...s.terminalHistory.slice(-40), entry],
        bottomTab: 'terminal',
        bottomPanelOpen: true,
      }));
      if (command.startsWith('git ') || command.startsWith('touch ') || command.startsWith('mkdir ')) {
        void get().refreshTree();
        void get().refreshGit();
      }
    } catch (err) {
      const entry: TerminalEntry = {
        id: `cmd-${Date.now()}`,
        command,
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Command rejected.',
        exitCode: 1,
        durationMs: 0,
        timestamp: new Date().toLocaleTimeString(),
      };
      set((s) => ({ terminalHistory: [...s.terminalHistory.slice(-40), entry] }));
    }
  },

  clearTerminal: () => set({ terminalHistory: [] }),

  sendChatMessage: async (prompt, contextFiles, contextSnippet) => {
    const mode = get().assistantMode;
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: prompt,
      mode,
      timestamp: new Date().toISOString(),
      contextFiles,
    };
    set((s) => ({ chatHistory: [...s.chatHistory, userMsg], chatSending: true }));
    void api.saveChatMessage(userMsg);

    const { defaultChatModel, temperature, contextWindow, runtimeEndpoint, runtimeProvider } = get().settings;
    const runtime = get().runtimeStatus;

    if (!runtime?.online) {
      const offlineMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        mode,
        model: defaultChatModel,
        timestamp: new Date().toISOString(),
        content: [
          `Local ${runtimeProvider} runtime is currently offline at \`${runtimeEndpoint}\`, so no model response was generated.`,
          '',
          `To run real local inference for free with zero subscriptions:`,
          `1. Install Ollama from https://ollama.com`,
          `2. Pull a coding model suited to your hardware: \`ollama pull ${defaultChatModel}\``,
          `3. Start the server: \`ollama serve\` and click Refresh next to the model selector.`,
          '',
          `Context prepared (${contextFiles.length} file${contextFiles.length === 1 ? '' : 's'}): ${contextFiles.join(', ') || 'none'}.`,
        ].join('\n'),
      };
      set((s) => ({ chatHistory: [...s.chatHistory, offlineMsg], chatSending: false }));
      void api.saveChatMessage(offlineMsg);
      get().logAiActivity(`Blocked inference: ${runtimeProvider} offline at ${runtimeEndpoint}`);
      return;
    }

    // Honor the user's explicitly selected local model; fall back only if not installed
    const installedMatch = runtime.models.find((m) => m.name === defaultChatModel);
    const activeModel = installedMatch?.name ?? runtime.models[0]?.name ?? defaultChatModel;

    try {
      const systemPrompt =
        mode === 'agent'
          ? 'You are OpenCode Studio Agent running locally. Produce a clear step-by-step plan, list files to change, propose exact code edits, and specify any terminal commands for explicit user approval.'
          : 'You are OpenCode Studio coding assistant running locally. Give concise, accurate engineering answers grounded in the supplied workspace context.';
      const res = await api.chatWithLocalModel({
        model: activeModel,
        temperature,
        contextWindow,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: contextSnippet ? `Context:\n${contextSnippet}\n\nRequest:\n${prompt}` : prompt,
          },
        ],
      });
      const reply: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: res.content,
        model: res.model || activeModel,
        mode,
        timestamp: new Date().toISOString(),
      };
      set((s) => ({ chatHistory: [...s.chatHistory, reply], chatSending: false }));
      void api.saveChatMessage(reply);
      get().logAiActivity(`Completed ${mode} response via ${reply.model} in ${res.evalMs ?? 0}ms.`);
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: err instanceof Error ? err.message : 'Local inference failed.',
        mode,
        model: activeModel,
        timestamp: new Date().toISOString(),
      };
      set((s) => ({ chatHistory: [...s.chatHistory, errMsg], chatSending: false }));
    }
  },

  clearChatHistory: async () => {
    await api.clearChat();
    set({ chatHistory: [] });
  },

  recordAgentAction: async (entry) => {
    const full: AgentLogEntry = {
      ...entry,
      id: `act-${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
    set((s) => ({ agentHistory: [full, ...s.agentHistory].slice(0, 200) }));
    void api.saveAgentLog(full);
  },

  setPendingDiff: (diff) => set({ pendingDiff: diff }),

  applyPendingDiff: async () => {
    const diff = get().pendingDiff;
    if (!diff) return;
    await api.writeFile(get().activeWorkspace, diff.path, diff.modified);
    await get().openFile(diff.path);
    const tab = get().tabs.find((t) => t.path === diff.path);
    if (tab) {
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tab.id ? { ...t, content: diff.modified, savedContent: diff.modified, dirty: false } : t
        ),
        pendingDiff: null,
      }));
    } else {
      set({ pendingDiff: null });
    }
    await get().recordAgentAction({
      tool: 'edit_file',
      summary: `Approved diff on ${diff.path}`,
      status: 'approved',
    });
    void get().refreshGit();
    get().notify(`Applied approved changes to ${diff.path}`, 'success');
  },
}));
