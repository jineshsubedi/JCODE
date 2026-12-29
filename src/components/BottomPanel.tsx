import { useEffect, useState } from 'react';
import {
  Terminal,
  AlertTriangle,
  ScrollText,
  Bug,
  Bot,
  Download,
  X,
  ChevronUp,
  ChevronDown,
  Trash2,
  Square,
} from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { TerminalView } from './TerminalView';
import type { AiActivityEntry, BottomTabId } from '../types/ide';

const TABS: Array<{ id: BottomTabId; label: string; icon: typeof Terminal }> = [
  { id: 'terminal', label: 'Terminal', icon: Terminal },
  { id: 'problems', label: 'Problems', icon: AlertTriangle },
  { id: 'output', label: 'Output', icon: ScrollText },
  { id: 'debug-console', label: 'Command Log', icon: Bug },
  { id: 'ai-activity', label: 'AI Activity', icon: Bot },
  { id: 'downloads', label: 'Downloads', icon: Download },
];

type AiFilterId = 'all' | 'steps' | 'files' | 'errors';

const AI_KIND_STYLES: Record<AiActivityEntry['kind'], { label: string; color: string }> = {
  step: { label: 'STEP', color: 'text-[var(--color-accent)]' },
  stream: { label: 'STREAM', color: 'text-[var(--color-ink-muted)]' },
  file: { label: 'FILE', color: 'text-[var(--color-nominal)]' },
  info: { label: 'INFO', color: 'text-[var(--color-ink-secondary)]' },
  error: { label: 'ERR', color: 'text-[var(--color-danger)]' },
  done: { label: 'DONE', color: 'text-[var(--color-nominal)]' },
};

