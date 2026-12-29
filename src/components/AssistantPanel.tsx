import { useMemo, useState } from 'react';
import {
  Send,
  Square,
  Trash2,
  Wrench,
  ShieldCheck,
  X,
  RefreshCw,
  Copy,
  Check,
  FilePlus2,
  FileEdit,
  FileCode2,
  AlertCircle,
} from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { ConversationBar } from './ConversationBar';
import { CAPABILITY_HINT, modelCapability } from '../../shared/modelCapabilities';
import { selectRelevantContext } from '../lib/contextManager';
import { AGENT_TOOL_REGISTRY } from '../lib/agentTools';
import { stripXmlFileBodiesForDisplay } from '../lib/aiFileActions';
import type { ChatFileActionSummary } from '../types/ide';

interface CodeBlockProps {
  lang: string;
  code: string;
  blockKey: string;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
  onApplySnippet: (path: string, code: string) => Promise<void>;
  defaultPath?: string;
}

function CodeBlock({
  lang,
  code,
  blockKey,
  copiedKey,
  onCopy,
  onApplySnippet,
  defaultPath,
}: CodeBlockProps) {
  const [applying, setApplying] = useState(false);
  const [targetPath, setTargetPath] = useState(defaultPath ?? '');

  const handleApply = async () => {
    const trimmed = targetPath.trim();
    if (!trimmed) return;
    await onApplySnippet(trimmed, code);
    setApplying(false);
  };

  return (
    <div className="my-2 overflow-hidden rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border-hairline)] px-2 py-1 text-[10px] text-[var(--color-ink-muted)]">
        <span className="truncate font-mono">{lang || 'code'}</span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTargetPath((curr) => curr || defaultPath || '');
              setApplying((v) => !v);
            }}
            className="flex items-center gap-1 hover:text-[var(--color-ink-primary)]"
          >
            <FileCode2 className="h-3 w-3" />
            Apply
          </button>
          <button
            type="button"
            onClick={() => onCopy(code, blockKey)}
            className="flex items-center gap-1 hover:text-[var(--color-ink-primary)]"
          >
            {copiedKey === blockKey ? (
              <Check className="h-3 w-3 text-[var(--color-nominal)]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedKey === blockKey ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      {applying && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleApply();
          }}
          className="flex items-center gap-1.5 border-b border-[var(--color-border-hairline)] bg-[var(--color-chrome)] px-2 py-1.5"
        >
          <input
            type="text"
            aria-label="Target file path for code snippet"
            placeholder="relative/path.ts"
            value={targetPath}
            onChange={(e) => setTargetPath(e.target.value)}
            autoFocus
            className="min-w-0 flex-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] outline-none focus:border-[var(--color-accent)]"
          />
          <button
            type="submit"
            disabled={!targetPath.trim()}
            className="whitespace-nowrap rounded bg-[var(--color-accent)] px-2 py-0.5 text-[10px] font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-40"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setApplying(false)}
            className="text-[10px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink-primary)]"
          >
            Cancel
          </button>
        </form>
      )}
      <pre className="overflow-x-auto p-2 font-mono text-[11px] leading-relaxed text-[var(--color-ink-primary)]">
        {code}
      </pre>
    </div>
  );
}

function renderMessageContent(
  content: string,
  msgId: string,
  onCopy: (text: string, key: string) => void,
  copiedKey: string | null,
  onApplySnippet: (path: string, code: string) => Promise<void>,
  activeFilePath?: string
) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('```') && seg.endsWith('```')) {
      const inner = seg.slice(3, -3);
      const newlineIdx = inner.indexOf('\n');
      const header = newlineIdx >= 0 ? inner.slice(0, newlineIdx).trim() : '';
      const code = newlineIdx >= 0 ? inner.slice(newlineIdx + 1) : inner;
      const key = `${msgId}-code-${idx}`;
      const pathMatch = header.match(/(?:path|file)=([^\s]+)/i) ?? header.match(/^[\w+#.-]+:([^\s]+)$/);
      const defaultPath = pathMatch?.[1] ?? activeFilePath;
      return (
        <CodeBlock
          key={key}
          lang={header}
          code={code}
          blockKey={key}
          copiedKey={copiedKey}
          onCopy={onCopy}
          onApplySnippet={onApplySnippet}
          defaultPath={defaultPath}
        />
      );
    }
    if (!seg) return null;
    return (
      <pre key={`${msgId}-txt-${idx}`} className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">
        {seg}
      </pre>
    );
  });
}

