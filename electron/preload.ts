import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('opencodeDesktop', {
  isDesktop: true,
  platform: process.platform,
  openWorkspaceDialog: (): Promise<string | null> => ipcRenderer.invoke('dialog:openWorkspace'),
  openExternal: (url: string): Promise<boolean> => ipcRenderer.invoke('shell:openExternal', url),
});
