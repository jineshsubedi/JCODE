import { useState } from 'react';
import { Globe, Database, Cpu } from 'lucide-react';
import { useIdeStore } from '../../stores/useIdeStore';

interface BuiltinTool {
  id: string;
  name: string;
  author: string;
  category: string;
  description: string;
  installed: boolean;
  actionTab?: { kind: 'rest' | 'database' | 'runtime'; title: string };
}

const INITIAL_EXTENSIONS: BuiltinTool[] = [
  {
    id: 'local-lsp',
    name: 'TypeScript & JS LSP',
    author: 'OpenCode Core',
    category: 'Languages',
    description: 'Powered by Monaco language workers for IntelliSense, definitions, and diagnostics.',
    installed: true,
  },
  {
    id: 'rest-tester',
    name: 'REST API Client',
    author: 'OpenCode Core',
    category: 'Developer Tools',
    description: 'Test HTTP endpoints directly inside an editor tab with local-safety URL guards.',
    installed: true,
    actionTab: { kind: 'rest', title: 'REST Client' },
  },
  {
    id: 'db-explorer',
    name: 'Local Store & DB Explorer',
    author: 'OpenCode Core',
    category: 'Databases',
    description: 'Inspect local settings, chat logs, agent history, and workspace SQL schemas.',
    installed: true,
    actionTab: { kind: 'database', title: 'Database Explorer' },
  },
  {
    id: 'runtime-mgr',
    name: 'Ollama & llama.cpp Bridge',
    author: 'OpenCode Core',
    category: 'Local AI',
    description: 'Detect local runtimes, check GPU acceleration, and configure context windows.',
    installed: true,
    actionTab: { kind: 'runtime', title: 'Runtime Manager' },
  },
  {
    id: 'prettier-fmt',
    name: 'Prettier Formatter',
    author: 'Community',
    category: 'Formatting',
    description: 'Opinionated code formatter adapter for JS, TS, JSON, CSS, and Markdown.',
    installed: true,
  },
  {
    id: 'docker-helper',
    name: 'Docker Compose Helper',
    author: 'Community',
    category: 'Containers',
    description: 'Syntax guidance and Dockerfile templates for local container workflows.',
    installed: false,
  },
  {
    id: 'ssh-remote',
    name: 'SSH Remote Workspaces',
    author: 'Roadmap',
    category: 'Remote',
    description: 'Planned desktop extension for connecting to self-hosted Linux dev machines.',
    installed: false,
  },
];

export function ExtensionsSidebar() {
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const [items, setItems] = useState(INITIAL_EXTENSIONS);
  const [search, setSearch] = useState('');

  const toggleInstall = (id: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, installed: !it.installed } : it)));
  };

  const filtered = items.filter(
    (it) =>
      it.name.toLowerCase().includes(search.toLowerCase()) ||
      it.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--color-border-hairline)] px-3 py-2 text-xs font-semibold tracking-wide text-[var(--color-ink-secondary)]">
        Extensions
      </div>
      <div className="p-2.5">
        <input
          type="search"
          aria-label="Search extensions"
          placeholder="Search built-in tools..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
        />
      </div>
      <div className="flex-1 divide-y divide-[var(--color-border-hairline)] overflow-y-auto px-2 pb-4">
        {filtered.map((ext) => (
          <div key={ext.id} className="space-y-1.5 px-1.5 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--color-ink-primary)]">{ext.name}</div>
                <div className="text-[11px] text-[var(--color-ink-muted)]">
                  {ext.author} <span aria-hidden="true">·</span> {ext.category}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleInstall(ext.id)}
                className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  ext.installed
                    ? 'border border-[var(--color-border-hairline)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)]'
                    : 'bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)]'
                }`}
              >
                {ext.installed ? 'Enabled' : 'Enable'}
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-ink-secondary)]">{ext.description}</p>
            {ext.actionTab && (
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
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
