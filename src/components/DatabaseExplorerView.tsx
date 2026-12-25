import { useIdeStore } from '../stores/useIdeStore';

export function DatabaseExplorerView() {
  const settings = useIdeStore((s) => s.settings);
  const chatHistory = useIdeStore((s) => s.chatHistory);
  const agentHistory = useIdeStore((s) => s.agentHistory);
  const workspaces = useIdeStore((s) => s.workspaces);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain bg-[var(--color-canvas)] p-6 pb-12">
      <div className="space-y-1">
        <h1 className="font-[var(--font-display)] text-lg font-semibold text-[var(--color-ink-primary)]">
          Database Explorer
        </h1>
        <p className="text-xs text-[var(--color-ink-secondary)]">
          Inspect local OpenCode Studio persistence stored privately in <code className="font-mono">.opencode/store.json</code>. Zero cloud sync or external accounts.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="border-t border-[var(--color-border-hairline)] pt-3">
          <div className="text-xs text-[var(--color-ink-muted)]">Workspaces on disk</div>
          <div className="tabular-nums mt-1 font-mono text-xl font-semibold text-[var(--color-ink-primary)]">
            {workspaces.length}
          </div>
        </div>
        <div className="border-t border-[var(--color-border-hairline)] pt-3">
          <div className="text-xs text-[var(--color-ink-muted)]">Saved local chat messages</div>
          <div className="tabular-nums mt-1 font-mono text-xl font-semibold text-[var(--color-ink-primary)]">
            {chatHistory.length}
          </div>
        </div>
        <div className="border-t border-[var(--color-border-hairline)] pt-3">
          <div className="text-xs text-[var(--color-ink-muted)]">Agent execution log rows</div>
          <div className="tabular-nums mt-1 font-mono text-xl font-semibold text-[var(--color-ink-primary)]">
            {agentHistory.length}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
          Table: settings
        </h2>
        <div className="overflow-hidden rounded border border-[var(--color-border-hairline)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--color-border-hairline)] bg-[var(--color-surface)] text-[var(--color-ink-muted)]">
              <tr>
                <th className="px-3 py-2 font-medium">Key</th>
                <th className="px-3 py-2 font-medium">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-hairline)] font-mono">
              {Object.entries(settings).map(([k, v]) => (
                <tr key={k} className="hover:bg-[var(--color-surface)]">
                  <td className="px-3 py-1.5 text-[var(--color-ink-secondary)]">{k}</td>
                  <td className="px-3 py-1.5 text-[var(--color-ink-primary)]">{String(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
