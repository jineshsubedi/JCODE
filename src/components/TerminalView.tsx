import '@xterm/xterm/css/xterm.css';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Plus, X } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import {
  attachTerminal,
  closeTerminal,
  createTerminal,
  fitTerminal,
  getTerminalsSnapshot,
  subscribeTerminals,
} from '../lib/terminalRegistry';

export function TerminalView() {
  const workspace = useIdeStore((s) => s.activeWorkspace);
  const workspacePath = useIdeStore((s) => s.activeWorkspacePath);
  const all = useSyncExternalStore(subscribeTerminals, getTerminalsSnapshot);
  const terminals = all.filter((t) => t.workspace === workspace);
  const [chosenId, setActiveId] = useState<string | null>(null);
  // Fall back to the newest terminal when the chosen one is closed or belongs to another workspace.
  const activeId = terminals.find((t) => t.id === chosenId)?.id ?? terminals[terminals.length - 1]?.id ?? null;
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current || !activeId) return;
    const el = host.current;
    el.replaceChildren();
    attachTerminal(activeId, el);
    const observer = new ResizeObserver(() => fitTerminal(activeId));
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeId]);

  if (!workspace) {
    return (
      <div className="p-2.5 font-sans text-[var(--color-ink-muted)]">
        Open a local folder in Explorer to start a terminal in it.
      </div>
    );
  }

  const add = () => setActiveId(createTerminal(workspace));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-[var(--color-border-hairline)] px-2 py-1 font-sans text-[11px]">
        {terminals.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-1 rounded px-2 py-0.5 ${
              t.id === activeId
                ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'
            }`}
          >
            <button type="button" onClick={() => setActiveId(t.id)}>
              {t.title}
              {t.status === 'exited' ? ' (ended)' : t.status === 'failed' ? ' (failed)' : ''}
            </button>
            <button
              type="button"
              aria-label={`Close ${t.title}`}
              onClick={() => closeTerminal(t.id)}
              className="hover:text-[var(--color-danger)]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        <button
          type="button"
          aria-label="New terminal"
          title="New terminal"
          onClick={add}
          className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <span className="ml-auto truncate text-[10px] text-[var(--color-ink-muted)]">{workspacePath || workspace}</span>
      </div>
      {terminals.length === 0 ? (
        <div className="p-2.5 font-sans text-[var(--color-ink-muted)]">
          <button type="button" onClick={add} className="rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]">
            Open a terminal
          </button>
          <p className="mt-2">A real shell opens in your project folder. Commands you type here run with your own permissions.</p>
        </div>
      ) : (
        <div ref={host} className="min-h-0 flex-1 bg-[var(--color-canvas)] px-1" />
      )}
    </div>
  );
}
