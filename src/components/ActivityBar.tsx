import {
  Files,
  Search,
  GitBranch,
  Blocks,
  MessageSquareCode,
  Cpu,
  Bug,
  Settings,
} from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import type { ActivityId } from '../types/ide';

const ITEMS: Array<{ id: ActivityId; label: string; icon: typeof Files }> = [
  { id: 'explorer', label: 'Explorer', icon: Files },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'git', label: 'Source Control', icon: GitBranch },
  { id: 'extensions', label: 'Extensions', icon: Blocks },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquareCode },
  { id: 'models', label: 'Model Manager', icon: Cpu },
  { id: 'debugger', label: 'Debugger', icon: Bug },
];

export function ActivityBar() {
  const activity = useIdeStore((s) => s.activity);
  const sidebarOpen = useIdeStore((s) => s.sidebarOpen);
  const setActivity = useIdeStore((s) => s.setActivity);
  const gitChanges = useIdeStore((s) => s.gitStatus?.changes.length ?? 0);

  return (
    <nav
      aria-label="Primary IDE navigation"
      className="flex w-12 shrink-0 flex-col items-center justify-between border-r border-[var(--color-border-hairline)] bg-[var(--color-chrome)] py-2"
    >
      <div className="flex flex-col items-center gap-1">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            activity === item.id && (item.id === 'models' || item.id === 'assistant' || sidebarOpen);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivity(item.id)}
              title={item.label}
              aria-label={item.label}
              aria-pressed={active}
              className={`relative flex h-10 w-10 items-center justify-center rounded-md transition-colors ${
                active
                  ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                  : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-secondary)]'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} />
              {item.id === 'git' && gitChanges > 0 && (
                <span className="tabular-nums absolute right-1 top-1 min-w-[14px] rounded-full bg-[var(--color-accent)] px-1 text-center text-[10px] font-semibold leading-[14px] text-white">
                  {gitChanges}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setActivity('settings')}
        title="Settings"
        aria-label="Settings"
        aria-pressed={activity === 'settings' && sidebarOpen}
        className={`flex h-10 w-10 items-center justify-center rounded-md transition-colors ${
          activity === 'settings' && sidebarOpen
            ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
            : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-secondary)]'
        }`}
      >
        <Settings className="h-[18px] w-[18px]" strokeWidth={1.7} />
      </button>
    </nav>
  );
}
