import { useState } from 'react';
import { Terminal, AlertTriangle, ScrollText, Bug, Bot, Download, X, ChevronUp, Trash2 } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import type { BottomTabId } from '../types/ide';

const TABS: Array<{ id: BottomTabId; label: string; icon: typeof Terminal }> = [
  { id: 'terminal', label: 'Terminal', icon: Terminal },
  { id: 'problems', label: 'Problems', icon: AlertTriangle },
  { id: 'output', label: 'Output', icon: ScrollText },
  { id: 'debug-console', label: 'Debug Console', icon: Bug },
  { id: 'ai-activity', label: 'AI Activity', icon: Bot },
  { id: 'downloads', label: 'Downloads', icon: Download },
];

export function BottomPanel() {
  const open = useIdeStore((s) => s.bottomPanelOpen);
  const activeTab = useIdeStore((s) => s.bottomTab);
  const setBottomTab = useIdeStore((s) => s.setBottomTab);
  const toggleBottomPanel = useIdeStore((s) => s.toggleBottomPanel);
  const diagnostics = useIdeStore((s) => s.diagnostics);
  const outputLogs = useIdeStore((s) => s.outputLogs);
  const aiActivityLogs = useIdeStore((s) => s.aiActivityLogs);
  const downloadJobs = useIdeStore((s) => s.downloadJobs);
  const cancelDownloadJob = useIdeStore((s) => s.cancelDownloadJob);
  const terminalHistory = useIdeStore((s) => s.terminalHistory);
  const runTerminalCommand = useIdeStore((s) => s.runTerminalCommand);
  const clearTerminal = useIdeStore((s) => s.clearTerminal);
  const goToLine = useIdeStore((s) => s.goToLine);
  const activeWorkspace = useIdeStore((s) => s.activeWorkspace);
  const activeWorkspacePath = useIdeStore((s) => s.activeWorkspacePath);
  const requireCommandApproval = useIdeStore((s) => s.settings.requireCommandApproval);

  const [cmdInput, setCmdInput] = useState('');
  const [historyCursor, setHistoryCursor] = useState<number | null>(null);
  const [pendingApprovalCmd, setPendingApprovalCmd] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  if (!open) return null;

  const submitCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (requireCommandApproval && !pendingApprovalCmd) {
      setPendingApprovalCmd(trimmed);
      return;
    }
    setPendingApprovalCmd(null);
    setCmdInput('');
    setRunning(true);
    await runTerminalCommand(trimmed);
    setRunning(false);
  };

  return (
    <section
      aria-label="Bottom workbench panel"
      className="flex h-48 shrink-0 flex-col border-t border-[var(--color-border-hairline)] bg-[var(--color-surface)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-2">
        <div role="tablist" aria-label="Bottom panel tabs" className="flex items-center gap-0.5 overflow-x-auto">
          {TABS.map((t) => {
            const Icon = t.icon;
            const selected = activeTab === t.id;
            const badge =
              t.id === 'problems' && diagnostics.length > 0
                ? diagnostics.length
                : t.id === 'downloads' && downloadJobs.length > 0
                  ? downloadJobs.length
                  : null;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setBottomTab(t.id)}
                className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2 text-xs font-medium transition-colors ${
                  selected
                    ? 'border-[var(--color-accent)] text-[var(--color-ink-primary)]'
                    : 'border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {badge !== null && (
                  <span className="tabular-nums text-[10px] text-[var(--color-ink-secondary)]">
                    ({badge})
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1">
          {(activeTab === 'terminal' || activeTab === 'debug-console') && terminalHistory.length > 0 && (
            <button
              type="button"
              title="Clear terminal output"
              aria-label="Clear terminal"
              onClick={clearTerminal}
              className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Collapse bottom panel"
            onClick={toggleBottomPanel}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <ChevronUp className="h-3.5 w-3.5 rotate-180" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto bg-[var(--color-canvas)] font-mono text-xs">
        {(activeTab === 'terminal' || activeTab === 'debug-console') && (
          <div className="flex h-full flex-col">
            <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
              {terminalHistory.length === 0 ? (
                <div className="text-[var(--color-ink-muted)]">
                  {activeWorkspace
                    ? `Workspace terminal ready (${activeWorkspacePath || activeWorkspace}). Use ArrowUp/Down for command history. Allowlisted executables: ls, node, npm, git, cat, grep, pwd.`
                    : 'Open a local folder in Explorer to enable the workspace terminal.'}
                </div>
              ) : (
                terminalHistory.map((entry) => (
                  <div key={entry.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[var(--color-ink-secondary)]">
                      <span>
                        <span className="text-[var(--color-accent)]">$</span> {entry.command}
                      </span>
                      <span className="tabular-nums text-[10px] text-[var(--color-ink-muted)]">
                        exit {entry.exitCode} · {entry.durationMs}ms
                      </span>
                    </div>
                    {entry.stdout && (
                      <pre className="whitespace-pre-wrap text-[var(--color-ink-primary)]">{entry.stdout}</pre>
                    )}
                    {entry.stderr && (
                      <pre className="whitespace-pre-wrap text-[var(--color-danger)]">{entry.stderr}</pre>
                    )}
                  </div>
                ))
              )}

              {pendingApprovalCmd && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--color-caution)]/40 bg-[var(--color-elevated)] px-3 py-2 font-sans text-xs">
                  <span className="text-[var(--color-ink-primary)]">
                    Approve command execution?{' '}
                    <code className="font-mono text-[var(--color-caution)]">{pendingApprovalCmd}</code>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingApprovalCmd(null)}
                      className="rounded border border-[var(--color-border-hairline)] px-2.5 py-1 text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void submitCommand(pendingApprovalCmd)}
                      className="rounded bg-[var(--color-accent)] px-2.5 py-1 font-medium text-white hover:bg-[var(--color-accent-hover)]"
                    >
                      Approve and Run
                    </button>
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitCommand(cmdInput);
              }}
              className="flex items-center gap-2 border-t border-[var(--color-border-hairline)] px-2.5 py-1.5"
            >
              <span className="text-[var(--color-accent)]">$</span>
              <input
                type="text"
                aria-label="Terminal command input"
                placeholder="Type a command (e.g. ls -la, node --version, git status)..."
                value={cmdInput}
                onChange={(e) => {
                  setCmdInput(e.target.value);
                  setHistoryCursor(null);
                }}
                onKeyDown={(e) => {
                  if (terminalHistory.length === 0) return;
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    const next = historyCursor === null ? terminalHistory.length - 1 : Math.max(0, historyCursor - 1);
                    setHistoryCursor(next);
                    setCmdInput(terminalHistory[next].command);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (historyCursor === null) return;
                    const next = historyCursor + 1;
                    if (next >= terminalHistory.length) {
                      setHistoryCursor(null);
                      setCmdInput('');
                    } else {
                      setHistoryCursor(next);
                      setCmdInput(terminalHistory[next].command);
                    }
                  }
                }}
                disabled={running}
                className="flex-1 bg-transparent text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] outline-none"
              />
              <button
                type="submit"
                disabled={running || !cmdInput.trim()}
                className="rounded bg-[var(--color-elevated)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)] disabled:opacity-40"
              >
                {running ? 'Running...' : 'Run'}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'problems' && (
          <div className="divide-y divide-[var(--color-border-hairline)] p-1">
            {diagnostics.length === 0 ? (
              <p className="p-2 font-sans text-[var(--color-ink-muted)]">
                No syntax or hygiene issues detected in open files.
              </p>
            ) : (
              diagnostics.map((d, i) => (
                <button
                  key={`${d.path}:${d.line}:${i}`}
                  type="button"
                  onClick={() => void goToLine(d.line, d.path)}
                  className="flex w-full items-center justify-between gap-4 px-2 py-1.5 text-left hover:bg-[var(--color-hover)]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={
                        d.severity === 'error'
                          ? 'font-sans font-medium text-[var(--color-danger)]'
                          : 'font-sans font-medium text-[var(--color-caution)]'
                      }
                    >
                      {d.severity === 'error' ? 'Error' : 'Warn'}
                    </span>
                    <span className="truncate font-sans text-[var(--color-ink-primary)]">{d.message}</span>
                  </div>
                  <span className="tabular-nums shrink-0 text-[var(--color-ink-muted)]">
                    {d.path}:{d.line}:{d.column}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === 'output' && (
          <div className="space-y-1 p-2.5 text-[var(--color-ink-secondary)]">
            {outputLogs.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        )}

        {activeTab === 'ai-activity' && (
          <div className="space-y-1 p-2.5 text-[var(--color-ink-secondary)]">
            {aiActivityLogs.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        )}

        {activeTab === 'downloads' && (
          <div className="space-y-2 p-2.5 font-sans">
            {downloadJobs.length === 0 ? (
              <p className="text-[var(--color-ink-muted)]">
                No model downloads queued. Open Model Manager to browse free coding models; downloads always require your confirmation.
              </p>
            ) : (
              downloadJobs.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-col gap-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--color-ink-primary)]">{job.modelName}</span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className={
                          job.status === 'completed'
                            ? 'text-[var(--color-nominal)]'
                            : job.status === 'error'
                              ? 'text-[var(--color-danger)]'
                              : 'text-[var(--color-ink-secondary)]'
                        }
                      >
                        {job.status}
                      </span>
                      {job.status === 'downloading' && (
                        <button
                          type="button"
                          aria-label={`Cancel ${job.modelName}`}
                          onClick={() => cancelDownloadJob(job.id)}
                          className="text-[var(--color-ink-muted)] hover:text-[var(--color-danger)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="tabular-nums text-[11px] text-[var(--color-ink-muted)]">
                    {job.tag} · {job.downloadedGb.toFixed(1)} / {job.totalGb.toFixed(1)} GB
                  </div>
                  {job.error && <p className="text-[11px] text-[var(--color-danger)]">{job.error}</p>}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
