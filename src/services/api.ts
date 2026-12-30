import type { MonitorSnapshot } from '../../shared/monitor';
import type {
  AgentLogEntry,
  CatalogModel,
  ConversationSummary,
  ChatMessage,
  FileNode,
  GitStatusResult,
  HardwareProfile,
  IdeSettings,
  RuntimeStatus,
  TerminalEntry,
  WorkspaceEntry,
} from '../types/ide';
import type { ExtContents, InstalledExt, VsxSearchHit } from '../../shared/vsxTypes';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  listWorkspaces: () =>
    requestJson<{ defaultWorkspace: string | null; workspaces: WorkspaceEntry[]; workspacesRoot: string }>(
      '/api/workspaces'
    ),

  browseDirs: (dirPath?: string) =>
    requestJson<{
      currentPath: string;
      parentPath: string | null;
      homePath: string;
      directories: Array<{ name: string; path: string }>;
    }>(`/api/workspaces/browse-dirs${dirPath ? `?path=${encodeURIComponent(dirPath)}` : ''}`),

  openLocalWorkspace: (folderPath: string) =>
    requestJson<{ workspace: WorkspaceEntry; workspaces: WorkspaceEntry[] }>('/api/workspaces/open-local', {
      method: 'POST',
      body: JSON.stringify({ path: folderPath }),
    }),

  selectWorkspace: (id: string | null) =>
    requestJson<{ ok: boolean }>('/api/workspaces/select', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }),

  removeWorkspace: (id: string) =>
    requestJson<{ ok: boolean; workspaces: WorkspaceEntry[]; defaultWorkspace: string | null }>(
      '/api/workspaces/remove',
      {
        method: 'POST',
        body: JSON.stringify({ id }),
      }
    ),

  createSampleWorkspace: () =>
    requestJson<{ id: string; workspaces: WorkspaceEntry[] }>('/api/workspaces/sample', {
      method: 'POST',
    }),

  createWorkspace: (name: string, template: 'typescript' | 'python' | 'empty') =>
    requestJson<{ id: string; workspaces: WorkspaceEntry[] }>('/api/workspaces', {
      method: 'POST',
      body: JSON.stringify({ name, template }),
    }),

  getFileTree: (workspace: string) =>
    requestJson<{ workspace: string; workspacePath: string; tree: FileNode[] }>(
      `/api/fs/tree?workspace=${encodeURIComponent(workspace)}`
    ),

  readFile: (workspace: string, filePath: string) =>
    requestJson<{ path: string; content: string; size: number; updatedAt: string }>(
      `/api/fs/read?workspace=${encodeURIComponent(workspace)}&path=${encodeURIComponent(filePath)}`
    ),

  writeFile: (workspace: string, filePath: string, content: string) =>
    requestJson<{ ok: boolean; path: string; size: number }>('/api/fs/write', {
      method: 'POST',
      body: JSON.stringify({ workspace, path: filePath, content }),
    }),

  createEntry: (workspace: string, filePath: string, type: 'file' | 'folder', content?: string) =>
    requestJson<{ ok: boolean; path: string }>('/api/fs/create', {
      method: 'POST',
      body: JSON.stringify({ workspace, path: filePath, type, content }),
    }),

  renameEntry: (workspace: string, oldPath: string, newPath: string) =>
    requestJson<{ ok: boolean }>('/api/fs/rename', {
      method: 'POST',
      body: JSON.stringify({ workspace, oldPath, newPath }),
    }),

  deleteEntry: (workspace: string, filePath: string) =>
    requestJson<{ ok: boolean }>('/api/fs/delete', {
      method: 'POST',
      body: JSON.stringify({ workspace, path: filePath }),
    }),

  searchFiles: (workspace: string, query: string, regex: boolean, caseSensitive: boolean) =>
    requestJson<{ results: Array<{ path: string; line: number; text: string }> }>(
      `/api/fs/search?workspace=${encodeURIComponent(workspace)}&q=${encodeURIComponent(query)}&regex=${regex}&case=${caseSensitive}`
    ),

  getHardware: () => requestJson<HardwareProfile>('/api/system/hardware'),
  getMonitor: () => requestJson<MonitorSnapshot>('/api/system/monitor'),

  getStore: () =>
    requestJson<{
      settings: IdeSettings;
      chatHistory: ChatMessage[];
      conversations: ConversationSummary[];
      lastConversationId: string | null;
      agentHistory: AgentLogEntry[];
      downloadedModels: Array<{ id: string; name: string; provider: string; quantization: string; sizeGb: number; source: string; installedAt: string }>;
    }>('/api/store'),

  updateSettings: (patch: Partial<IdeSettings>) =>
    requestJson<{ settings: IdeSettings }>('/api/store/settings', {
      method: 'POST',
      body: JSON.stringify(patch),
    }),

  getLspServers: (workspace: string) =>
    requestJson<{
      rootUri: string;
      servers: Array<{
        id: string;
        name: string;
        languages: string[];
        status: 'ready' | 'not-installed';
        source: 'app' | 'path' | null;
        installable: boolean;
        packages: Array<{ name: string; version: string }>;
        hint: string;
        installing: boolean;
      }>;
    }>(`/api/lsp/servers?workspace=${encodeURIComponent(workspace)}`),

  installLspServer: (id: string, confirmed: true) =>
    requestJson<{ ok: boolean }>('/api/lsp/install', { method: 'POST', body: JSON.stringify({ id, confirmed }) }),

  searchExtensions: (q: string) =>
    requestJson<{ hits: VsxSearchHit[] }>(`/api/extensions/search?q=${encodeURIComponent(q)}`),

  listInstalledExtensions: () => requestJson<{ extensions: InstalledExt[] }>('/api/extensions/installed'),

  getExtensionContents: (id: string) =>
    requestJson<ExtContents>(`/api/extensions/installed/${encodeURIComponent(id)}/contents`),

  installExtension: (namespace: string, name: string, version: string | undefined, confirmed: true) =>
    requestJson<{ extension: InstalledExt }>('/api/extensions/install', {
      method: 'POST',
      body: JSON.stringify({ namespace, name, version, confirmed }),
    }),

  uninstallExtension: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/extensions/installed/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listConversations: () =>
    requestJson<{ conversations: ConversationSummary[]; lastConversationId: string | null }>('/api/conversations'),

  createConversation: () => requestJson<{ id: string }>('/api/conversations', { method: 'POST', body: '{}' }),

  getConversation: (id: string) =>
    requestJson<{ conversation: { id: string; messages: ChatMessage[] } }>(`/api/conversations/${encodeURIComponent(id)}`),

  renameConversation: (id: string, title: string) =>
    requestJson<{ conversations: ConversationSummary[] }>(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),

  deleteConversation: (id: string) =>
    requestJson<{ conversations: ConversationSummary[] }>(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  saveChatMessage: (conversationId: string, msg: ChatMessage) =>
    requestJson<{ ok: boolean; conversations: ConversationSummary[] }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: 'POST', body: JSON.stringify(msg) }
    ),

  clearChat: (conversationId: string) =>
    requestJson<{ ok: boolean; conversations: ConversationSummary[] }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: 'DELETE' }
    ),

  saveAgentLog: (entry: AgentLogEntry) =>
    requestJson<{ ok: boolean }>('/api/store/agent-history', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),

  discoverModels: (query: string, options?: { limit?: number; offset?: number }) => {
    const params = new URLSearchParams({ q: query });
    if (options?.limit !== undefined) params.set('limit', String(options.limit));
    if (options?.offset !== undefined) params.set('offset', String(options.offset));
    return requestJson<{
      models: CatalogModel[];
      registryStatus: 'live' | 'offline-fallback';
      sourceNote: string;
      hasMore?: boolean;
      nextOffset?: number;
    }>(`/api/models/discover?${params.toString()}`);
  },

  checkRuntime: (provider: IdeSettings['runtimeProvider'], endpoint: string) =>
    requestJson<RuntimeStatus>(
      `/api/runtime/status?provider=${encodeURIComponent(provider)}&endpoint=${encodeURIComponent(endpoint)}`
    ),

  pullOllamaModel: (model: string, endpoint: string, confirmed: true) =>
    requestJson<{ ok: boolean }>('/api/runtime/pull', {
      method: 'POST',
      body: JSON.stringify({ model, endpoint, confirmed }),
    }),

  pullOllamaModelStream: async (
    model: string,
    endpoint: string,
    onEvent: (e: { kind: string; status?: string; completed?: number | null; total?: number | null; error?: string }) => void,
    signal?: AbortSignal
  ): Promise<void> => {
    const res = await fetch('/api/runtime/pull/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ model, endpoint, confirmed: true }),
    });
    if (!res.ok || !res.body) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? `Download request failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) if (line.trim()) onEvent(JSON.parse(line));
    }
  },

  chatWithLocalModel: (params: {
    model: string;
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    temperature?: number;
    contextWindow?: number;
  }) =>
    requestJson<{ content: string; model: string; evalMs?: number }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  streamChatWithLocalModel: async (
    params: {
      model: string;
      messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      temperature?: number;
      contextWindow?: number;
    },
    handlers: {
      signal?: AbortSignal;
      onStart?: (info: { provider?: string; endpoint?: string; model?: string }) => void;
      onDelta?: (text: string) => void;
      onDone?: (info: { model?: string; evalMs?: number; tokenCount?: number }) => void;
      onAborted?: () => void;
      onError?: (error: string) => void;
    }
  ): Promise<void> => {
    const res = await fetch('/api/ai/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: handlers.signal,
      body: JSON.stringify(params),
    });
    if (!res.ok || !res.body) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? `Stream request failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const evt = JSON.parse(trimmed) as {
          type: 'start' | 'delta' | 'done' | 'aborted' | 'error';
          provider?: string;
          endpoint?: string;
          model?: string;
          text?: string;
          evalMs?: number;
          tokenCount?: number;
          error?: string;
        };
        if (evt.type === 'start') handlers.onStart?.(evt);
        else if (evt.type === 'delta' && evt.text) handlers.onDelta?.(evt.text);
        else if (evt.type === 'done') handlers.onDone?.(evt);
        else if (evt.type === 'aborted') handlers.onAborted?.();
        else if (evt.type === 'error') handlers.onError?.(evt.error ?? 'Local AI stream failed.');
      }
    }
  },

  getGitStatus: (workspace: string) =>
    requestJson<GitStatusResult>(`/api/git/status?workspace=${encodeURIComponent(workspace)}`),

  getGitDiff: (workspace: string, filePath?: string) =>
    requestJson<{ diff: string }>(
      `/api/git/diff?workspace=${encodeURIComponent(workspace)}${filePath ? `&path=${encodeURIComponent(filePath)}` : ''}`
    ),

  stageFile: (workspace: string, filePath: string) =>
    requestJson<{ ok: boolean }>('/api/git/stage', {
      method: 'POST',
      body: JSON.stringify({ workspace, path: filePath }),
    }),

  unstageFile: (workspace: string, filePath: string) =>
    requestJson<{ ok: boolean }>('/api/git/unstage', {
      method: 'POST',
      body: JSON.stringify({ workspace, path: filePath }),
    }),

  commitGit: (workspace: string, message: string) =>
    requestJson<{ ok: boolean; output: string }>('/api/git/commit', {
      method: 'POST',
      body: JSON.stringify({ workspace, message, confirmed: true }),
    }),

  initGit: (workspace: string) =>
    requestJson<{ ok: boolean }>('/api/git/init', {
      method: 'POST',
      body: JSON.stringify({ workspace }),
    }),

  runTerminal: (workspace: string, command: string) =>
    requestJson<Omit<TerminalEntry, 'id' | 'command' | 'timestamp'>>('/api/terminal/exec', {
      method: 'POST',
      body: JSON.stringify({ workspace, command, confirmed: true }),
    }),

  sendRestRequest: (payload: {
    url: string;
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    headers?: Record<string, string>;
    body?: string;
  }) =>
    requestJson<{
      status: number;
      statusText: string;
      durationMs: number;
      headers: Record<string, string>;
      body: string;
    }>('/api/rest/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
