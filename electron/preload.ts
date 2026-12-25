import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('opencodeDesktop', {
  isDesktop: true,
  openWorkspaceDialog: (): Promise<string | null> => ipcRenderer.invoke('dialog:openWorkspace'),
});
