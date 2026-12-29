import { GitBranch, AlertCircle, AlertTriangle, Cpu } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { getFileDisplayLabel } from '../lib/language';
import { useLspStore } from '../lib/lsp/useLspStore';
import { lspLanguageId, monacoLanguageFor } from '../lib/lsp/convert';

export function StatusBar() {
  const gitStatus = useIdeStore((s) => s.gitStatus);
  const diagnostics = useIdeStore((s) => s.diagnostics);
  const activeTab = useIdeStore((s) => s.tabs.find((t) => t.id === s.activeTabId));
  const cursor = useIdeStore((s) => s.cursorPosition);
  const runtimeStatus = useIdeStore((s) => s.runtimeStatus);
  const defaultChatModel = useIdeStore((s) => s.settings.defaultChatModel);
  const setBottomTab = useIdeStore((s) => s.setBottomTab);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const setActivity = useIdeStore((s) => s.setActivity);

  const lspServers = useLspStore((s) => s.servers);
  const lspSessions = useLspStore((s) => s.sessions);
  const lspServer =
    activeTab?.kind === 'file' && activeTab.path
      ? lspServers.find((x) => x.languages.includes(monacoLanguageFor(lspLanguageId(activeTab.path as string))))
      : undefined;
  const needsReload = useLspStore((s) => s.needsReload);
  const lspState = lspServer ? lspSessions[lspServer.id]?.state : undefined;

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  return (
    <footer className="flex h-6 shrink-0 items-center justify-between border-t border-[var(--color-border-hairline)] bg-[var(--color-chrome)] px-3 text-[11px] text-[var(--color-ink-secondary)]">
      <div className="flex min-w-0 items-center gap-3 overflow-hidden">
        <button
          type="button"
          onClick={() => setActivity('git')}
          className="flex shrink-0 items-center gap-1 whitespace-nowrap hover:text-[var(--color-ink-primary)]"
        >
          <GitBranch className="h-3 w-3" />
          <span className="font-mono">{gitStatus?.isRepo ? gitStatus.branch : 'no repo'}</span>
        </button>

        <button
          type="button"
          aria-label={`Problems: ${errorCount} errors, ${warningCount} warnings`}
          onClick={() => setBottomTab('problems')}
          className="tabular-nums flex shrink-0 items-center gap-2 whitespace-nowrap hover:text-[var(--color-ink-primary)]"
        >
          <span className="flex items-center gap-0.5">
            <AlertCircle className="h-3 w-3 text-[var(--color-danger)]" />
            {errorCount}
          </span>
          <span className="flex items-center gap-0.5">
            <AlertTriangle className="h-3 w-3 text-[var(--color-caution)]" />
            {warningCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => openSpecialTab('runtime', 'Runtime Manager')}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap hover:text-[var(--color-ink-primary)]"
        >
          <Cpu className="h-3 w-3" />
          <span>
            {runtimeStatus?.online
              ? `${runtimeStatus.provider} connected`
              : `${runtimeStatus?.provider ?? 'ollama'} offline`}
          </span>
        </button>
        {lspServer && (
          <button
            type="button"
            onClick={() => openSpecialTab('languages', 'Language Servers')}
            title={`${lspServer.name} language server`}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap hover:text-[var(--color-ink-primary)]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                lspState === 'ready' ? 'bg-[var(--color-nominal)]' : lspState === 'error' ? 'bg-[var(--color-caution)]' : 'bg-[var(--color-ink-muted)]'
              }`}
            />
            <span>
              {needsReload && lspServer?.id === 'typescript' ? 'Reload to enable code intelligence' : lspState === 'ready' ? 'Code intelligence' : lspState === 'starting' ? 'Starting…' : lspServer.status === 'not-installed' ? 'Add code intelligence' : lspState === 'error' ? 'Language server stopped' : 'Code intelligence'}
            </span>
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={() => openSpecialTab('marketplace', 'Model Marketplace')}
          className="hidden max-w-[180px] truncate font-mono hover:text-[var(--color-ink-primary)] sm:inline"
        >
          {runtimeStatus?.online && runtimeStatus.models.some((m) => m.name === defaultChatModel)
            ? defaultChatModel
            : runtimeStatus?.online && runtimeStatus.models[0]
              ? runtimeStatus.models[0].name
              : defaultChatModel}
        </button>
        {activeTab?.kind === 'file' && (
          <>
            <span className="tabular-nums hidden font-mono md:inline">
              Ln {cursor.line}, Col {cursor.column}
            </span>
            <span className="hidden sm:inline">UTF-8</span>
            <span className="whitespace-nowrap">
              {getFileDisplayLabel(activeTab.language ?? 'plaintext')}
            </span>
          </>
        )}
      </div>
    </footer>
  );
}