export function BottomPanel() {
  const open = useIdeStore((s) => s.bottomPanelOpen);
  const activeTab = useIdeStore((s) => s.bottomTab);
  const setBottomTab = useIdeStore((s) => s.setBottomTab);
  const toggleBottomPanel = useIdeStore((s) => s.toggleBottomPanel);
  const diagnostics = useIdeStore((s) => s.diagnostics);
  const outputLogs = useIdeStore((s) => s.outputLogs);
  const aiActivityLogs = useIdeStore((s) => s.aiActivityLogs);
  const aiRunState = useIdeStore((s) => s.aiRunState);
  const clearAiActivity = useIdeStore((s) => s.clearAiActivity);
  const stopAiGeneration = useIdeStore((s) => s.stopAiGeneration);
  const openFile = useIdeStore((s) => s.openFile);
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
  const [aiFilter, setAiFilter] = useState<AiFilterId>('all');
  const [streamExpanded, setStreamExpanded] = useState(true);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    if (!aiRunState.running) return;
    setNowTs(Date.now());
    const id = window.setInterval(() => setNowTs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [aiRunState.running]);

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

  const filteredAiLogs = aiActivityLogs.filter((entry) => {
    if (aiFilter === 'all') return true;
    if (aiFilter === 'steps') return entry.kind === 'step' || entry.kind === 'done' || entry.kind === 'stream';
    if (aiFilter === 'files') return entry.kind === 'file';
    if (aiFilter === 'errors') return entry.kind === 'error';
    return true;
  });

  const elapsedSeconds =
    aiRunState.running && aiRunState.startedAt
      ? Math.max(0, (nowTs - aiRunState.startedAt) / 1000).toFixed(1)
      : null;

  return (
    <section
      aria-label="Bottom workbench panel"
      className="flex h-52 shrink-0 flex-col border-t border-[var(--color-border-hairline)] bg-[var(--color-surface)]"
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
                  : t.id === 'ai-activity' && aiActivityLogs.length > 0
                    ? aiActivityLogs.length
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
                {t.id === 'ai-activity' && aiRunState.running && (
                  <span
                    aria-label="AI model running"
                    className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--color-accent)]"
                  />
                )}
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
          {activeTab === 'debug-console' && terminalHistory.length > 0 && (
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
          {activeTab === 'ai-activity' && aiActivityLogs.length > 0 && (
            <button
              type="button"
              title="Clear AI activity logs"
              aria-label="Clear AI activity"
              onClick={clearAiActivity}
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
        {activeTab === 'terminal' && <TerminalView />}

        {activeTab === 'debug-console' && (
          <div className="flex h-full flex-col">
            <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
              {terminalHistory.length === 0 ? (
                <div className="text-[var(--color-ink-muted)]">
                  {activeWorkspace
                    ? `Command log for ${activeWorkspacePath || activeWorkspace}. Commands the AI agent runs (and preset commands) appear here after you approve them; only allowlisted executables run: ls, node, npm, git, cat, grep, pwd. Use the Terminal tab for your own shell.`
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
          <div className="flex h-full flex-col">
            {/* Filter + Live Run Strip */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-2.5 py-1.5 font-sans">
              <div className="flex items-center gap-1">
                {(['all', 'steps', 'files', 'errors'] as AiFilterId[]).map((filterId) => {
                  const labels: Record<AiFilterId, string> = {
                    all: 'All',
                    steps: 'Steps',
                    files: 'Files',
                    errors: 'Errors',
                  };
                  const active = aiFilter === filterId;
                  return (
                    <button
                      key={filterId}
                      type="button"
                      onClick={() => setAiFilter(filterId)}
                      className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                          : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'
                      }`}
                    >
                      {labels[filterId]}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                {aiRunState.running ? (
                  <>
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--color-accent)]" />
                    <span className="truncate font-mono text-[var(--color-ink-primary)]">
                      {aiRunState.model ?? 'local-model'}
                    </span>
                    <span className="text-[var(--color-ink-secondary)]">{aiRunState.stage}</span>
                    <span className="tabular-nums font-mono text-[var(--color-ink-muted)]">
                      {elapsedSeconds}s · {aiRunState.tokenCount} tok
                    </span>
                    <button
                      type="button"
                      onClick={stopAiGeneration}
                      className="flex items-center gap-1 whitespace-nowrap rounded border border-[var(--color-danger)]/40 bg-[var(--color-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-danger)] hover:bg-[var(--color-hover)]"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      Stop
                    </button>
                  </>
                ) : (
                  <span className="text-[var(--color-ink-muted)]">Idle</span>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
              {/* Collapsible Live Stream Output */}
              {aiRunState.streamBuffer && (
                <div className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)]">
                  <button
                    type="button"
                    onClick={() => setStreamExpanded((v) => !v)}
                    className="flex w-full items-center justify-between px-2.5 py-1.5 text-left font-sans text-[11px] font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)]"
                  >
                    <span className="flex items-center gap-1.5">
                      {streamExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3 rotate-90" />}
                      Live Stream Output
                      <span className="tabular-nums font-mono text-[10px] text-[var(--color-ink-muted)]">
                        ({aiRunState.tokenCount} tok)
                      </span>
                    </span>
                    <span className="text-[10px] text-[var(--color-ink-muted)]">
                      {streamExpanded ? 'Hide' : 'Show'}
                    </span>
                  </button>
                  {streamExpanded && (
                    <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap break-words border-t border-[var(--color-border-hairline)] px-2.5 py-2 font-mono text-[11px] leading-relaxed text-[var(--color-ink-primary)]">
                      {aiRunState.streamBuffer}
                    </pre>
                  )}
                </div>
              )}

              {/* Structured Event Entries */}
              {filteredAiLogs.length === 0 ? (
                <p className="font-sans text-[var(--color-ink-muted)]">
                  {aiActivityLogs.length === 0
                    ? 'No AI activity recorded yet. Send a prompt in the AI Assistant to see live step logs, file actions, and streaming output.'
                    : 'No entries match the current filter.'}
                </p>
              ) : (
                <div className="space-y-1">
                  {filteredAiLogs.map((entry) => {
                    const style = AI_KIND_STYLES[entry.kind] ?? AI_KIND_STYLES.info;
                    const timeStr = entry.timestamp.includes('T')
                      ? entry.timestamp.slice(11, 19)
                      : entry.timestamp;
                    return (
                      <div
                        key={entry.id}
                        className="flex items-baseline gap-2 leading-relaxed hover:bg-[var(--color-surface)]/70"
                      >
                        <span className="tabular-nums shrink-0 text-[10px] text-[var(--color-ink-muted)]">
                          {timeStr}
                        </span>
                        <span className={`w-11 shrink-0 text-[10px] font-semibold ${style.color}`}>
                          {style.label}
                        </span>
                        <span className="min-w-0 flex-1 break-words text-[var(--color-ink-secondary)]">
                          {entry.message}
                          {entry.path && (
                            <button
                              type="button"
                              onClick={() => void openFile(entry.path!)}
                              className="ml-2 font-mono text-[11px] text-[var(--color-accent)] underline-offset-2 hover:underline"
                            >
                              {entry.path}
                            </button>
                          )}
                        </span>
                        {(entry.elapsedMs !== undefined || entry.tokens !== undefined) && (
                          <span className="tabular-nums shrink-0 text-[10px] text-[var(--color-ink-muted)]">
                            {entry.elapsedMs !== undefined ? `${(entry.elapsedMs / 1000).toFixed(1)}s` : ''}
                            {entry.elapsedMs !== undefined && entry.tokens !== undefined ? ' · ' : ''}
                            {entry.tokens !== undefined ? `${entry.tokens} tok` : ''}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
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
                    {job.status === 'downloading' && job.speedMbPs > 0 ? ` · ${job.speedMbPs.toFixed(1)} MB/s` : ''}
                  </div>
                  {job.status === 'downloading' && job.totalGb > 0 && (
                    <div
                      role="progressbar"
                      aria-label={`${job.modelName} download progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.min(100, Math.round((job.downloadedGb / job.totalGb) * 100))}
                      className="h-1 overflow-hidden rounded bg-[var(--color-elevated)]"
                    >
                      <div
                        className="h-full bg-[var(--color-accent)] transition-[width]"
                        style={{ width: `${Math.min(100, (job.downloadedGb / job.totalGb) * 100)}%` }}
                      />
                    </div>
                  )}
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
