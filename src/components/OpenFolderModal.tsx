import { useEffect, useState } from 'react';
import { Folder, FolderUp, Home, X, FolderOpen, Loader2 } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { api } from '../services/api';

export function OpenFolderModal() {
  const open = useIdeStore((s) => s.openFolderModalOpen);
  const setOpen = useIdeStore((s) => s.setOpenFolderModalOpen);
  const openLocalFolder = useIdeStore((s) => s.openLocalFolder);
  const workspacesRoot = useIdeStore((s) => s.workspacesRoot);

  const [pathInput, setPathInput] = useState('');
  const [currentPath, setCurrentPath] = useState('');
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [homePath, setHomePath] = useState('');
  const [directories, setDirectories] = useState<Array<{ name: string; path: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDir = async (target?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.browseDirs(target);
      setCurrentPath(res.currentPath);
      setPathInput(res.currentPath);
      setParentPath(res.parentPath);
      setHomePath(res.homePath);
      setDirectories(res.directories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadDir();
    }
  }, [open]);

  if (!open) return null;

  const handleConfirmOpen = async (targetPath: string) => {
    const trimmed = targetPath.trim();
    if (!trimmed) return;
    setOpening(true);
    setError(null);
    try {
      await openLocalFolder(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open local folder.');
    } finally {
      setOpening(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Open local folder"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-4 py-3">
          <div>
            <h2 className="font-[var(--font-display)] text-sm font-semibold text-[var(--color-ink-primary)]">
              Open Local Folder
            </h2>
            <p className="text-[11px] text-[var(--color-ink-muted)]">
              Add any existing project directory from your machine to the workspace.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close open folder dialog"
            onClick={() => setOpen(false)}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Manual path bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadDir(pathInput);
          }}
          className="flex items-center gap-2 border-b border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 py-2.5"
        >
          <button
            type="button"
            title="Home directory"
            aria-label="Go to home directory"
            onClick={() => void loadDir(homePath || '~')}
            className="rounded border border-[var(--color-border-hairline)] p-1.5 text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <Home className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Parent directory"
            aria-label="Go to parent directory"
            disabled={!parentPath}
            onClick={() => parentPath && void loadDir(parentPath)}
            className="rounded border border-[var(--color-border-hairline)] p-1.5 text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)] disabled:opacity-40"
          >
            <FolderUp className="h-3.5 w-3.5" />
          </button>
          <input
            type="text"
            aria-label="Local folder path"
            placeholder="/home/user/projects/my-app or ~/projects/my-app"
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            className="min-w-0 flex-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
          />
          <button
            type="submit"
            className="shrink-0 rounded border border-[var(--color-border-hairline)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
          >
            Browse
          </button>
        </form>

        {error && (
          <div className="border-b border-[var(--color-danger)]/30 bg-[var(--color-canvas)] px-4 py-2 text-xs text-[var(--color-danger)]">
            {error}
          </div>
        )}

        {/* Subdirectory list */}
        <div className="min-h-[240px] flex-1 overflow-y-auto bg-[var(--color-canvas)] p-2">
          {loading ? (
            <div className="flex h-40 items-center justify-center gap-2 text-xs text-[var(--color-ink-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Reading folders...
            </div>
          ) : directories.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-xs text-[var(--color-ink-muted)]">
              No subdirectories found in this folder. Click Open This Folder below to add it.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
              {directories.map((dir) => (
                <button
                  key={dir.path}
                  type="button"
                  onClick={() => void loadDir(dir.path)}
                  className="flex items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[var(--color-ink-secondary)] hover:bg-[var(--color-elevated)] hover:text-[var(--color-ink-primary)]"
                >
                  <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]" />
                  <span className="truncate">{dir.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-4 py-3">
          <span className="max-w-[360px] truncate font-mono text-[11px] text-[var(--color-ink-muted)]" title={workspacesRoot}>
            {currentPath || workspacesRoot}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded border border-[var(--color-border-hairline)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={opening || !pathInput.trim()}
              onClick={() => void handleConfirmOpen(pathInput)}
              className="flex items-center gap-1.5 rounded bg-[var(--color-accent)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {opening ? 'Opening...' : 'Open This Folder'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
