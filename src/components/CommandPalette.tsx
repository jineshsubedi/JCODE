import { useState } from 'react';
import { Search } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';

export function CommandPalette() {
  const open = useIdeStore((s) => s.commandPaletteOpen);
  const setOpen = useIdeStore((s) => s.setCommandPaletteOpen);
  const setQuickOpenOpen = useIdeStore((s) => s.setQuickOpenOpen);
  const pickAndOpenLocalFolder = useIdeStore((s) => s.pickAndOpenLocalFolder);
  const createSampleProject = useIdeStore((s) => s.createSampleProject);
  const requestEditorAction = useIdeStore((s) => s.requestEditorAction);
  const closeAllTabs = useIdeStore((s) => s.closeAllTabs);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const setActivity = useIdeStore((s) => s.setActivity);
  const toggleBottomPanel = useIdeStore((s) => s.toggleBottomPanel);
  const toggleSplitEditor = useIdeStore((s) => s.toggleSplitEditor);
  const toggleAssistant = useIdeStore((s) => s.toggleAssistant);
  const saveActiveFile = useIdeStore((s) => s.saveActiveFile);
  const setOnboardingOpen = useIdeStore((s) => s.setOnboardingOpen);
  const updateSettings = useIdeStore((s) => s.updateSettings);
  const theme = useIdeStore((s) => s.settings.theme);

  const [query, setQuery] = useState('');

  if (!open) return null;

  const commands = [
    { label: 'File: Open Local Folder...', run: () => void pickAndOpenLocalFolder() },
    { label: 'File: Quick Open File (Ctrl+P)', run: () => setQuickOpenOpen(true) },
    { label: 'File: Save Active File (Ctrl+S)', run: () => void saveActiveFile() },
    { label: 'File: Close All Tabs', run: closeAllTabs },
    { label: 'Editor: Find in File (Ctrl+F)', run: () => requestEditorAction('find') },
    { label: 'Editor: Format Document (Shift+Alt+F)', run: () => requestEditorAction('format') },
    { label: 'Language Servers: Code Intelligence for TypeScript, Python, Go, Rust, C++', run: () => openSpecialTab('languages', 'Language Servers') },
    { label: 'System: Hardware, Live Monitor and Models That Fit', run: () => openSpecialTab('system', 'System & Models') },
    { label: 'Model Marketplace: Browse Open-Weight Models', run: () => openSpecialTab('marketplace', 'Model Marketplace') },
    { label: 'Local AI: Open Runtime Manager', run: () => openSpecialTab('runtime', 'Runtime Manager') },
    { label: 'View: Toggle Split Editor', run: toggleSplitEditor },
    { label: 'View: Toggle Bottom Panel', run: toggleBottomPanel },
    { label: 'View: Toggle AI Assistant Panel', run: toggleAssistant },
    { label: 'View: Toggle Color Theme (Dark / Light)', run: () => void updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' }) },
    { label: 'Tools: Open REST API Client', run: () => openSpecialTab('rest', 'REST Client') },
    { label: 'Tools: Open Database Explorer', run: () => openSpecialTab('database', 'Database Explorer') },
    { label: 'Source Control: Open Git Panel', run: () => setActivity('git') },
    { label: 'Workspace: Load Optional Sample Project (acme-auth-service)', run: () => void createSampleProject() },
    { label: 'Help: Relaunch Onboarding Wizard', run: () => setOnboardingOpen(true) },
  ].filter((c) => c.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-20"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl"
      >
        <div className="relative border-b border-[var(--color-border-hairline)]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
          <input
            autoFocus
            type="text"
            aria-label="Search commands"
            placeholder="Type a command..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
              if (e.key === 'Enter' && commands[0]) {
                commands[0].run();
                setOpen(false);
                setQuery('');
              }
            }}
            className="w-full bg-transparent py-3 pl-10 pr-4 text-sm text-[var(--color-ink-primary)] outline-none"
          />
        </div>
        <div className="max-h-72 overflow-y-auto p-1.5">
          {commands.map((cmd) => (
            <button
              key={cmd.label}
              type="button"
              onClick={() => {
                cmd.run();
                setOpen(false);
                setQuery('');
              }}
              className="block w-full rounded px-3 py-2 text-left text-xs text-[var(--color-ink-secondary)] hover:bg-[var(--color-elevated)] hover:text-[var(--color-ink-primary)]"
            >
              {cmd.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
