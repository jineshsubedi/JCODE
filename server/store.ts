import fs from 'node:fs';
import path from 'node:path';
import { DATA_ROOT } from './security.ts';
import { migrateLegacyChat, pruneConversations, type Conversation } from './conversations.ts';

export interface RegisteredWorkspace {
  id: string;
  name: string;
  path: string;
  addedAt: string;
}

export interface LocalStoreData {
  settings: {
    theme: 'dark' | 'light';
    fontSize: number;
    tabSize: number;
    minimap: boolean;
    wordWrap: boolean;
    autocompleteEnabled: boolean;
    autocompleteDebounceMs: number;
    autocompleteModel: string;
    defaultChatModel: string;
    runtimeProvider: 'ollama' | 'llamacpp' | 'openai-compatible';
    runtimeEndpoint: string;
    contextWindow: number;
    gpuLayers: number;
    temperature: number;
    telemetryEnabled: boolean;
    localOnlyMode: boolean;
    requireCommandApproval: boolean;
    onboardingCompleted: boolean;
    aiAutoApply: boolean;
    aiNotifyDesktop: boolean;
    aiNotifySound: boolean;
    userProfile?: { designation: string; interests: string[]; languages: string[] } | null;
  };
  registeredWorkspaces: RegisteredWorkspace[];
  lastWorkspaceId: string | null;
  chatHistory: Array<{
    id: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    model?: string;
    mode: 'chat' | 'agent';
    timestamp: string;
    contextFiles?: string[];
  }>;
  conversations: Conversation[];
  lastConversationId: string | null;
  agentHistory: Array<{
    id: string;
    tool: string;
    summary: string;
    status: 'approved' | 'rejected' | 'executed' | 'failed';
    timestamp: string;
    output?: string;
  }>;
  downloadedModels: Array<{
    id: string;
    name: string;
    provider: string;
    quantization: string;
    sizeGb: number;
    source: 'ollama' | 'huggingface';
    installedAt: string;
  }>;
}

const STORE_FILE = path.join(DATA_ROOT, 'store.json');

export const DEFAULT_STORE: LocalStoreData = {
  settings: {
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
  },
  registeredWorkspaces: [],
  lastWorkspaceId: null,
  chatHistory: [],
  conversations: [],
  lastConversationId: null,
  agentHistory: [],
  downloadedModels: [],
};

export function readLocalStore(): LocalStoreData {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  if (!fs.existsSync(STORE_FILE)) {
    fs.writeFileSync(STORE_FILE, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8');
    return structuredClone(DEFAULT_STORE);
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    return {
      settings: { ...DEFAULT_STORE.settings, ...(parsed.settings ?? {}) },
      registeredWorkspaces: Array.isArray(parsed.registeredWorkspaces)
        ? parsed.registeredWorkspaces
        : [],
      lastWorkspaceId: typeof parsed.lastWorkspaceId === 'string' ? parsed.lastWorkspaceId : null,
      ...(() => {
        const migrated = migrateLegacyChat(
          Array.isArray(parsed.conversations) ? parsed.conversations : [],
          Array.isArray(parsed.chatHistory) ? parsed.chatHistory.slice(-200) : [],
          new Date().toISOString()
        );
        return {
          chatHistory: migrated.legacy,
          conversations: pruneConversations(migrated.conversations),
          lastConversationId: typeof parsed.lastConversationId === 'string' ? parsed.lastConversationId : null,
        };
      })(),
      agentHistory: Array.isArray(parsed.agentHistory) ? parsed.agentHistory.slice(-200) : [],
      downloadedModels: Array.isArray(parsed.downloadedModels) ? parsed.downloadedModels : [],
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function writeLocalStore(data: LocalStoreData): void {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  const tmp = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, STORE_FILE);
}
