import { create } from 'zustand';
import { api } from '../services/api';
import { analyzeFileDiagnostics } from '../lib/diagnostics';
import { getLanguageFromPath } from '../lib/language';
import { parseAiFileActions, sanitizeAiRelativePath } from '../lib/aiFileActions';
import { mergeFileDiagnostics, replaceLspItems } from '../lib/diagnosticsMerge';
import { isLspActiveFor, lspDidSave } from '../lib/lsp/manager';
import { createPullTracker } from '../lib/pullProgress';
import { playCompletionChime, sendDesktopNotification } from '../lib/notifications';
import type {
  ActivityId,
  AgentLogEntry,
  AiActivityEntry,
  AiRunState,
  BottomTabId,
  CatalogModel,
  ChatFileActionSummary,
  ChatMessage,
  ConversationSummary,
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
  aiAutoApply: false,
  aiNotifyDesktop: true,
  aiNotifySound: true,
  userProfile: null,
};

const IDLE_AI_RUN: AiRunState = {
  running: false,
  runId: null,
  model: null,
  startedAt: null,
  tokenCount: 0,
  streamBuffer: '',
  stage: 'Idle',
};

let activeAiAbort: AbortController | null = null;

function makeActivityEntry(
  message: string,
  kind: AiActivityEntry['kind'] = 'info',
  extra?: Partial<Omit<AiActivityEntry, 'id' | 'kind' | 'message' | 'timestamp'>>
): AiActivityEntry {
  return {
    id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind,
    message,
    timestamp: new Date().toLocaleTimeString(),
    ...extra,
  };
}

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
  aiActivityLogs: AiActivityEntry[];
  aiRunState: AiRunState;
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
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  chatSending: boolean;
  assistantMode: 'chat' | 'agent';
  agentHistory: AgentLogEntry[];
  gitStatus: GitStatusResult | null;
  terminalHistory: TerminalEntry[];
  diffQueue: PendingDiffApproval[];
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
  notifyAiFinished: (title: string, body: string, tone?: 'success' | 'error') => void;
  logOutput: (line: string) => void;
  logAiActivity: (
    message: string,
    kind?: AiActivityEntry['kind'],
    extra?: Partial<Omit<AiActivityEntry, 'id' | 'kind' | 'message' | 'timestamp'>>
  ) => void;
  clearAiActivity: () => void;

  refreshTree: () => Promise<void>;
  switchWorkspace: (id: string) => Promise<void>;
  openLocalFolder: (folderPath: string) => Promise<void>;
  pickAndOpenLocalFolder: () => Promise<void>;
  removeWorkspace: (id: string) => Promise<void>;
  createSampleProject: () => Promise<void>;
  createWorkspace: (name: string, template: 'typescript' | 'python' | 'empty') => Promise<void>;
  openFile: (filePath: string) => Promise<void>;
  openSpecialTab: (kind: 'marketplace' | 'runtime' | 'rest' | 'database' | 'system' | 'languages', title: string) => void;
  openDiffTab: (title: string, original: string, modified: string, filePath?: string) => void;
  closeTab: (id: string) => void;
  closeOtherTabs: (id: string) => void;
  closeAllTabs: () => void;
  setActiveTab: (id: string) => void;
  updateTabContent: (id: string, content: string) => void;
  saveActiveFile: () => Promise<void>;
  setLspProblems: (path: string, items: DiagnosticItem[]) => void;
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
  stopAiGeneration: () => void;
  clearChatHistory: () => Promise<void>;
  newConversation: () => Promise<void>;
  switchConversation: (id: string) => Promise<void>;
  renameConversation: (id: string, title: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  recordAgentAction: (entry: Omit<AgentLogEntry, 'id' | 'timestamp'>) => Promise<void>;
  setPendingDiff: (diff: PendingDiffApproval | null) => void;
  applyPendingDiff: () => Promise<void>;
  rejectPendingDiff: () => Promise<void>;
  approveAllDiffs: () => Promise<void>;
  cyclePendingDiff: (direction: -1 | 1) => void;
  applySnippetToFile: (rawPath: string, content: string) => Promise<void>;
}

