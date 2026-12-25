import { useState, type DragEvent } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus,
  FolderPlus,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Trash2,
  Pencil,
  RefreshCw,
  Plus,
} from 'lucide-react';
import { useIdeStore } from '../../stores/useIdeStore';
import type { FileNode } from '../../types/ide';

function getFileIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.json')) return <FileJson className="h-3.5 w-3.5 shrink-0 text-[#e0a44a]" />;
  if (lower.endsWith('.md') || lower.endsWith('.txt'))
    return <FileText className="h-3.5 w-3.5 shrink-0 text-[#98a2b3]" />;
  return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#5b8def]" />;
}

export function ExplorerSidebar() {
  const workspaces = useIdeStore((s) => s.workspaces);
  const activeWorkspace = useIdeStore((s) => s.activeWorkspace);
  const fileTree = useIdeStore((s) => s.fileTree);
  const expandedFolders = useIdeStore((s) => s.expandedFolders);
  const activeTabPath = useIdeStore(
    (s) => s.tabs.find((t) => t.id === s.activeTabId)?.path ?? null
  );
  const toggleFolder = useIdeStore((s) => s.toggleFolder);
  const openFile = useIdeStore((s) => s.openFile);
  const createEntry = useIdeStore((s) => s.createEntry);
  const renameEntry = useIdeStore((s) => s.renameEntry);
  const deleteEntry = useIdeStore((s) => s.deleteEntry);
  const refreshTree = useIdeStore((s) => s.refreshTree);
  const switchWorkspace = useIdeStore((s) => s.switchWorkspace);
  const createWorkspace = useIdeStore((s) => s.createWorkspace);
  const notify = useIdeStore((s) => s.notify);

  const [filter, setFilter] = useState('');
  const [creating, setCreating] = useState<{ type: 'file' | 'folder'; parent: string } | null>(null);
  const [newName, setNewName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [newWsOpen, setNewWsOpen] = useState(false);
  const [wsName, setWsName] = useState('');
  const [wsTemplate, setWsTemplate] = useState<'typescript' | 'python' | 'empty'>('typescript');
  const [dragPath, setDragPath] = useState<string | null>(null);

  const handleCreateSubmit = async () => {
    if (!creating || !newName.trim()) {
      setCreating(null);
      return;
    }
    const target = creating.parent ? `${creating.parent}/${newName.trim()}` : newName.trim();
    try {
      await createEntry(target, creating.type);
      setNewName('');
      setCreating(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create item.', 'error');
    }
  };

  const handleRenameSubmit = async () => {
    if (!renamingPath || !renameValue.trim()) {
      setRenamingPath(null);
      return;
    }
    const parts = renamingPath.split('/');
    parts[parts.length - 1] = renameValue.trim();
    const nextPath = parts.join('/');
    if (nextPath !== renamingPath) {
      try {
        await renameEntry(renamingPath, nextPath);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not rename item.', 'error');
      }
    }
    setRenamingPath(null);
  };

  const handleDropOnFolder = async (folderPath: string, e: DragEvent) => {
    e.preventDefault();
    if (!dragPath || dragPath === folderPath || dragPath.startsWith(`${folderPath}/`)) return;
    const baseName = dragPath.split('/').pop() ?? dragPath;
    const dest = folderPath ? `${folderPath}/${baseName}` : baseName;
    if (dest === dragPath) return;
    try {
      await renameEntry(dragPath, dest);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Move failed.', 'error');
    } finally {
      setDragPath(null);
    }
  };

  const matchesFilter = (node: FileNode): boolean => {
    if (!filter.trim()) return true;
    const q = filter.toLowerCase();
    if (node.name.toLowerCase().includes(q)) return true;
    if (node.children) return node.children.some(matchesFilter);
    return false;
  };

  const renderNodes = (nodes: FileNode[], depth = 0) =>
    nodes.filter(matchesFilter).map((node) => {
      const isExpanded = Boolean(expandedFolders[node.path] || filter.trim());
      const isSelected = activeTabPath === node.path;
      const isRenaming = renamingPath === node.path;

      return (
        <div key={node.path}>
          <div
            draggable
            onDragStart={() => setDragPath(node.path)}
            onDragOver={(e) => {
              if (node.type === 'folder') e.preventDefault();
            }}
            onDrop={(e) => {
              if (node.type === 'folder') void handleDropOnFolder(node.path, e);
            }}
            className={`group flex h-7 items-center gap-1 pr-2 text-[13px] transition-colors ${
              isSelected
                ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                : 'text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]'
            }`}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
          >
            {isRenaming ? (
              <input
                autoFocus
                aria-label={`Rename ${node.name}`}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={() => void handleRenameSubmit()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleRenameSubmit();
                  if (e.key === 'Escape') setRenamingPath(null);
                }}
                className="w-full rounded border border-[var(--color-accent)] bg-[var(--color-canvas)] px-1.5 py-0.5 text-xs text-[var(--color-ink-primary)] outline-none"
              />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (node.type === 'folder') toggleFolder(node.path);
                    else void openFile(node.path);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  {node.type === 'folder' ? (
                    <>
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                      )}
                      {isExpanded ? (
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#98a2b3]" />
                      ) : (
                        <Folder className="h-3.5 w-3.5 shrink-0 text-[#98a2b3]" />
                      )}
                    </>
                  ) : (
                    <>
                      <span className="w-3.5 shrink-0" />
                      {getFileIcon(node.name)}
                    </>
                  )}
                  <span className="truncate">{node.name}</span>
                </button>
                <div className="hidden items-center gap-0.5 group-hover:flex">
                  <button
                    type="button"
                    aria-label={`Rename ${node.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenamingPath(node.path);
                      setRenameValue(node.name);
                    }}
                    className="rounded p-0.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-border-hairline)] hover:text-[var(--color-ink-primary)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${node.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteEntry(node.path);
                    }}
                    className="rounded p-0.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-border-hairline)] hover:text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </>
            )}
          </div>
          {node.type === 'folder' && isExpanded && node.children && (
            <div>{renderNodes(node.children, depth + 1)}</div>
          )}
        </div>
      );
    });

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-3 py-2">
        <span className="text-xs font-semibold tracking-wide text-[var(--color-ink-secondary)]">
          Explorer
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="New file"
            aria-label="New file"
            onClick={() => {
              setCreating({ type: 'file', parent: '' });
              setNewName('');
            }}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <FilePlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="New folder"
            aria-label="New folder"
            onClick={() => {
              setCreating({ type: 'folder', parent: '' });
              setNewName('');
            }}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Refresh explorer"
            aria-label="Refresh explorer"
            onClick={() => void refreshTree()}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Workspace selector */}
      <div className="flex items-center gap-1.5 border-b border-[var(--color-border-hairline)] px-2.5 py-2">
        <select
          aria-label="Active workspace"
          value={activeWorkspace}
          onChange={(e) => void switchWorkspace(e.target.value)}
          className="min-w-0 flex-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1 text-xs text-[var(--color-ink-primary)] outline-none"
        >
          {workspaces.map((ws) => (
            <option key={ws.id} value={ws.id}>
              {ws.id} ({ws.fileCount})
            </option>
          ))}
        </select>
        <button
          type="button"
          title="New workspace"
          aria-label="New workspace"
          onClick={() => setNewWsOpen((v) => !v)}
          className="rounded border border-[var(--color-border-hairline)] p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {newWsOpen && (
        <div className="space-y-2 border-b border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-2.5">
          <input
            aria-label="New workspace name"
            placeholder="my-local-project"
            value={wsName}
            onChange={(e) => setWsName(e.target.value)}
            className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-ink-primary)] outline-none"
          />
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Project template"
              value={wsTemplate}
              onChange={(e) => setWsTemplate(e.target.value as 'typescript' | 'python' | 'empty')}
              className="flex-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-ink-primary)] outline-none"
            >
              <option value="typescript">TypeScript</option>
              <option value="python">Python</option>
              <option value="empty">Empty</option>
            </select>
            <button
              type="button"
              onClick={async () => {
                if (!wsName.trim()) return;
                try {
                  await createWorkspace(wsName.trim(), wsTemplate);
                  setWsName('');
                  setNewWsOpen(false);
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Workspace error.', 'error');
                }
              }}
              className="whitespace-nowrap rounded bg-[var(--color-accent)] px-2.5 py-1 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
            >
              Create
            </button>
          </div>
        </div>
      )}

      {/* Quick file filter */}
      <div className="px-2.5 py-2">
        <input
          type="search"
          aria-label="Filter files"
          placeholder="Filter files..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2.5 py-1 text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] outline-none focus:border-[var(--color-accent)]"
        />
      </div>

      {/* Inline create input */}
      {creating && (
        <div className="px-2.5 pb-2">
          <input
            autoFocus
            aria-label={creating.type === 'file' ? 'New file path' : 'New folder path'}
            placeholder={creating.type === 'file' ? 'src/utils/helper.ts' : 'src/utils'}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleCreateSubmit();
              if (e.key === 'Escape') setCreating(null);
            }}
            onBlur={() => void handleCreateSubmit()}
            className="w-full rounded border border-[var(--color-accent)] bg-[var(--color-canvas)] px-2 py-1 text-xs text-[var(--color-ink-primary)] outline-none"
          />
        </div>
      )}

      <div
        className="flex-1 overflow-y-auto pb-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => void handleDropOnFolder('', e)}
      >
        {fileTree.length === 0 ? (
          <p className="px-3 py-4 text-xs text-[var(--color-ink-muted)]">
            This workspace is empty. Use the icons above to create a file or folder.
          </p>
        ) : (
          renderNodes(fileTree)
        )}
      </div>
    </div>
  );
}
