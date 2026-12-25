import { useMemo, useState } from 'react';
import { FileCode2, CornerDownLeft, Hash } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import type { FileNode } from '../types/ide';

function flattenFiles(nodes: FileNode[], acc: string[] = []): string[] {
  for (const node of nodes) {
    if (node.type === 'file') acc.push(node.path);
    else if (node.children) flattenFiles(node.children, acc);
  }
  return acc;
}

export function QuickOpenModal() {
  const open = useIdeStore((s) => s.quickOpenOpen);
  const setOpen = useIdeStore((s) => s.setQuickOpenOpen);
  const fileTree = useIdeStore((s) => s.fileTree);
  const recentFiles = useIdeStore((s) => s.recentFiles);
  const openFile = useIdeStore((s) => s.openFile);
  const goToLine = useIdeStore((s) => s.goToLine);
  const activeTabPath = useIdeStore(
    (s) => s.tabs.find((t) => t.id === s.activeTabId)?.path ?? null
  );

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const allFiles = useMemo(() => flattenFiles(fileTree), [fileTree]);

  const isGoToLine = query.trim().startsWith(':');
  const lineNumber = isGoToLine ? Number(query.trim().slice(1)) : NaN;

  const matches = useMemo(() => {
    if (isGoToLine) return [];
    const q = query.trim().toLowerCase();
    const recentRank = new Map(recentFiles.map((p, i) => [p, i]));
    const filtered = q
      ? allFiles.filter((p) => {
          const lower = p.toLowerCase();
          if (lower.includes(q)) return true;
          // Subsequence fuzzy match
          let qi = 0;
          for (let i = 0; i < lower.length && qi < q.length; i += 1) {
            if (lower[i] === q[qi]) qi += 1;
          }
          return qi === q.length;
        })
      : allFiles;
    return filtered
      .sort((a, b) => {
        const ra = recentRank.get(a) ?? 9999;
        const rb = recentRank.get(b) ?? 9999;
        if (ra !== rb) return ra - rb;
        return a.localeCompare(b);
      })
      .slice(0, 40);
  }, [allFiles, isGoToLine, query, recentFiles]);

  if (!open) return null;

  const close = () => {
    setOpen(false);
    setQuery('');
    setSelectedIndex(0);
  };

  const confirm = async (index = selectedIndex) => {
    if (isGoToLine && Number.isFinite(lineNumber) && lineNumber >= 1) {
      await goToLine(lineNumber);
      close();
      return;
    }
    const target = matches[index];
    if (target) {
      await openFile(target);
      close();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick open file"
      onClick={close}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-20"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl"
      >
        <div className="relative border-b border-[var(--color-border-hairline)]">
          {isGoToLine ? (
            <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-accent)]" />
          ) : (
            <FileCode2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
          )}
          <input
            autoFocus
            type="text"
            aria-label="Quick open file or go to line"
            placeholder="Search files by name (or type :42 to jump to line)..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                close();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(Math.max(0, matches.length - 1), i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                void confirm();
              }
            }}
            className="w-full bg-transparent py-3 pl-10 pr-4 text-sm text-[var(--color-ink-primary)] outline-none"
          />
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5">
          {isGoToLine ? (
            <button
              type="button"
              disabled={!Number.isFinite(lineNumber) || lineNumber < 1}
              onClick={() => void confirm()}
              className="flex w-full items-center justify-between rounded bg-[var(--color-elevated)] px-3 py-2 text-left text-xs text-[var(--color-ink-primary)] disabled:opacity-50"
            >
              <span>
                {Number.isFinite(lineNumber) && lineNumber >= 1
                  ? `Jump to line ${Math.floor(lineNumber)} in ${activeTabPath ?? 'active file'}`
                  : 'Enter a line number (e.g. :42)'}
              </span>
              <CornerDownLeft className="h-3.5 w-3.5 text-[var(--color-ink-muted)]" />
            </button>
          ) : matches.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-[var(--color-ink-muted)]">
              {allFiles.length === 0
                ? 'Open a local folder first to search files.'
                : 'No matching files in workspace.'}
            </div>
          ) : (
            matches.map((filePath, idx) => {
              const name = filePath.split('/').pop() ?? filePath;
              const dir = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/')) : '';
              return (
                <button
                  key={filePath}
                  type="button"
                  onClick={() => void confirm(idx)}
                  className={`flex w-full items-center justify-between gap-3 rounded px-3 py-2 text-left text-xs ${
                    idx === selectedIndex
                      ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                      : 'text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]" />
                    <span className="truncate font-medium">{name}</span>
                    {dir && <span className="truncate text-[11px] text-[var(--color-ink-muted)]">{dir}</span>}
                  </div>
                  {recentFiles.includes(filePath) && (
                    <span className="shrink-0 text-[10px] text-[var(--color-ink-muted)]">recent</span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
