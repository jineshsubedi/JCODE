import { DiffEditor } from '@monaco-editor/react';
import { X } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { getLanguageFromPath } from '../lib/language';

export function DiffApprovalModal() {
  const pending = useIdeStore((s) => s.pendingDiff);
  const settings = useIdeStore((s) => s.settings);
  const setPendingDiff = useIdeStore((s) => s.setPendingDiff);
  const applyPendingDiff = useIdeStore((s) => s.applyPendingDiff);
  const recordAgentAction = useIdeStore((s) => s.recordAgentAction);

  if (!pending) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="diff-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
    >
      <div className="flex h-[80vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-4 py-3">
          <div>
            <h2 id="diff-modal-title" className="text-sm font-semibold text-[var(--color-ink-primary)]">
              {pending.title}
            </h2>
            <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{pending.path}</p>
          </div>
          <button
            type="button"
            aria-label="Reject diff"
            onClick={() => {
              void recordAgentAction({ tool: 'edit_file', summary: `Rejected diff on ${pending.path}`, status: 'rejected' });
              setPendingDiff(null);
            }}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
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

        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border-hairline)] px-4 py-3">
          <button
            type="button"
            onClick={() => {
              void recordAgentAction({ tool: 'edit_file', summary: `Rejected diff on ${pending.path}`, status: 'rejected' });
              setPendingDiff(null);
            }}
            className="rounded border border-[var(--color-border-hairline)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            Reject Changes
          </button>
          <button
            type="button"
            onClick={() => void applyPendingDiff()}
            className="rounded bg-[var(--color-accent)] px-4 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
          >
            Approve and Apply
          </button>
        </div>
      </div>
    </div>
  );
}
