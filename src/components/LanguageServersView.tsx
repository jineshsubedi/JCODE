import { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, Download, Loader2, RefreshCw } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { useLspStore, type LspServerInfo } from '../lib/lsp/useLspStore';
import { refreshAfterInstall, syncLspWorkspace } from '../lib/lsp/manager';

function statusOf(server: LspServerInfo, session: { state: string; message?: string } | undefined) {
  if (server.installing) return { label: 'Installing…', tone: 'muted' as const };
  if (server.status === 'not-installed') return { label: 'Not installed', tone: 'muted' as const };
  if (session?.state === 'ready') return { label: 'Running', tone: 'ok' as const };
  if (session?.state === 'starting') return { label: 'Starting…', tone: 'muted' as const };
  if (session?.state === 'error') return { label: 'Stopped', tone: 'warn' as const };
  return { label: server.source === 'app' ? 'Installed (starts when you open a file)' : 'Found on your PATH (starts when you open a file)', tone: 'ok' as const };
}

export function LanguageServersView() {
  const workspace = useIdeStore((s) => s.activeWorkspace);
  const servers = useLspStore((s) => s.servers);
  const sessions = useLspStore((s) => s.sessions);
  const installError = useLspStore((s) => s.installError);
  const install = useLspStore((s) => s.install);
  const needsReload = useLspStore((s) => s.needsReload);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    void syncLspWorkspace(workspace || null);
  }, [workspace]);

  return (
    <div className="h-full overflow-y-auto bg-[var(--color-canvas)] p-6 font-sans">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-[var(--font-display)] text-2xl font-semibold text-[var(--color-ink-primary)]">Language Servers</h1>
            <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
              Completion, hover, go-to-definition and error checking for each language. Servers run on your machine; nothing is sent anywhere.
            </p>
          </div>
          <button
            type="button"
            aria-label="Refresh language servers"
            onClick={() => void refreshAfterInstall()}
            className="rounded p-2 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {needsReload && (
          <div role="status" className="mt-6 flex items-center justify-between gap-4 rounded border border-[var(--color-caution)]/40 bg-[var(--color-surface)] p-4 text-sm text-[var(--color-ink-primary)]">
            <span>The TypeScript language server is installed. Save your open files, then reload the editor once to switch from the built-in checker to it. Unsaved changes are lost on reload.</span>
            <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]">
              Reload
            </button>
          </div>
        )}

        {!workspace && (
          <p className="mt-6 rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-4 text-sm text-[var(--color-ink-secondary)]">
            Open a project folder to see which language servers are available for it.
          </p>
        )}

        <ul className="mt-6 space-y-3">
          {servers.map((server) => {
            const st = statusOf(server, sessions[server.id]);
            const err = installError[server.id];
            return (
              <li key={server.id} className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--color-ink-primary)]">{server.name}</div>
                    <div className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{server.languages.join(', ')}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`flex items-center gap-1.5 text-xs ${
                        st.tone === 'ok' ? 'text-[var(--color-nominal)]' : st.tone === 'warn' ? 'text-[var(--color-caution)]' : 'text-[var(--color-ink-muted)]'
                      }`}
                    >
                      {st.tone === 'ok' ? <CheckCircle2 className="h-3.5 w-3.5" /> : server.installing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CircleAlert className="h-3.5 w-3.5" />}
                      {st.label}
                    </span>
                    {server.status === 'not-installed' && server.installable && !server.installing && confirming !== server.id && (
                      <button
                        type="button"
                        onClick={() => setConfirming(server.id)}
                        className="flex items-center gap-1.5 rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
                      >
                        <Download className="h-3.5 w-3.5" /> Install
                      </button>
                    )}
                  </div>
                </div>

                {confirming === server.id && (
                  <div role="alertdialog" aria-label={`Confirm ${server.name} download`} className="mt-3 rounded border border-[var(--color-caution)]/40 bg-[var(--color-elevated)] p-3 text-xs">
                    <p className="text-[var(--color-ink-primary)]">
                      Download {server.packages.map((p) => `${p.name} ${p.version}`).join(' and ')} from registry.npmjs.org? Files are checked against
                      built-in checksums before anything is installed.
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => setConfirming(null)} className="rounded border border-[var(--color-border-hairline)] px-3 py-1 text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)]">
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirming(null);
                          void install(server.id).then(() => refreshAfterInstall());
                        }}
                        className="rounded bg-[var(--color-accent)] px-3 py-1 font-medium text-white hover:bg-[var(--color-accent-hover)]"
                      >
                        Confirm Download
                      </button>
                    </div>
                  </div>
                )}

                {server.status === 'not-installed' && !server.installable && (
                  <p className="mt-3 text-xs text-[var(--color-ink-secondary)]">
                    Install it yourself, then reopen a file: <code className="rounded bg-[var(--color-elevated)] px-1.5 py-0.5 font-mono">{server.hint}</code>
                  </p>
                )}
                {sessions[server.id]?.state === 'error' && sessions[server.id]?.message && (
                  <p className="mt-3 text-xs text-[var(--color-caution)]">{sessions[server.id].message}</p>
                )}
                {err && <p className="mt-3 text-xs text-[var(--color-danger)]">{err}</p>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
