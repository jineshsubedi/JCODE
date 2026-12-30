import { useMemo, useState } from 'react';
import { OpenVsxPanel } from './OpenVsxPanel';
import { useVsxStore } from '../../stores/useVsxStore';
import { Globe, Database, Cpu, Copy, Check, ChevronDown, ChevronRight, Terminal } from 'lucide-react';
import { useIdeStore } from '../../stores/useIdeStore';
import { useExtensionsStore } from '../../stores/useExtensionsStore';
import {
  EXTENSIONS_CATALOG,
  EXTENSION_STACKS,
  type ExtensionStack,
} from '../../data/extensionsCatalog';

export function ExtensionsSidebar() {
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const notify = useIdeStore((s) => s.notify);

  const installedMap = useExtensionsStore((s) => s.installed);
  const setInstalled = useExtensionsStore((s) => s.setInstalled);
  const source = useVsxStore((s) => s.source);
  const setSource = useVsxStore((s) => s.setSource);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'installed' | 'available'>('all');
  const [stackFilter, setStackFilter] = useState<'all' | ExtensionStack>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleInstall = (id: string, name: string) => {
    const next = !installedMap[id];
    setInstalled(id, next);
    notify(next ? `Installed ${name}` : `Disabled ${name}`, next ? 'success' : 'info');
  };

  const handleCopyCli = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      notify(`Copied: ${cmd}`, 'success');
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      notify('Unable to copy command to clipboard.', 'error');
    }
  };

  const installedCount = useMemo(
    () => EXTENSIONS_CATALOG.filter((item) => installedMap[item.id]).length,
    [installedMap]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXTENSIONS_CATALOG.filter((ext) => {
      const isInstalled = Boolean(installedMap[ext.id]);
      if (statusFilter === 'installed' && !isInstalled) return false;
      if (statusFilter === 'available' && isInstalled) return false;
      if (stackFilter !== 'all' && ext.stack !== stackFilter) return false;
      if (!q) return true;
      return (
        ext.name.toLowerCase().includes(q) ||
        ext.author.toLowerCase().includes(q) ||
        ext.stack.toLowerCase().includes(q) ||
        ext.description.toLowerCase().includes(q) ||
        ext.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [installedMap, search, statusFilter, stackFilter]);

  const sourceTabs = (
    <div role="tablist" aria-label="Extension source" className="flex gap-1 border-b border-[var(--color-border-hairline)] p-1.5 text-[11px]">
      {([['tools', 'Dev Tools'], ['openvsx', 'Open VSX']] as const).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={source === id}
          onClick={() => setSource(id)}
          className={`flex-1 rounded px-2 py-1 font-medium ${source === id ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]' : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (source === 'openvsx') {
    return (
      <div className="flex h-full flex-col">
        {sourceTabs}
        <OpenVsxPanel />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {sourceTabs}
      <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-3 py-2">
        <span className="text-xs font-semibold tracking-wide text-[var(--color-ink-secondary)]">
          Extensions
        </span>
        <span className="tabular-nums text-[11px] text-[var(--color-ink-muted)]">
          {installedCount}/{EXTENSIONS_CATALOG.length} active
        </span>
      </div>

      <div className="space-y-2 border-b border-[var(--color-border-hairline)] p-2.5">
        <input
          type="search"
          aria-label="Search extensions"
          placeholder="Search tools, stacks, languages..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
        />

        <div className="flex items-center gap-1 rounded bg-[var(--color-canvas)] p-0.5 text-[11px]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'installed', label: 'Installed' },
              { id: 'available', label: 'Available' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`flex-1 whitespace-nowrap rounded px-2 py-1 font-medium transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                  : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter extensions by stack"
          value={stackFilter}
          onChange={(e) => setStackFilter(e.target.value as 'all' | ExtensionStack)}
          className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1.5 text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
        >
          <option value="all">All Stacks ({EXTENSIONS_CATALOG.length})</option>
          {EXTENSION_STACKS.map((stack) => (
            <option key={stack} value={stack}>
              {stack} ({EXTENSIONS_CATALOG.filter((e) => e.stack === stack).length})
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 divide-y divide-[var(--color-border-hairline)] overflow-y-auto px-2 pb-4">
        {filtered.length === 0 ? (
          <div className="space-y-2 px-2 py-6 text-center text-xs text-[var(--color-ink-muted)]">
            <p>No devtools match your filters.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setStackFilter('all');
              }}
              className="rounded border border-[var(--color-border-hairline)] px-2.5 py-1 text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filtered.map((ext) => {
            const isInstalled = Boolean(installedMap[ext.id]);
            const isExpanded = expandedId === ext.id;
            return (
              <div key={ext.id} className="space-y-1.5 px-1.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedId(isExpanded ? null : ext.id)}
                    className="flex min-w-0 flex-1 items-start gap-1 text-left"
                  >
                    {isExpanded ? (
                      <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-[var(--color-ink-primary)]">
                        {ext.name}
                      </div>
                      <div className="truncate text-[11px] text-[var(--color-ink-muted)]">
                        {ext.author} <span aria-hidden="true">·</span> {ext.stack}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={
                      isInstalled
                        ? ext.builtin
                          ? `Disable ${ext.name}`
                          : `Uninstall ${ext.name}`
                        : `Install ${ext.name}`
                    }
                    onClick={() => toggleInstall(ext.id, ext.name)}
                    className={`shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      isInstalled
                        ? 'border border-[var(--color-border-hairline)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)]'
                        : 'bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)]'
                    }`}
                  >
                    {isInstalled ? (ext.builtin ? 'Enabled' : 'Installed') : 'Install'}
                  </button>
                </div>

                <p className="pl-4 text-xs leading-relaxed text-[var(--color-ink-secondary)]">
                  {ext.description}
                </p>

                {isExpanded && (
                  <div className="ml-4 space-y-2 pt-1 text-[11px] text-[var(--color-ink-muted)]">
                    <div>
                      v{ext.version} <span aria-hidden="true">·</span> {ext.license}{' '}
                      <span aria-hidden="true">·</span> {ext.tags.join(', ')}
                    </div>
                    {ext.cliHint && (
                      <div className="flex items-center justify-between gap-2 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1.5 font-mono text-[11px] text-[var(--color-ink-primary)]">
                        <span className="flex min-w-0 items-center gap-1.5 truncate">
                          <Terminal className="h-3 w-3 shrink-0 text-[var(--color-ink-muted)]" />
                          <span className="truncate">{ext.cliHint}</span>
                        </span>
                        <button
                          type="button"
                          aria-label={`Copy command for ${ext.name}`}
                          onClick={() => void handleCopyCli(ext.id, ext.cliHint!)}
                          className="shrink-0 rounded p-0.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink-primary)]"
                        >
                          {copiedId === ext.id ? (
                            <Check className="h-3 w-3 text-[var(--color-nominal)]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {ext.actionTab && (
                  <div className="pl-4">
                    <button
                      type="button"
                      onClick={() => openSpecialTab(ext.actionTab!.kind, ext.actionTab!.title)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-accent)] hover:underline"
                    >
                      {ext.actionTab.kind === 'rest' && <Globe className="h-3 w-3" />}
                      {ext.actionTab.kind === 'database' && <Database className="h-3 w-3" />}
                      {ext.actionTab.kind === 'runtime' && <Cpu className="h-3 w-3" />}
                      Open {ext.actionTab.title}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
