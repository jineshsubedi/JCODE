import type { GpuSample } from '../../shared/monitor';
import type { UserProfile } from '../lib/extensionRecommendations';

export type ActivityId =
  | 'explorer'
  | 'search'
  | 'git'
  | 'extensions'
  | 'assistant'
  | 'models'
  | 'debugger'
  | 'settings';

export type BottomTabId =
  | 'terminal'
  | 'problems'
  | 'output'
  | 'debug-console'
  | 'ai-activity'
  | 'downloads';

export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  size?: number;
  children?: FileNode[];
}

export interface WorkspaceEntry {
  id: string;
  name: string;
  path: string;
  kind: 'local' | 'managed';
  fileCount: number;
}

export interface EditorTab {
  id: string;
  kind: 'file' | 'marketplace' | 'runtime' | 'diff' | 'rest' | 'database' | 'system' | 'languages';
  title: string;
  path?: string;
  content?: string;
  savedContent?: string;
  language?: string;
  dirty?: boolean;
  diffOriginal?: string;
  diffModified?: string;
}

export interface DiagnosticItem {
  path: string;
  line: number;
  column: number;
  severity: 'error' | 'warning';
  message: string;
  source: string;
  /** Set for items reported by a language server (they replace the offline analyzer's for that file). */
  origin?: 'lsp';
}

export interface HardwareProfile {
  os: string;
  platform: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  totalRamGb: number;
  freeRamGb: number;
  freeDiskGb: number | null;
  gpuName: string | null;
  vramGb: number | null;
  gpus: GpuSample[];
  accelerators: string[];
  detectedBinaries: {
    ollama: string | null;
    llamaCpp: string | null;
    git: string | null;
    node: string;
  };
  detectedAt: string;
}

export type ModelCategory =
  | 'general-coding'
  | 'completion'
  | 'explanation'
  | 'chat'
  | 'agentic'
  | 'repo-understanding'
  | 'embeddings';

export interface CatalogModel {
  id: string;
  name: string;
  family: string;
  provider: string;
  ollamaTag: string | null;
  hfRepo: string;
  parametersB: number;
  parametersLabel: string;
  quantizations: Array<{
    label: string;
    sizeGb: number;
    bitsPerWeight: number;
  }>;
  defaultQuantization: string;
  contextWindow: number;
  license: string;
  categories: ModelCategory[];
  runtimeCompatibility: Array<'ollama' | 'llama.cpp'>;
  description: string;
  downloads?: number;
  likes?: number;
  source: 'huggingface-live' | 'offline-index';
  benchmarkNote?: string;
}

export interface RuntimeStatus {
  online: boolean;
  provider: 'ollama' | 'llamacpp' | 'openai-compatible';
  endpoint: string;
  version: string | null;
  models: Array<{
    name: string;
    sizeGb: number;
    modifiedAt?: string;
    family?: string;
  }>;
  error: string | null;
  checkedAt: string;
}

export interface IdeSettings {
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
  aiAutoApply?: boolean;
  aiNotifyDesktop?: boolean;
  aiNotifySound?: boolean;
  userProfile?: UserProfile | null;
}

export interface ChatFileActionSummary {
  path: string;
  action: 'create' | 'update';
  status: 'applied' | 'queued' | 'rejected' | 'failed';
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string;
  mode: 'chat' | 'agent';
  timestamp: string;
  contextFiles?: string[];
  fileActions?: ChatFileActionSummary[];
  durationMs?: number;
  streaming?: boolean;
}

export interface AiActivityEntry {
  id: string;
  runId?: string;
  kind: 'step' | 'stream' | 'file' | 'info' | 'error' | 'done';
  message: string;
  path?: string;
  elapsedMs?: number;
  tokens?: number;
  timestamp: string;
}

export interface AiRunState {
  running: boolean;
  runId: string | null;
  model: string | null;
  startedAt: number | null;
  tokenCount: number;
  streamBuffer: string;
  stage: string;
}

export interface AgentLogEntry {
  id: string;
  tool: string;
  summary: string;
  status: 'approved' | 'rejected' | 'executed' | 'failed';
  timestamp: string;
  output?: string;
}

export interface DownloadJob {
  id: string;
  modelName: string;
  tag: string;
  totalGb: number;
  downloadedGb: number;
  speedMbPs: number;
  status: 'queued' | 'downloading' | 'paused' | 'completed' | 'cancelled' | 'error';
  error?: string;
  startedAt: string;
}

export interface GitStatusResult {
  isRepo: boolean;
  branch: string;
  changes: Array<{
    path: string;
    status: string;
    staged: boolean;
  }>;
}

export interface TerminalEntry {
  id: string;
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  timestamp: string;
}

export interface PendingDiffApproval {
  id?: string;
  path: string;
  title: string;
  action?: 'create' | 'update';
  original: string;
  modified: string;
  source: 'assistant' | 'agent';
  messageId?: string;
}

export interface PendingCommandApproval {
  id: string;
  command: string;
  reason: string;
  source: 'terminal' | 'agent';
}

declare global {
  interface Window {
    opencodeDesktop?: {
      isDesktop: boolean;
      platform: string;
      openWorkspaceDialog: () => Promise<string | null>;
      openExternal?: (url: string) => Promise<boolean>;
      showNotification?: (title: string, body: string) => Promise<boolean>;
    };
  }
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}
