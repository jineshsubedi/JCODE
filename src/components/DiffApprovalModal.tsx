import { DiffEditor } from '@monaco-editor/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { getLanguageFromPath } from '../lib/language';

export function DiffApprovalModal() {
  const pending = useIdeStore((s) => s.pendingDiff);
  const diffQueue = useIdeStore((s) => s.diffQueue);
  const settings = useIdeStore((s) => s.settings);
  const applyPendingDiff = useIdeStore((s) => s.applyPendingDiff);
  const rejectPendingDiff = useIdeStore((s) => s.rejectPendingDiff);
  const approveAllDiffs = useIdeStore((s) => s.approveAllDiffs);
  const cyclePendingDiff = useIdeStore((s) => s.cyclePendingDiff);

  if (!pending) return null;

  const queueIdx = diffQueue.findIndex(
    (d) => (pending.id && d.id === pending.id) || d.path === pending.path
  );
  const displayIdx = queueIdx >= 0 ? queueIdx + 1 : 1;
  const totalQueued = Math.max(diffQueue.length, 1);
  const isNewFile = pending.action === 'create' || pending.original === '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="diff-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
    >
      <div className="flex h-[80vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--color-border-hairline)] px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="diff-modal-title"
                className="truncate text-sm font-semibold text-[var(--color-ink-primary)]"
              >
                {pending.title}
              </h2>
              <span
                className={`shrink-0 text-[11px] font-medium ${
                  isNewFile ? 'text-[var(--color-nominal)]' : 'text-[var(--color-accent)]'
                }`}
              >
                {isNewFile ? 'New file' : 'Modify'}
              </span>
              {totalQueued > 1 && (
                <span className="tabular-nums shrink-0 font-mono text-[11px] text-[var(--color-ink-muted)]">
                  {displayIdx} of {totalQueued}
                </span>
              )}
            </div>
            <p className="truncate font-mono text-[11px] text-[var(--color-ink-muted)]">
              {pending.path}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {totalQueued > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous pending diff"
                  onClick={() => cyclePendingDiff(-1)}
                  className="rounded border border-[var(--color-border-hairline)] p-1 text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next pending diff"
                  onClick={() => cyclePendingDiff(1)}
                  className="rounded border border-[var(--color-border-hairline)] p-1 text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
            <button
              type="button"
              aria-label="Reject diff"
              onClick={() => void rejectPendingDiff()}
              className="ml-1 rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1">
          <DiffEditor
            height="100%"
            language={getLanguageFromPath(pending.path)}
            original={pending.original}
            modified={pending.modified}
            theme={settings.theme === 'dark' ? 'vs-dark' : 'vs'}
            options={{
              readOnly: true,
              fontSize: settings.fontSize,
              fontFamily: 'JetBrains Mono, ui-monospace, monospace',
              renderSideBySide: true,
              minimap: { enabled: false },
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border-hairline)] px-4 py-3">
          <span className="text-[11px] text-[var(--color-ink-muted)]">
            {totalQueued > 1
              ? `${totalQueued} file changes awaiting review`
              : 'Review before writing to your workspace'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void rejectPendingDiff()}
              className="whitespace-nowrap rounded border border-[var(--color-border-hairline)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
            >
              Reject Changes
            </button>
            {totalQueued > 1 && (
              <button
                type="button"
                onClick={() => void approveAllDiffs()}
                className="whitespace-nowrap rounded border border-[var(--color-accent)]/40 bg-[var(--color-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
              >
                Approve All ({totalQueued})
              </button>
            )}
            <button
              type="button"
              onClick={() => void applyPendingDiff()}
              className="whitespace-nowrap rounded bg-[var(--color-accent)] px-4 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
            >
              {isNewFile ? 'Create File' : 'Approve and Apply'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
