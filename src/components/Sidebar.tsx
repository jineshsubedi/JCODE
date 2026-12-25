import { useIdeStore } from '../stores/useIdeStore';
import { ExplorerSidebar } from './sidebars/ExplorerSidebar';
import { SearchSidebar } from './sidebars/SearchSidebar';
import { SourceControlSidebar } from './sidebars/SourceControlSidebar';
import { ExtensionsSidebar } from './sidebars/ExtensionsSidebar';
import { DebuggerSidebar } from './sidebars/DebuggerSidebar';
import { SettingsSidebar } from './sidebars/SettingsSidebar';

export function Sidebar() {
  const activity = useIdeStore((s) => s.activity);
  const sidebarOpen = useIdeStore((s) => s.sidebarOpen);

  if (!sidebarOpen) return null;

  const content = () => {
    switch (activity) {
      case 'search':
        return <SearchSidebar />;
      case 'git':
        return <SourceControlSidebar />;
      case 'extensions':
        return <ExtensionsSidebar />;
      case 'debugger':
        return <DebuggerSidebar />;
      case 'settings':
        return <SettingsSidebar />;
      case 'explorer':
      case 'assistant':
      case 'models':
      default:
        return <ExplorerSidebar />;
    }
  };

  return (
    <aside
      aria-label="Workspace sidebar"
      className="flex h-full w-64 shrink-0 flex-col border-r border-[var(--color-border-hairline)] bg-[var(--color-surface)]"
    >
      {content()}
    </aside>
  );
}
