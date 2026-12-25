import { useState } from 'react';
import { GitBranch, RefreshCw, Plus, Minus, FileDiff } from 'lucide-react';
import { api } from '../../services/api';
import { useIdeStore } from '../../stores/useIdeStore';

export function SourceControlSidebar() {
  const activeWorkspace = useIdeStore((s) => s.activeWorkspace);
  const gitStatus = useIdeStore((s) => s.gitStatus);
  const refreshGit = useIdeStore((s) => s.refreshGit);
  const openDiffTab = useIdeStore((s) => s.openDiffTab);
  const notify = useIdeStore((s) => s.notify);
  const [commitMessage, setCommitMessage] = useState('');
  const [committing, setCommitting] = useState(false);

  const handleViewDiff = async (filePath: string) => {
    try {
      const res = await api.getGitDiff(activeWorkspace, filePath);
      openDiffTab(filePath, res.diff, `Working copy: ${filePath}\n\n${res.diff}`, filePath);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load diff.', 'error');
    }
  };

  const handleCommit = async () => {
    if (!commitMessage.trim()) return;
    setCommitting(true);
    try {
      await api.commitGit(activeWorkspace, commitMessage.trim());
      setCommitMessage('');
      await refreshGit();
      notify('Committed staged changes locally.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Commit failed. Ensure changes are staged.', 'error');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-3 py-2">
        <span className="text-xs font-semibold tracking-wide text-[var(--color-ink-secondary)]">
          Source Control
        </span>
        <button
          type="button"
          aria-label="Refresh git status"
          onClick={() => void refreshGit()}
          className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {!gitStatus?.isRepo ? (
        <div className="space-y-3 p-3 text-xs text-[var(--color-ink-muted)]">
          <p>This workspace is not yet a local Git repository.</p>
          <button
            type="button"
            onClick={async () => {
              await api.initGit(activeWorkspace);
              await refreshGit();
              notify('Initialized local Git repository.', 'success');
            }}
            className="w-full rounded bg-[var(--color-accent)] px-3 py-1.5 font-medium text-white hover:bg-[var(--color-accent-hover)]"
          >
            Initialize Repository
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--color-border-hairline)] px-3 py-2 text-xs text-[var(--color-ink-secondary)]">
            <GitBranch className="h-3.5 w-3.5 text-[var(--color-accent)]" />
            <span className="font-mono">{gitStatus.branch}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-[var(--color-ink-muted)]">
              {gitStatus.changes.length} change{gitStatus.changes.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="space-y-2 border-b border-[var(--color-border-hairline)] p-2.5">
            <textarea
              rows={2}
              aria-label="Commit message"
              placeholder="Commit message..."
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              className="w-full resize-none rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-2 text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
            />
            <button
              type="button"
              disabled={!commitMessage.trim() || committing}
              onClick={() => void handleCommit()}
              className="w-full rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:opacity-40"
            >
              {committing ? 'Committing...' : 'Commit Staged'}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {gitStatus.changes.length === 0 ? (
              <p className="px-1.5 py-3 text-xs text-[var(--color-ink-muted)]">
                Working tree clean. Edit a file in the editor to inspect live diffs here.
              </p>
            ) : (
              <div className="space-y-0.5">
                {gitStatus.changes.map((ch) => (
                  <div
                    key={`${ch.path}-${ch.staged}`}
                    className="group flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs hover:bg-[var(--color-hover)]"
                  >
                    <button
                      type="button"
                      onClick={() => void handleViewDiff(ch.path)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[var(--color-ink-primary)]"
                    >
                      <FileDiff className="h-3.5 w-3.5 shrink-0 text-[var(--color-caution)]" />
                      <span className="truncate">{ch.path}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="text-[11px] text-[var(--color-ink-muted)]">
                        {ch.staged ? 'Staged' : ch.status}
                      </span>
                      <button
                        type="button"
                        aria-label={ch.staged ? `Unstage ${ch.path}` : `Stage ${ch.path}`}
                        onClick={async () => {
                          if (ch.staged) await api.unstageFile(activeWorkspace, ch.path);
                          else await api.stageFile(activeWorkspace, ch.path);
                          await refreshGit();
                        }}
                        className="rounded p-0.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-border-hairline)] hover:text-[var(--color-ink-primary)]"
                      >
                        {ch.staged ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
