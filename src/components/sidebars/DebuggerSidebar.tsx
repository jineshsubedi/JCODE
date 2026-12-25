import { Play } from 'lucide-react';
import { useIdeStore } from '../../stores/useIdeStore';

export function DebuggerSidebar() {
  const activeWorkspace = useIdeStore((s) => s.activeWorkspace);
  const activeTab = useIdeStore((s) => s.tabs.find((t) => t.id === s.activeTabId));
  const runTerminalCommand = useIdeStore((s) => s.runTerminalCommand);
  const setBottomTab = useIdeStore((s) => s.setBottomTab);

  const launchPresets = [
    {
      name: 'Run Workspace Tests',
      command: 'node --test tests/auth.test.ts',
      detail: 'Executes Node test runner inside active workspace',
    },
    {
      name: 'Check Node Version',
      command: 'node --version',
      detail: 'Inspects local runtime executable',
    },
    {
      name: 'Inspect Directory',
      command: 'ls -la',
      detail: 'Lists root workspace contents',
    },
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--color-border-hairline)] px-3 py-2 text-xs font-semibold tracking-wide text-[var(--color-ink-secondary)]">
        Run and Debug
      </div>
      <div className="space-y-4 overflow-y-auto p-3 text-xs">
        <div className="space-y-2">
          <div className="font-medium text-[var(--color-ink-secondary)]">Launch Configurations</div>
          {launchPresets.map((preset) => (
            <div
              key={preset.name}
              className="flex items-start justify-between gap-2 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-2.5"
            >
              <div className="min-w-0">
                <div className="font-medium text-[var(--color-ink-primary)]">{preset.name}</div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-[var(--color-ink-muted)]">
                  {preset.command}
                </div>
              </div>
              <button
                type="button"
                aria-label={preset.name}
                onClick={async () => {
                  setBottomTab('debug-console');
                  await runTerminalCommand(preset.command);
                }}
                className="shrink-0 rounded bg-[var(--color-accent)] p-1.5 text-white hover:bg-[var(--color-accent-hover)]"
              >
                <Play className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-1.5 border-t border-[var(--color-border-hairline)] pt-3">
          <div className="font-medium text-[var(--color-ink-secondary)]">Context Snapshot</div>
          <div className="space-y-1 text-[var(--color-ink-muted)]">
            <div className="flex justify-between">
              <span>Workspace</span>
              <span className="font-mono text-[var(--color-ink-primary)]">{activeWorkspace}</span>
            </div>
            <div className="flex justify-between">
              <span>Active file</span>
              <span className="max-w-[140px] truncate font-mono text-[var(--color-ink-primary)]">
                {activeTab?.path ?? 'none'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