/** Aborts in-flight model pulls so Cancel really stops the download. */
const pullControllers = new Map<string, AbortController>();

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
  aiActivityLogs: [makeActivityEntry('Ready. Waiting for local AI runtime connection.', 'info')],
  aiRunState: { ...IDLE_AI_RUN },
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
  conversations: [],
  activeConversationId: null,
  chatSending: false,
  assistantMode: 'chat',
  agentHistory: [],
  gitStatus: null,
  terminalHistory: [],
  diffQueue: [],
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
        settings: {
          ...DEFAULT_SETTINGS,
          ...storeRes.settings,
        },
        chatHistory: [],
        conversations: storeRes.conversations,
        agentHistory: storeRes.agentHistory,
        hardware: hwRes,
        onboardingOpen: autostart ? false : !storeRes.settings.onboardingCompleted,
      });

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

      {
        const convs = storeRes.conversations;
        const startId =
          (storeRes.lastConversationId && convs.some((c) => c.id === storeRes.lastConversationId)
            ? storeRes.lastConversationId
            : convs[0]?.id) ?? null;
        if (startId) await get().switchConversation(startId);
      }
      void get().refreshRuntime();
      if (activeWs) void get().refreshGit();
      void get().discoverModels('');
      // Landing view: what this machine can run and which models fit it
      get().openSpecialTab('system', 'System & Models');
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
    }, 4500);
  },

  notifyAiFinished: (title, body, tone = 'success') => {
    get().notify(`${title}: ${body}`, tone);
    const { aiNotifyDesktop, aiNotifySound } = get().settings;
    if (aiNotifySound !== false) {
      playCompletionChime(tone);
    }
    if (aiNotifyDesktop !== false) {
      sendDesktopNotification(title, body);
    }
  },

  logOutput: (line) =>
    set((s) => ({
      outputLogs: [...s.outputLogs.slice(-150), `[${new Date().toLocaleTimeString()}] ${line}`],
    })),

  logAiActivity: (message, kind = 'info', extra) =>
    set((s) => ({
      aiActivityLogs: [
        ...s.aiActivityLogs.slice(-300),
        makeActivityEntry(message, kind, extra),
      ],
    })),

  clearAiActivity: () => set({ aiActivityLogs: [] }),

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
        diagnostics: mergeFileDiagnostics(s.diagnostics, filePath, fileDiagnostics, isLspActiveFor(filePath)),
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
          ? mergeFileDiagnostics(s.diagnostics, target.path, fileDiagnostics, isLspActiveFor(target.path))
          : s.diagnostics,
      };
    });
  },

  setLspProblems: (path, items) => set((s) => ({ diagnostics: replaceLspItems(s.diagnostics, path, items) })),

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
      lspDidSave(tab.path);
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
    if (
      status.online &&
      status.models.length > 0 &&
      !status.models.some((m) => m.name === defaultChatModel)
    ) {
      get().logAiActivity(
        `Connected to ${status.provider} (${status.models.length} local model(s)). Pick an installed model in the Chat selector.`,
        'info'
      );
    } else {
      get().logAiActivity(
        status.online
          ? `Connected to ${status.provider} (${status.version ?? 'ready'}) with ${status.models.length} local model(s).`
          : `${status.provider} offline at ${status.endpoint}.`,
        status.online ? 'info' : 'error'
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
      set({ settings: { ...DEFAULT_SETTINGS, ...res.settings } });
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

    const controller = new AbortController();
    pullControllers.set(jobId, controller);
    const tracker = createPullTracker();
    const patchJob = (patch: Partial<DownloadJob>) =>
      set((s) => ({ downloadJobs: s.downloadJobs.map((j) => (j.id === jobId ? { ...j, ...patch } : j)) }));
    let lastBytes = 0;
    let lastAt = Date.now();
    let failure: string | null = null;
    let finished = false;
    try {
      await api.pullOllamaModelStream(
        model.ollamaTag,
        get().settings.runtimeEndpoint,
        (evt) => {
          if (evt.kind === 'progress') {
            tracker.update({ status: evt.status ?? '', completed: evt.completed ?? null, total: evt.total ?? null });
            const snap = tracker.snapshot();
            const now = Date.now();
            const bytes = snap.completedGb * 1024 ** 3;
            const dt = now - lastAt;
            let speed = get().downloadJobs.find((j) => j.id === jobId)?.speedMbPs ?? 0;
            if (dt >= 800) {
              speed = Math.max(0, (bytes - lastBytes) / 1024 ** 2 / (dt / 1000));
              lastBytes = bytes;
              lastAt = now;
            }
            patchJob({
              downloadedGb: snap.completedGb,
              totalGb: snap.totalGb > 0 ? snap.totalGb : quant.sizeGb,
              speedMbPs: Number(speed.toFixed(1)),
            });
          } else if (evt.kind === 'done') {
            finished = true;
          } else if (evt.kind === 'error') {
            failure = evt.error ?? 'Download failed.';
          }
        },
        controller.signal
      );
    } catch (err) {
      if (!controller.signal.aborted) failure = err instanceof Error ? err.message : 'Download failed.';
    } finally {
      pullControllers.delete(jobId);
    }
    const current = get().downloadJobs.find((j) => j.id === jobId);
    if (current?.status === 'cancelled') return;
    if (finished && !failure) {
      patchJob({ status: 'completed', downloadedGb: current?.totalGb ?? quant.sizeGb, speedMbPs: 0 });
      void get().refreshRuntime();
      get().notify(`Downloaded ${model.ollamaTag} via local Ollama.`, 'success');
    } else {
      patchJob({ status: 'error', error: failure ?? 'The download ended before Ollama reported success.', speedMbPs: 0 });
    }
  },

  cancelDownloadJob: (id) => {
    pullControllers.get(id)?.abort();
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
        bottomTab: 'debug-console',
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

  stopAiGeneration: () => {
    if (activeAiAbort) {
      activeAiAbort.abort();
      activeAiAbort = null;
    }
  },

  sendChatMessage: async (prompt, contextFiles, contextSnippet) => {
    if (!get().activeConversationId) await get().newConversation();
    // Every save in this run goes to the conversation it started in, even if the user navigates away.
    const conversationId = get().activeConversationId as string;
    const mode = get().assistantMode;
    const runId = `run-${Date.now()}`;
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: prompt,
      mode,
      timestamp: new Date().toISOString(),
      contextFiles,
    };

    const {
      defaultChatModel,
      temperature,
      contextWindow,
      runtimeEndpoint,
      runtimeProvider,
      aiAutoApply,
    } = get().settings;
    const runtime = get().runtimeStatus;

    set((s) => ({
      chatHistory: [...s.chatHistory, userMsg],
      chatSending: true,
      bottomTab: 'ai-activity',
      bottomPanelOpen: true,
    }));
    void api.saveChatMessage(conversationId, userMsg).then((r) => get().activeConversationId === conversationId && set({ conversations: r.conversations }));

    get().logAiActivity(
      `Started ${mode} request (${prompt.slice(0, 80)}${prompt.length > 80 ? '...' : ''})`,
      'step',
      { runId }
    );
    get().logAiActivity(
      `Context prepared: ${contextFiles.length} file(s)${contextFiles.length ? ` (${contextFiles.join(', ')})` : ''}.`,
      'step',
      { runId }
    );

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
      void api.saveChatMessage(conversationId, offlineMsg);
      get().logAiActivity(
        `Blocked inference: ${runtimeProvider} offline at ${runtimeEndpoint}`,
        'error',
        { runId }
      );
      get().notifyAiFinished('Local AI Offline', `${runtimeProvider} is not reachable at ${runtimeEndpoint}.`, 'error');
      return;
    }

    const installedMatch = runtime.models.find((m) => m.name === defaultChatModel);
    const activeModel = installedMatch?.name ?? runtime.models[0]?.name ?? defaultChatModel;
    const assistantMsgId = `msg-a-${Date.now()}`;
    const startedAt = Date.now();
    let streamedContent = '';
    let streamedChunks = 0;

    // Insert placeholder streaming assistant message
    set((s) => ({
      chatHistory: [
        ...s.chatHistory,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          model: activeModel,
          mode,
          timestamp: new Date().toISOString(),
          streaming: true,
        },
      ],
      aiRunState: {
        running: true,
        runId,
        model: activeModel,
        startedAt,
        tokenCount: 0,
        streamBuffer: '',
        stage: `Connecting to ${runtimeProvider}...`,
      },
    }));

    const ws = get().activeWorkspace;
    const systemPrompt = ws
      ? [
          mode === 'agent'
            ? 'You are OpenCode Studio Agent running locally inside a code editor.'
            : 'You are OpenCode Studio coding assistant running locally inside a code editor.',
          'When the user asks you to create or modify files, output each file using this exact format with the FULL file contents (no placeholders or ellipses):',
          '<file path="relative/path/to/file.ext" action="create">',
          '...complete file content...',
          '</file>',
          'Use action="create" for new files and action="update" for existing files. Use only workspace-relative paths.',
          'Include a brief explanation outside the <file> tags. If the user only asks a question, reply normally without <file> tags.',
        ].join('\n')
      : 'You are OpenCode Studio coding assistant running locally. Give concise, accurate engineering answers.';

    const controller = new AbortController();
    activeAiAbort = controller;

    let finalModel = activeModel;
    let finalEvalMs = 0;
    let finalTokens = 0;
    let wasAborted = false;
    let streamError: string | null = null;

    try {
      await api.streamChatWithLocalModel(
        {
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
        },
        {
          signal: controller.signal,
          onStart: (info) => {
            get().logAiActivity(
              `Connected to ${info.provider ?? runtimeProvider} (${info.model ?? activeModel}). Waiting for first token...`,
              'step',
              { runId }
            );
            set((s) => ({
              aiRunState: { ...s.aiRunState, stage: 'Generating...' },
            }));
          },
          onDelta: (text) => {
            streamedContent += text;
            streamedChunks += 1;
            const elapsedMs = Date.now() - startedAt;
            set((s) => ({
              chatHistory: s.chatHistory.map((m) =>
                m.id === assistantMsgId ? { ...m, content: streamedContent } : m
              ),
              aiRunState: {
                ...s.aiRunState,
                tokenCount: streamedChunks,
                streamBuffer: streamedContent,
                stage: `Streaming (${streamedChunks} tokens · ${(elapsedMs / 1000).toFixed(1)}s)`,
              },
            }));
            if (streamedChunks === 1 || streamedChunks % 40 === 0) {
              get().logAiActivity(
                streamedChunks === 1
                  ? 'Receiving live token stream from local model.'
                  : `Streaming progress: ${streamedChunks} tokens (${streamedContent.length} chars) in ${(elapsedMs / 1000).toFixed(1)}s`,
                'stream',
                { runId, elapsedMs, tokens: streamedChunks }
              );
            }
          },
          onDone: (info) => {
            finalModel = info.model ?? activeModel;
            finalEvalMs = info.evalMs ?? Date.now() - startedAt;
            finalTokens = info.tokenCount ?? streamedChunks;
          },
          onAborted: () => {
            wasAborted = true;
          },
          onError: (err) => {
            streamError = err;
          },
        }
      );
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        wasAborted = true;
      } else {
        streamError = err instanceof Error ? err.message : 'Local inference failed.';
      }
    } finally {
      if (activeAiAbort === controller) {
        activeAiAbort = null;
      }
    }

    const totalMs = finalEvalMs || Date.now() - startedAt;

    if (wasAborted) {
      set((s) => ({
        chatSending: false,
        aiRunState: { ...IDLE_AI_RUN },
        chatHistory: s.chatHistory.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: streamedContent || 'Generation stopped by user.',
                streaming: false,
                durationMs: totalMs,
              }
            : m
        ),
      }));
      get().logAiActivity(`Generation aborted by user after ${(totalMs / 1000).toFixed(1)}s.`, 'error', {
        runId,
        elapsedMs: totalMs,
      });
      get().notify('Local AI generation stopped.', 'info');
      return;
    }

    if (streamError) {
      set((s) => ({
        chatSending: false,
        aiRunState: { ...IDLE_AI_RUN },
        chatHistory: s.chatHistory.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: streamedContent
                  ? `${streamedContent}\n\n[Error: ${streamError}]`
                  : streamError!,
                streaming: false,
                durationMs: totalMs,
              }
            : m
        ),
      }));
      get().logAiActivity(`Inference failed: ${streamError}`, 'error', { runId, elapsedMs: totalMs });
      get().notifyAiFinished('Local AI Error', streamError, 'error');
      return;
    }

    // Parse proposed file creates/edits from model output
    const fileActionSummaries: ChatFileActionSummary[] = [];
    const newDiffItems: PendingDiffApproval[] = [];

    if (ws) {
      const parsedActions = parseAiFileActions(streamedContent);
      if (parsedActions.length > 0) {
        get().logAiActivity(
          `Detected ${parsedActions.length} file action(s) in model response.`,
          'step',
          { runId }
        );

        for (const act of parsedActions) {
          let exists = false;
          let original = '';
          try {
            const existing = await api.readFile(ws, act.path);
            exists = true;
            original = existing.content;
          } catch {
            exists = false;
            original = '';
          }

          const effectiveAction: 'create' | 'update' = exists ? 'update' : 'create';

          if (aiAutoApply) {
            try {
              await api.writeFile(ws, act.path, act.content);
              // Update open tab or open newly written file
              const tabId = `file:${act.path}`;
              const openTab = get().tabs.find((t) => t.id === tabId);
              if (openTab) {
                set((s) => ({
                  tabs: s.tabs.map((t) =>
                    t.id === tabId
                      ? { ...t, content: act.content, savedContent: act.content, dirty: false }
                      : t
                  ),
                }));
              }
              fileActionSummaries.push({ path: act.path, action: effectiveAction, status: 'applied' });
              get().logAiActivity(
                `${effectiveAction === 'create' ? 'Created' : 'Updated'} ${act.path} (auto-applied)`,
                'file',
                { runId, path: act.path }
              );
              await get().recordAgentAction({
                tool: effectiveAction === 'create' ? 'write_file' : 'edit_file',
                summary: `Auto-applied ${effectiveAction} on ${act.path}`,
                status: 'executed',
              });
            } catch (err) {
              const msg = err instanceof Error ? err.message : 'Write failed.';
              fileActionSummaries.push({
                path: act.path,
                action: effectiveAction,
                status: 'failed',
                error: msg,
              });
              get().logAiActivity(`Failed to write ${act.path}: ${msg}`, 'error', {
                runId,
                path: act.path,
              });
            }
          } else {
            newDiffItems.push({
              id: `diff-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              path: act.path,
              action: effectiveAction,
              title:
                effectiveAction === 'create'
                  ? `Review New File: ${act.path}`
                  : `Review Changes: ${act.path}`,
              original,
              modified: act.content,
              source: mode === 'agent' ? 'agent' : 'assistant',
              messageId: assistantMsgId,
            });
            fileActionSummaries.push({ path: act.path, action: effectiveAction, status: 'queued' });
            get().logAiActivity(
              `Queued ${effectiveAction} for diff review: ${act.path}`,
              'file',
              { runId, path: act.path }
            );
          }
        }

        if (aiAutoApply && fileActionSummaries.some((a) => a.status === 'applied')) {
          await get().refreshTree();
          void get().refreshGit();
          const firstApplied = fileActionSummaries.find((a) => a.status === 'applied');
          if (firstApplied) {
            await get().openFile(firstApplied.path);
          }
        }
      }
    }

    const finalMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: streamedContent,
      model: finalModel,
      mode,
      timestamp: new Date().toISOString(),
      fileActions: fileActionSummaries.length > 0 ? fileActionSummaries : undefined,
      durationMs: totalMs,
      streaming: false,
    };

    set((s) => {
      const nextQueue = [...s.diffQueue, ...newDiffItems];
      return {
        chatSending: false,
        aiRunState: { ...IDLE_AI_RUN },
        chatHistory: s.chatHistory.map((m) => (m.id === assistantMsgId ? finalMsg : m)),
        diffQueue: nextQueue,
        pendingDiff: nextQueue[0] ?? null,
      };
    });
    void api.saveChatMessage(conversationId, finalMsg).then((r) => set({ conversations: r.conversations }));

    const appliedCount = fileActionSummaries.filter((a) => a.status === 'applied').length;
    const queuedCount = fileActionSummaries.filter((a) => a.status === 'queued').length;
    const durationSec = (totalMs / 1000).toFixed(1);
    const summaryParts = [`${finalModel} finished in ${durationSec}s`];
    if (finalTokens > 0) summaryParts.push(`${finalTokens} tok`);
    if (appliedCount > 0) summaryParts.push(`${appliedCount} file(s) applied`);
    if (queuedCount > 0) summaryParts.push(`${queuedCount} awaiting diff approval`);

    const summary = summaryParts.join(' · ');
    get().logAiActivity(summary, 'done', { runId, elapsedMs: totalMs, tokens: finalTokens });
    get().notifyAiFinished('Local AI Finished', summary, 'success');
  },

  clearChatHistory: async () => {
    const id = get().activeConversationId;
    if (!id) {
      set({ chatHistory: [] });
      return;
    }
    const res = await api.clearChat(id);
    set({ chatHistory: [], conversations: res.conversations });
  },

  newConversation: async () => {
    const { id } = await api.createConversation();
    const list = await api.listConversations();
    set({ activeConversationId: id, chatHistory: [], conversations: list.conversations });
  },

  switchConversation: async (id) => {
    if (get().chatSending) return;
    const res = await api.getConversation(id);
    set({ activeConversationId: id, chatHistory: res.conversation.messages });
  },

  renameConversation: async (id, title) => {
    const res = await api.renameConversation(id, title);
    set({ conversations: res.conversations });
  },

  deleteConversation: async (id) => {
    if (get().chatSending && get().activeConversationId === id) return;
    const res = await api.deleteConversation(id);
    set({ conversations: res.conversations });
    if (get().activeConversationId === id) {
      const next = res.conversations[0]?.id ?? null;
      if (next) await get().switchConversation(next);
      else set({ activeConversationId: null, chatHistory: [] });
    }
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

  setPendingDiff: (diff) =>
    set((s) => {
      if (!diff) {
        const nextQueue = s.diffQueue.slice(1);
        return { diffQueue: nextQueue, pendingDiff: nextQueue[0] ?? null };
      }
      const existing = s.diffQueue.find(
        (d) => (diff.id && d.id === diff.id) || d.path === diff.path
      );
      if (existing) {
        return { pendingDiff: existing };
      }
      const nextQueue = [{ ...diff, id: diff.id ?? `diff-${Date.now()}` }, ...s.diffQueue];
      return { diffQueue: nextQueue, pendingDiff: nextQueue[0] };
    }),

  cyclePendingDiff: (direction) =>
    set((s) => {
      if (s.diffQueue.length <= 1) return s;
      const currentIdx = s.pendingDiff
        ? s.diffQueue.findIndex((d) => d.id === s.pendingDiff?.id || d.path === s.pendingDiff?.path)
        : 0;
      const nextIdx = (currentIdx + direction + s.diffQueue.length) % s.diffQueue.length;
      return { pendingDiff: s.diffQueue[nextIdx] };
    }),

  applyPendingDiff: async () => {
    const diff = get().pendingDiff;
    if (!diff) return;
    const ws = get().activeWorkspace;
    if (!ws) {
      get().notify('Open a local folder first before applying file changes.', 'error');
      return;
    }
    try {
      await api.writeFile(ws, diff.path, diff.modified);
      await get().refreshTree();
      await get().openFile(diff.path);
      const tab = get().tabs.find((t) => t.path === diff.path);
      set((s) => {
        const remaining = s.diffQueue.filter((item) =>
          diff.id ? item.id !== diff.id : item.path !== diff.path
        );
        return {
          tabs: tab
            ? s.tabs.map((t) =>
                t.id === tab.id ? { ...t, content: diff.modified, savedContent: diff.modified, dirty: false } : t
              )
            : s.tabs,
          chatHistory: diff.messageId
            ? s.chatHistory.map((m) =>
                m.id === diff.messageId && m.fileActions
                  ? {
                      ...m,
                      fileActions: m.fileActions.map((fa) =>
                        fa.path === diff.path ? { ...fa, status: 'applied' } : fa
                      ),
                    }
                  : m
              )
            : s.chatHistory,
          diffQueue: remaining,
          pendingDiff: remaining[0] ?? null,
        };
      });
      await get().recordAgentAction({
        tool: diff.action === 'create' ? 'write_file' : 'edit_file',
        summary: `Approved ${diff.action ?? 'edit'} on ${diff.path}`,
        status: 'approved',
      });
      get().logAiActivity(
        `${diff.action === 'create' ? 'Created' : 'Updated'} ${diff.path} (diff approved).`,
        'file',
        { path: diff.path }
      );
      void get().refreshGit();
      get().notify(`Applied changes to ${diff.path}`, 'success');
    } catch (err) {
      get().notify(err instanceof Error ? err.message : 'Failed to write file.', 'error');
    }
  },

  rejectPendingDiff: async () => {
    const diff = get().pendingDiff;
    if (!diff) return;
    set((s) => {
      const remaining = s.diffQueue.filter((item) =>
        diff.id ? item.id !== diff.id : item.path !== diff.path
      );
      return {
        chatHistory: diff.messageId
          ? s.chatHistory.map((m) =>
              m.id === diff.messageId && m.fileActions
                ? {
                    ...m,
                    fileActions: m.fileActions.map((fa) =>
                      fa.path === diff.path ? { ...fa, status: 'rejected' } : fa
                    ),
                  }
                : m
            )
          : s.chatHistory,
        diffQueue: remaining,
        pendingDiff: remaining[0] ?? null,
      };
    });
    await get().recordAgentAction({
      tool: 'edit_file',
      summary: `Rejected diff on ${diff.path}`,
      status: 'rejected',
    });
    get().logAiActivity(`Rejected proposed changes to ${diff.path}.`, 'info', { path: diff.path });
  },

  approveAllDiffs: async () => {
    const queue = [...get().diffQueue];
    const ws = get().activeWorkspace;
    if (!ws || queue.length === 0) return;

    let applied = 0;
    for (const diff of queue) {
      try {
        await api.writeFile(ws, diff.path, diff.modified);
        applied += 1;
        get().logAiActivity(
          `${diff.action === 'create' ? 'Created' : 'Updated'} ${diff.path} (batch approved).`,
          'file',
          { path: diff.path }
        );
        await get().recordAgentAction({
          tool: diff.action === 'create' ? 'write_file' : 'edit_file',
          summary: `Batch-approved ${diff.action ?? 'edit'} on ${diff.path}`,
          status: 'approved',
        });
      } catch (err) {
        get().logAiActivity(
          `Failed applying ${diff.path}: ${err instanceof Error ? err.message : 'Write failed.'}`,
          'error',
          { path: diff.path }
        );
      }
    }

    const appliedPaths = new Set(queue.map((d) => d.path));
    await get().refreshTree();
    void get().refreshGit();
    set((s) => ({
      tabs: s.tabs.map((t) => {
        const hit = queue.find((d) => d.path === t.path);
        return hit ? { ...t, content: hit.modified, savedContent: hit.modified, dirty: false } : t;
      }),
      chatHistory: s.chatHistory.map((m) =>
        m.fileActions
          ? {
              ...m,
              fileActions: m.fileActions.map((fa) =>
                appliedPaths.has(fa.path) && fa.status === 'queued'
                  ? { ...fa, status: 'applied' }
                  : fa
              ),
            }
          : m
      ),
      diffQueue: [],
      pendingDiff: null,
    }));
    if (queue[0]) await get().openFile(queue[0].path);
    get().notify(`Applied ${applied} file change(s).`, 'success');
  },

  applySnippetToFile: async (rawPath, content) => {
    const ws = get().activeWorkspace;
    if (!ws) {
      get().notify('Open a local folder first before applying code.', 'error');
      return;
    }
    const safePath = sanitizeAiRelativePath(rawPath);
    if (!safePath) {
      get().notify('Invalid relative file path.', 'error');
      return;
    }

    let exists = false;
    let original = '';
    try {
      const res = await api.readFile(ws, safePath);
      exists = true;
      original = res.content;
    } catch {
      exists = false;
    }

    if (get().settings.aiAutoApply) {
      await api.writeFile(ws, safePath, content.endsWith('\n') ? content : `${content}\n`);
      await get().refreshTree();
      await get().openFile(safePath);
      void get().refreshGit();
      get().logAiActivity(
        `${exists ? 'Updated' : 'Created'} ${safePath} from chat code block.`,
        'file',
        { path: safePath }
      );
      get().notify(`${exists ? 'Updated' : 'Created'} ${safePath}`, 'success');
      return;
    }

    get().setPendingDiff({
      path: safePath,
      action: exists ? 'update' : 'create',
      title: exists ? `Review Snippet Update: ${safePath}` : `Review New File: ${safePath}`,
      original,
      modified: content.endsWith('\n') ? content : `${content}\n`,
      source: 'assistant',
    });
  },
}));
