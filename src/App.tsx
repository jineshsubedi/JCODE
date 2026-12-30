import { useEffect } from 'react';
import { LspBootstrap } from './components/LspBootstrap';
import { VsxBootstrap } from './components/VsxBootstrap';
import { PanelLeft, PanelBottom, MessageSquareCode, Search, Cpu, FolderInput, MonitorCog } from 'lucide-react';
import { useIdeStore } from './stores/useIdeStore';
import { ActivityBar } from './components/ActivityBar';
import { Sidebar } from './components/Sidebar';
import { EditorPane } from './components/EditorPane';
import { BottomPanel } from './components/BottomPanel';
import { AssistantPanel } from './components/AssistantPanel';
import { StatusBar } from './components/StatusBar';
import { OnboardingModal } from './components/OnboardingModal';
import { DownloadConfirmModal } from './components/DownloadConfirmModal';
import { DiffApprovalModal } from './components/DiffApprovalModal';
import { CommandPalette } from './components/CommandPalette';
import { OpenFolderModal } from './components/OpenFolderModal';
import { QuickOpenModal } from './components/QuickOpenModal';

export default function App() {
  const ready = useIdeStore((s) => s.ready);
  const initialize = useIdeStore((s) => s.initialize);
  const activeWorkspace = useIdeStore((s) => s.activeWorkspace);
  const toggleSidebar = useIdeStore((s) => s.toggleSidebar);
  const toggleBottomPanel = useIdeStore((s) => s.toggleBottomPanel);
  const toggleAssistant = useIdeStore((s) => s.toggleAssistant);
  const setCommandPaletteOpen = useIdeStore((s) => s.setCommandPaletteOpen);
  const setQuickOpenOpen = useIdeStore((s) => s.setQuickOpenOpen);
  const pickAndOpenLocalFolder = useIdeStore((s) => s.pickAndOpenLocalFolder);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const toast = useIdeStore((s) => s.toast);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCommandPaletteOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setQuickOpenOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setQuickOpenOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      } else if ((e.metaKey || e.ctrlKey) && e.key === '`') {
        e.preventDefault();
        toggleBottomPanel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandPaletteOpen, setQuickOpenOpen, toggleSidebar, toggleBottomPanel]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--color-chrome)] text-[var(--color-ink-primary)]">
      <LspBootstrap />
      <VsxBootstrap />
      {/* Compact IDE Title Bar */}
      <header className="flex h-9 shrink-0 items-center justify-between gap-4 border-b border-[var(--color-border-hairline)] bg-[var(--color-chrome)] px-3">
        <div className="flex shrink-0 items-center gap-3">
          <span className="font-[var(--font-display)] text-xs font-semibold tracking-tight text-[var(--color-ink-primary)] whitespace-nowrap">
            OpenCode Studio
          </span>
          <button
            type="button"
            onClick={() => void pickAndOpenLocalFolder()}
            title="Open local folder"
            className="hidden items-center gap-1 text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink-primary)] sm:flex whitespace-nowrap"
          >
            <FolderInput className="h-3 w-3" />
            <span>{activeWorkspace || 'Open folder...'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden h-6 w-full max-w-sm items-center justify-center gap-2 rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-3 text-[11px] text-[var(--color-ink-muted)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-ink-secondary)] md:flex"
        >
          <Search className="h-3 w-3" />
          <span className="truncate">Search files or commands... (Ctrl+P / Ctrl+Shift+P)</span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="System and Models"
            aria-label="Open System and Models"
            onClick={() => openSpecialTab('system', 'System & Models')}
            className="flex h-7 items-center gap-1.5 whitespace-nowrap rounded px-2 text-[11px] font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <MonitorCog className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">System</span>
          </button>
          <button
            type="button"
            title="Model Marketplace"
            aria-label="Open Model Marketplace"
            onClick={() => openSpecialTab('marketplace', 'Model Marketplace')}
            className="flex h-7 items-center gap-1.5 whitespace-nowrap rounded px-2 text-[11px] font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <Cpu className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Models</span>
          </button>
          <button
            type="button"
            title="Toggle Sidebar (Ctrl+B)"
            aria-label="Toggle Sidebar"
            onClick={toggleSidebar}
            className="rounded p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <PanelLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Toggle Bottom Panel (Ctrl+`)"
            aria-label="Toggle Bottom Panel"
            onClick={toggleBottomPanel}
            className="rounded p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <PanelBottom className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Toggle AI Assistant"
            aria-label="Toggle AI Assistant"
            onClick={toggleAssistant}
            className="rounded p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <MessageSquareCode className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Workbench Area */}
      {!ready ? (
        <div className="flex flex-1 items-center justify-center bg-[var(--color-canvas)] text-xs text-[var(--color-ink-muted)]">
          Loading OpenCode Studio workspace...
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <ActivityBar />
          <Sidebar />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <EditorPane />
            <BottomPanel />
          </div>
          <AssistantPanel />
        </div>
      )}

      <StatusBar />

      {/* Modals */}
      <OnboardingModal />
      <DownloadConfirmModal />
      <DiffApprovalModal />
      <CommandPalette />
      <QuickOpenModal />
      <OpenFolderModal />

      {/* Transient toast notifications */}
      {toast && (
        <div
          role="status"
          className={`fixed top-12 left-1/2 z-50 -translate-x-1/2 rounded-md border px-3.5 py-2 text-xs shadow-xl ${
            toast.tone === 'error'
              ? 'border-[var(--color-danger)]/50 bg-[var(--color-elevated)] text-[var(--color-danger)]'
              : toast.tone === 'success'
                ? 'border-[var(--color-nominal)]/50 bg-[var(--color-elevated)] text-[var(--color-nominal)]'
                : 'border-[var(--color-border-strong)] bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
