import { useEffect } from 'react';
import { useIdeStore } from '../stores/useIdeStore';
import { initLsp, syncLspWorkspace } from '../lib/lsp/manager';

/** Starts code intelligence for whatever workspace is open. Renders nothing. */
export function LspBootstrap() {
  const workspace = useIdeStore((s) => s.activeWorkspace) || null;

  useEffect(() => {
    initLsp({
      getWorkspace: () => useIdeStore.getState().activeWorkspace || null,
      openAt: (path, line) => void useIdeStore.getState().goToLine(line, path),
      setProblems: (path, items) => useIdeStore.getState().setLspProblems(path, items),
    });
  }, []);

  useEffect(() => {
    void syncLspWorkspace(workspace);
  }, [workspace]);

  return null;
}
