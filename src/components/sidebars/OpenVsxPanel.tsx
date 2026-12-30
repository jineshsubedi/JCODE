import { useState } from 'react';
import { CheckCircle2, Download, Loader2, Palette, Search, Trash2 } from 'lucide-react';
import type { InstalledExt, VsxSearchHit } from '../../../shared/vsxTypes';
import { useVsxStore } from '../../stores/useVsxStore';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function summary(e: InstalledExt): string {
  const parts = [
    e.themes.length && plural(e.themes.length, 'theme'),
    e.languages.length && plural(e.languages.length, 'language'),
    e.grammars.length && plural(e.grammars.length, 'grammar'),
    e.snippets.length && plural(e.snippets.length, 'snippet set'),
  ].filter(Boolean);
  return parts.join(' · ');
}

export function OpenVsxPanel() {
  const { hits, searching, searched, searchError, installed, installing, actionError, themes, warnings, selectedTheme } = useVsxStore();
  const { search, install, uninstall, selectTheme, setQuery } = useVsxStore.getState();
  const query = useVsxStore((s) => s.query);
  const [confirming, setConfirming] = useState<string | null>(null);
  const installedIds = new Set(installed.map((e) => e.id));

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const q = query.trim();
    if (q) void search(q);
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <form onSubmit={submit} className="space-y-1.5 border-b border-[var(--color-border-hairline)] p-2.5">
        <div className="flex gap-1.5">
          <input
            type="search"
            aria-label="Search Open VSX"
            placeholder="Search themes, languages, snippets…"
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
          />
          <button
            type="submit"
            aria-label="Run search"
            disabled={searching || !query.trim()}
            className="rounded bg-[var(--color-accent)] px-2.5 text-white disabled:opacity-50"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          </button>
        </div>
        <p className="text-[10px] leading-snug text-[var(--color-ink-muted)]">
          Searching sends only your search words to open-vsx.org. Only themes, syntax grammars, snippets and language settings are installed; nothing from an extension is ever run.
        </p>
      </form>

      {(searchError || actionError) && (
        <p role="alert" className="m-2.5 rounded border border-[var(--color-danger)]/40 p-2 text-[11px] text-[var(--color-danger)]">
          {searchError ?? actionError}
        </p>
      )}

      {installed.length > 0 && (
        <section aria-label="Installed from Open VSX" className="border-b border-[var(--color-border-hairline)] p-2.5">
          <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">Installed</h3>
          <ul className="space-y-2">
            {installed.map((e) => (
              <li key={e.id} className="rounded border border-[var(--color-border-hairline)] p-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[var(--color-ink-primary)]">{e.name}</div>
                    <div className="truncate text-[10px] text-[var(--color-ink-muted)]">{e.id} · {e.version}</div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Uninstall ${e.name}`}
                    onClick={() => void uninstall(e.id)}
                    className="shrink-0 rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1 text-[10px] text-[var(--color-ink-secondary)]">{summary(e)}</div>
                {e.hasCode && (
                  <div className="mt-1 text-[10px] text-[var(--color-caution)]">Its code-based features are not available here; only the parts above work.</div>
                )}
                {themes.filter((t) => t.extId === e.id).map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => selectTheme(selectedTheme === t.name ? null : t.name)}
                    className="mt-1.5 flex w-full items-center gap-1.5 rounded border border-[var(--color-border-hairline)] px-2 py-1 text-left hover:bg-[var(--color-hover)]"
                  >
                    <Palette className="h-3 w-3 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{t.label}</span>
                    <span className="text-[10px] text-[var(--color-accent)]">{selectedTheme === t.name ? 'In use · click to reset' : 'Use for editor'}</span>
                  </button>
                ))}
              </li>
            ))}
          </ul>
          {warnings.length > 0 && (
            <details className="mt-2 text-[10px] text-[var(--color-ink-muted)]">
              <summary className="cursor-pointer">{plural(warnings.length, 'note')} about installed extensions</summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </details>
          )}
          <p className="mt-2 text-[10px] text-[var(--color-ink-muted)]">Extension themes style the editor area; the rest of the app keeps its own light/dark look.</p>
        </section>
      )}

      <section aria-label="Search results" className="p-2.5">
        {searched && !searching && hits.length === 0 && !searchError && (
          <p className="text-center text-xs text-[var(--color-ink-muted)]">Nothing found on Open VSX for that.</p>
        )}
        <ul className="space-y-2">
          {hits.map((h: VsxSearchHit) => (
            <li key={h.id} className="rounded border border-[var(--color-border-hairline)] p-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium text-[var(--color-ink-primary)]">{h.displayName}</div>
                  <div className="truncate text-[10px] text-[var(--color-ink-muted)]">{h.id} · {h.version} · {h.downloads.toLocaleString()} downloads</div>
                </div>
                {installedIds.has(h.id) ? (
                  <span className="flex shrink-0 items-center gap-1 text-[10px] text-[var(--color-nominal)]"><CheckCircle2 className="h-3 w-3" /> Installed</span>
                ) : installing[h.id] ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-label="Installing" />
                ) : confirming !== h.id ? (
                  <button
                    type="button"
                    onClick={() => setConfirming(h.id)}
                    className="flex shrink-0 items-center gap-1 rounded bg-[var(--color-accent)] px-2 py-1 text-[11px] font-medium text-white"
                  >
                    <Download className="h-3 w-3" /> Install
                  </button>
                ) : null}
              </div>
              {h.description && <p className="mt-1 line-clamp-2 text-[11px] text-[var(--color-ink-secondary)]">{h.description}</p>}
              {confirming === h.id && (
                <div role="alertdialog" aria-label={`Confirm install of ${h.displayName}`} className="mt-2 rounded border border-[var(--color-caution)]/40 bg-[var(--color-elevated)] p-2 text-[11px]">
                  <p className="text-[var(--color-ink-primary)]">
                    Download {h.displayName} {h.version} from open-vsx.org? Its checksum is verified, and only its themes, grammars, snippets and language settings are kept.
                  </p>
                  <div className="mt-1.5 flex gap-1.5">
                    <button type="button" onClick={() => setConfirming(null)} className="rounded border border-[var(--color-border-hairline)] px-2 py-1 hover:bg-[var(--color-hover)]">Cancel</button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirming(null);
                        void install(h);
                      }}
                      className="rounded bg-[var(--color-accent)] px-2 py-1 font-medium text-white"
                    >
                      Confirm Download
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