function getFileActionMeta(act: ChatFileActionSummary) {
  if (act.status === 'applied') {
    return {
      label: act.action === 'create' ? 'Created' : 'Updated',
      color: 'text-[var(--color-nominal)]',
      icon: act.action === 'create' ? FilePlus2 : FileEdit,
    };
  }
  if (act.status === 'queued') {
    return {
      label: 'Awaiting review',
      color: 'text-[var(--color-caution)]',
      icon: act.action === 'create' ? FilePlus2 : FileEdit,
    };
  }
  if (act.status === 'rejected') {
    return {
      label: 'Rejected',
      color: 'text-[var(--color-ink-muted)]',
      icon: FileEdit,
    };
  }
  return {
    label: 'Failed',
    color: 'text-[var(--color-danger)]',
    icon: AlertCircle,
  };
}

export function AssistantPanel() {
  const open = useIdeStore((s) => s.assistantOpen);
  const toggleAssistant = useIdeStore((s) => s.toggleAssistant);
  const mode = useIdeStore((s) => s.assistantMode);
  const setAssistantMode = useIdeStore((s) => s.setAssistantMode);
  const chatHistory = useIdeStore((s) => s.chatHistory);
  const chatSending = useIdeStore((s) => s.chatSending);
  const aiRunState = useIdeStore((s) => s.aiRunState);
  const sendChatMessage = useIdeStore((s) => s.sendChatMessage);
  const stopAiGeneration = useIdeStore((s) => s.stopAiGeneration);
  const clearChatHistory = useIdeStore((s) => s.clearChatHistory);
  const applySnippetToFile = useIdeStore((s) => s.applySnippetToFile);
  const diffQueue = useIdeStore((s) => s.diffQueue);
  const setPendingDiff = useIdeStore((s) => s.setPendingDiff);
  const openFile = useIdeStore((s) => s.openFile);
  const tabs = useIdeStore((s) => s.tabs);
  const activeTabId = useIdeStore((s) => s.activeTabId);
  const selectedCode = useIdeStore((s) => s.selectedCode);
  const diagnostics = useIdeStore((s) => s.diagnostics);
  const settings = useIdeStore((s) => s.settings);
  const runtimeStatus = useIdeStore((s) => s.runtimeStatus);
  const agentHistory = useIdeStore((s) => s.agentHistory);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const updateSettings = useIdeStore((s) => s.updateSettings);
  const refreshRuntime = useIdeStore((s) => s.refreshRuntime);
  const notify = useIdeStore((s) => s.notify);

  const [prompt, setPrompt] = useState('');
  const [showTools, setShowTools] = useState(false);
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fileTabs = useMemo(() => tabs.filter((t) => t.kind === 'file' && t.path), [tabs]);
  const activeTab = fileTabs.find((t) => t.id === activeTabId);

  const installedModels = runtimeStatus?.models ?? [];
  const selectedModel = useMemo(() => {
    if (installedModels.some((m) => m.name === settings.defaultChatModel)) {
      return settings.defaultChatModel;
    }
    return installedModels[0]?.name ?? settings.defaultChatModel;
  }, [installedModels, settings.defaultChatModel]);

  const contextPlan = useMemo(
    () =>
      selectRelevantContext(
        fileTabs.map((t) => ({
          path: t.path!,
          content: t.content ?? '',
          isActive: t.id === activeTabId,
          isOpenTab: true,
        })),
        prompt,
        Math.min(4096, Math.floor(settings.contextWindow / 2))
      ),
    [fileTabs, activeTabId, prompt, settings.contextWindow]
  );

  if (!open) return null;

  const isRunning = chatSending || aiRunState.running;

  const handleCopy = (text: string, key: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1500);
  };

  const handleRefreshModels = async () => {
    setRefreshingModels(true);
    try {
      await refreshRuntime();
      notify('Checked local AI runtime for installed models.', 'info');
    } finally {
      setRefreshingModels(false);
    }
  };

  const handleSubmit = async (overridePrompt?: string) => {
    const trimmed = (overridePrompt ?? prompt).trim();
    if (!trimmed || isRunning) return;
    const includedPaths = contextPlan.included.map((i) => i.path);
    const snippetParts: string[] = [];
    if (selectedCode.trim()) {
      snippetParts.push(`Selected code:\n${selectedCode}`);
    }
    for (const item of contextPlan.included) {
      const tab = fileTabs.find((t) => t.path === item.path);
      if (tab?.content) snippetParts.push(`File ${item.path}:\n${tab.content.slice(0, 4000)}`);
    }
    if (!overridePrompt) setPrompt('');
    await sendChatMessage(trimmed, includedPaths, snippetParts.join('\n\n'));
  };

  const handleFileActionClick = (act: ChatFileActionSummary) => {
    if (act.status === 'queued') {
      const match = diffQueue.find((d) => d.path === act.path);
      if (match) {
        setPendingDiff(match);
        return;
      }
    }
    if (act.status === 'applied') {
      void openFile(act.path);
    }
  };

  const quickActions = [
    {
      label: 'Explain',
      prompt: selectedCode
        ? 'Explain the selected code clearly, step by step.'
        : activeTab?.path
          ? `Explain ${activeTab.path} and its responsibilities.`
          : 'Summarize this project structure.',
    },
    {
      label: 'Refactor',
      prompt: selectedCode
        ? 'Refactor the selected code for clarity and maintainability.'
        : activeTab?.path
          ? `Suggest clean refactoring improvements for ${activeTab.path}.`
          : 'Suggest architectural improvements.',
    },
    {
      label: 'Tests',
      prompt: activeTab?.path
        ? `Write focused unit tests for ${activeTab.path}.`
        : 'Write unit tests for the main module.',
    },
    {
      label: 'Bugs',
      prompt: diagnostics.length > 0
        ? `Help fix these diagnostics:\n${diagnostics.slice(0, 5).map((d) => `${d.path}:${d.line} - ${d.message}`).join('\n')}`
        : activeTab?.path
          ? `Audit ${activeTab.path} for bugs and edge cases.`
          : 'Audit open files for potential bugs.',
    },
  ];

  return (
    <aside
      aria-label="AI Assistant panel"
      className="flex h-full w-80 shrink-0 flex-col border-l border-[var(--color-border-hairline)] bg-[var(--color-surface)] lg:w-[340px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-3 py-2">
        <div className="flex items-center gap-1 rounded bg-[var(--color-canvas)] p-0.5">
          <button
            type="button"
            onClick={() => setAssistantMode('chat')}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              mode === 'chat'
                ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => setAssistantMode('agent')}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              mode === 'agent'
                ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'
            }`}
          >
            Agent
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Agent tools and permissions"
            aria-label="Agent tools and permissions"
            onClick={() => setShowTools((v) => !v)}
            className={`rounded p-1 hover:bg-[var(--color-hover)] ${
              showTools ? 'text-[var(--color-accent)]' : 'text-[var(--color-ink-muted)]'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Clear chat history"
            aria-label="Clear chat history"
            onClick={() => void clearChatHistory()}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Close AI panel"
            aria-label="Close AI panel"
            onClick={toggleAssistant}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <ConversationBar />

      {/* Local Installed Model Selector + Auto-apply Toggle */}
      <div className="space-y-1.5 border-b border-[var(--color-border-hairline)] bg-[var(--color-chrome)] px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <select
            aria-label="Select local AI model for chat"
            value={selectedModel}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__manage__') {
                openSpecialTab('marketplace', 'Model Marketplace');
                return;
              }
              if (val === '__runtime__') {
                openSpecialTab('runtime', 'Runtime Manager');
                return;
              }
              void updateSettings({ defaultChatModel: val });
              notify(`Chat model switched to ${val}.`, 'success');
            }}
            className="min-w-0 flex-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1 font-mono text-[11px] text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
          >
            {installedModels.length > 0 ? (
              <optgroup label={`Installed (${runtimeStatus?.provider ?? 'local'})`}>
                {installedModels.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name} ({m.sizeGb} GB) · {modelCapability(m.name) === 'agent-capable' ? 'agent-capable' : 'chat only'}
                  </option>
                ))}
              </optgroup>
            ) : (
              <option value={settings.defaultChatModel}>
                {settings.defaultChatModel} (not detected)
              </option>
            )}
            <optgroup label="Manage">
              <option value="__manage__">Browse / Download Models...</option>
              <option value="__runtime__">Configure Local Runtime...</option>
            </optgroup>
          </select>
          <button
            type="button"
            title="Refresh installed local models"
            aria-label="Refresh installed local models"
            onClick={() => void handleRefreshModels()}
            className="shrink-0 rounded border border-[var(--color-border-hairline)] p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <RefreshCw className={`h-3 w-3 ${refreshingModels ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-ink-muted)]">
          <button
            type="button"
            onClick={() => openSpecialTab('runtime', 'Runtime Manager')}
            className="min-w-0 truncate hover:text-[var(--color-ink-primary)]"
          >
            {runtimeStatus?.online
              ? `${runtimeStatus.provider} online · ${installedModels.length} installed`
              : `${settings.runtimeProvider} offline`}
          </button>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.aiAutoApply)}
              title="Toggle direct file writes vs side-by-side diff approval"
              onClick={() => {
                const next = !settings.aiAutoApply;
                void updateSettings({ aiAutoApply: next });
                notify(
                  next
                    ? 'Auto-apply enabled: AI edits write directly to workspace.'
                    : 'Diff review enabled: AI edits require your approval.',
                  'info'
                );
              }}
              className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                settings.aiAutoApply
                  ? 'border-[var(--color-nominal)]/50 bg-[var(--color-nominal)]/10 text-[var(--color-nominal)]'
                  : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)]'
              }`}
            >
              {settings.aiAutoApply ? 'Auto-apply' : 'Diff review'}
            </button>
            <span className="tabular-nums font-mono text-[10px]">
              {contextPlan.totalTokens} tok
            </span>
          </div>
        </div>
      </div>

      {/* Optional Agent Tool Registry Drawer */}
      {showTools && (
        <div className="max-h-64 overflow-y-auto border-b border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-nominal)]" />
            Agent Tools ({AGENT_TOOL_REGISTRY.length})
          </div>
          <div className="space-y-1.5">
            {AGENT_TOOL_REGISTRY.map((tool) => (
              <div key={tool.name} className="flex items-start justify-between gap-2 text-[11px]">
                <div className="min-w-0">
                  <div className="font-mono text-[var(--color-ink-primary)]">{tool.name}</div>
                  <div className="text-[var(--color-ink-muted)]">{tool.description}</div>
                </div>
                <span
                  className={`shrink-0 text-[10px] ${
                    tool.requiresApproval ? 'text-[var(--color-caution)]' : 'text-[var(--color-nominal)]'
                  }`}
                >
                  {tool.requiresApproval ? 'Ask' : 'Read'}
                </span>
              </div>
            ))}
          </div>
          {agentHistory.length > 0 && (
            <div className="mt-3 border-t border-[var(--color-border-hairline)] pt-2">
              <div className="mb-1 text-[11px] font-medium text-[var(--color-ink-secondary)]">
                Recent Actions
              </div>
              {agentHistory.slice(0, 4).map((a) => (
                <div key={a.id} className="truncate text-[11px] text-[var(--color-ink-muted)]">
                  {a.tool} · {a.status} — {a.summary}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'agent' && modelCapability(selectedModel) === 'chat-only' && (
        <div
          role="note"
          title={CAPABILITY_HINT}
          className="border-b border-[var(--color-border-hairline)] bg-[var(--color-elevated)] px-3 py-1.5 text-[11px] text-[var(--color-caution)]"
        >
          {selectedModel} is chat-only: it may not follow multi-step file edits reliably. Pick an agent-capable model for Agent mode.
        </div>
      )}

      {/* Conversation list */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {chatHistory.length === 0 ? (
          <div className="space-y-3 py-4">
            <p className="font-medium text-[var(--color-ink-primary)]">
              {mode === 'agent'
                ? 'Autonomous Agent Mode'
                : 'Local Coding Assistant'}
            </p>
            <p className="leading-relaxed text-[var(--color-ink-secondary)]">
              {settings.aiAutoApply
                ? 'Auto-apply is active. Proposed file edits and new files will be written directly to your workspace.'
                : 'Describe edits or new files. Changes are queued in a side-by-side diff modal for approval before writing.'}
            </p>
            <div className="space-y-1.5">
              {[
                activeTab?.path ? `Explain ${activeTab.path}` : 'Summarize this repository architecture',
                'Review active file for bugs and edge cases',
                'Write unit tests for the current module',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setPrompt(suggestion)}
                  className="block w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2.5 py-2 text-left text-xs text-[var(--color-ink-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-ink-primary)]"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chatHistory.map((msg) => {
            const displayContent =
              msg.role === 'assistant' && msg.fileActions && msg.fileActions.length > 0
                ? stripXmlFileBodiesForDisplay(msg.content)
                : msg.content;
            return (
              <div
                key={msg.id}
                className={`rounded-md border p-2.5 ${
                  msg.role === 'user'
                    ? 'border-[var(--color-accent)]/30 bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                    : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink-secondary)]'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-[10px] text-[var(--color-ink-muted)]">
                  <span className="flex min-w-0 items-center gap-1.5 truncate font-medium">
                    {msg.streaming && (
                      <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[var(--color-accent)]" />
                    )}
                    <span className="truncate">
                      {msg.role === 'user' ? 'You' : msg.model ?? 'Local Assistant'}
                    </span>
                  </span>
                  <span className="tabular-nums shrink-0">
                    {msg.streaming
                      ? 'streaming'
                      : msg.durationMs !== undefined
                        ? `${(msg.durationMs / 1000).toFixed(1)}s`
                        : msg.mode}
                  </span>
                </div>
                {renderMessageContent(
                  displayContent,
                  msg.id,
                  handleCopy,
                  copiedKey,
                  applySnippetToFile,
                  activeTab?.path
                )}
                {msg.fileActions && msg.fileActions.length > 0 && (
                  <div className="mt-2 space-y-1 border-t border-[var(--color-border-hairline)] pt-2">
                    {msg.fileActions.map((act) => {
                      const meta = getFileActionMeta(act);
                      const Icon = meta.icon;
                      const clickable = act.status === 'applied' || act.status === 'queued';
                      return (
                        <button
                          key={`${msg.id}-${act.path}`}
                          type="button"
                          disabled={!clickable}
                          onClick={() => handleFileActionClick(act)}
                          className={`flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-[11px] ${
                            clickable
                              ? 'hover:bg-[var(--color-hover)]'
                              : 'cursor-default opacity-80'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <Icon className={`h-3 w-3 shrink-0 ${meta.color}`} />
                            <span className="truncate font-mono text-[var(--color-ink-primary)]">
                              {act.path}
                            </span>
                          </span>
                          <span className={`shrink-0 text-[10px] font-medium ${meta.color}`}>
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-[var(--color-border-hairline)] p-2.5">
        {isRunning && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded bg-[var(--color-canvas)] px-2 py-1 text-[11px] text-[var(--color-ink-secondary)]">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[var(--color-accent)]" />
              <span className="truncate">{aiRunState.stage || 'Running...'}</span>
            </span>
            <span className="tabular-nums shrink-0 font-mono text-[10px] text-[var(--color-ink-muted)]">
              {aiRunState.tokenCount} tok
            </span>
          </div>
        )}

        {/* Quick Coding Actions */}
        <div className="mb-2 flex items-center gap-1 overflow-x-auto">
          {quickActions.map((act) => (
            <button
              key={act.label}
              type="button"
              onClick={() => setPrompt(act.prompt)}
              className="shrink-0 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-0.5 text-[11px] text-[var(--color-ink-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-ink-primary)]"
            >
              {act.label}
            </button>
          ))}
        </div>

        {selectedCode && (
          <div className="mb-1.5 truncate rounded bg-[var(--color-canvas)] px-2 py-1 text-[11px] text-[var(--color-accent)]">
            Selection attached ({selectedCode.split('\n').length} lines)
          </div>
        )}
        <textarea
          rows={3}
          aria-label="Prompt local AI assistant"
          placeholder={
            mode === 'agent'
              ? 'e.g. Create a utility module with unit tests...'
              : 'Ask about your code or request edits...'
          }
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSubmit();
            }
          }}
          className="w-full resize-none rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-2 text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] outline-none focus:border-[var(--color-accent)]"
        />
        <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--color-ink-muted)]">
          <span className="truncate">
            Context: {contextPlan.included.length} file{contextPlan.included.length === 1 ? '' : 's'}
            {diffQueue.length > 0 ? ` · ${diffQueue.length} pending` : ''}
          </span>
          {isRunning ? (
            <button
              type="button"
              onClick={stopAiGeneration}
              className="flex items-center gap-1.5 rounded border border-[var(--color-danger)]/50 bg-[var(--color-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--color-danger)] hover:bg-[var(--color-hover)]"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              disabled={!prompt.trim()}
              onClick={() => void handleSubmit()}
              className="flex items-center gap-1.5 rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-40"
            >
              <Send className="h-3 w-3" />
              {mode === 'agent' ? 'Run' : 'Send'}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
