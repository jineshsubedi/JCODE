import { useState } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import { api } from '../../services/api';
import { useIdeStore } from '../../stores/useIdeStore';

export function SearchSidebar() {
  const activeWorkspace = useIdeStore((s) => s.activeWorkspace);
  const openFile = useIdeStore((s) => s.openFile);
  const [query, setQuery] = useState('');
  const [regex, setRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [results, setResults] = useState<Array<{ path: string; line: number; text: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async () => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchFiles(activeWorkspace, query, regex, caseSensitive);
      setResults(res.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--color-border-hairline)] px-3 py-2 text-xs font-semibold tracking-wide text-[var(--color-ink-secondary)]">
        Search
      </div>
      <div className="space-y-2 border-b border-[var(--color-border-hairline)] p-2.5">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-muted)]" />
          <input
            type="search"
            aria-label="Search workspace files"
            placeholder="Search across workspace..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void runSearch();
            }}
            className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] py-1.5 pl-7 pr-2 text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[var(--color-ink-muted)]">
            <label className="flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
                className="accent-[#5b8def]"
              />
              Aa
            </label>
            <label className="flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={regex}
                onChange={(e) => setRegex(e.target.checked)}
                className="accent-[#5b8def]"
              />
              Regex
            </label>
          </div>
          <button
            type="button"
            onClick={() => void runSearch()}
            className="rounded bg-[var(--color-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
          >
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>
        {error && <p className="text-xs text-[var(--color-danger)]">{error}</p>}
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {results.length === 0 ? (
          <p className="px-1.5 py-3 text-xs text-[var(--color-ink-muted)]">
            {query.trim() ? 'Press Search or Enter to inspect matches.' : 'Find text or patterns across your workspace files.'}
          </p>
        ) : (
          <div className="space-y-1">
            <div className="tabular-nums px-1.5 pb-1 text-[11px] text-[var(--color-ink-muted)]">
              {results.length} match{results.length === 1 ? '' : 'es'}
            </div>
            {results.map((hit, idx) => (
              <button
                key={`${hit.path}:${hit.line}:${idx}`}
                type="button"
                onClick={() => void openFile(hit.path)}
                className="w-full rounded px-2 py-1.5 text-left hover:bg-[var(--color-hover)]"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-ink-primary)]">
                  <span className="truncate">{hit.path}</span>
                  <span className="tabular-nums shrink-0 font-mono text-[11px] text-[var(--color-ink-muted)]">
                    :{hit.line}
                  </span>
                </div>
                <div className="truncate font-mono text-[11px] text-[var(--color-ink-muted)]">
                  {hit.text}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
