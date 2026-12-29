/**
 * OpenCode Studio — Electron Desktop Main Process (Linux, macOS, Windows)
 *
 * Security defaults:
 * - contextIsolation: true
 * - sandbox: true
 * - nodeIntegration: false
 * - webSecurity: true
 * - External URLs restricted strictly to http:/https:
 */
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, ipcMain, dialog, shell, Notification, session } from 'electron';
import { startBackend, tokenInjectionUrls, type RunningBackend } from './backend.ts';

const DEV_URL = process.env.OPENCODE_DEV_URL ?? 'http://127.0.0.1:3000';
const isDev = process.env.NODE_ENV === 'development';

let mainWindow: BrowserWindow | null = null;
let backend: RunningBackend | null = null;

// Single-instance lock prevents duplicate IDE windows spawning competing backends
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Starts the private backend (production) or returns the dev server URL (development). */
async function resolveAppUrl(): Promise<string> {
  if (isDev) return DEV_URL;
  if (backend) return backend.url;
  backend = await startBackend({
    execPath: process.execPath,
    serverEntry: path.join(process.resourcesPath, 'dist-server', 'server.cjs'),
    dataDir: app.getPath('userData'),
    staticDir: path.join(process.resourcesPath, 'dist'),
  });
  const { url, token } = backend;
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: tokenInjectionUrls(url) }, (details, callback) => {
    callback({ requestHeaders: { ...details.requestHeaders, 'x-opencode-token': token } });
  });
  return url;
}

function stopBackend(): void {
  backend?.stop();
  backend = null;
}

function resolveWindowIcon(): string | undefined {
  const candidates = [
    path.join(__dirname, '../build/icon.png'),
    path.join(process.resourcesPath ?? '', 'build/icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function createWindow(): Promise<void> {
  let appUrl: string;
  try {
    appUrl = await resolveAppUrl();
  } catch (err) {
    dialog.showErrorBox(
      'OpenCode Studio could not start',
      err instanceof Error ? err.message : 'The local backend failed to start.'
    );
    app.quit();
    return;
  }

  const icon = resolveWindowIcon();
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#0D0F12',
    icon,
    // Keep native window controls on Linux & Windows; inset style on macOS
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    autoHideMenuBar: process.platform !== 'darwin',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Never allow untrusted navigation or popups inside the IDE shell
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const allowedOrigin = new URL(appUrl).origin;
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(allowedOrigin)) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) {
        void shell.openExternal(url);
      }
    }
  });

  await mainWindow.loadURL(appUrl);

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('dialog:openWorkspace', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    title: 'Open Workspace Folder',
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('shell:openExternal', async (_event, url: unknown) => {
  if (typeof url === 'string' && isSafeExternalUrl(url)) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle('notification:show', (_event, payload: unknown) => {
  if (!Notification.isSupported()) return false;
  const { title, body } = (payload ?? {}) as { title?: unknown; body?: unknown };
  if (typeof title !== 'string' || typeof body !== 'string') return false;
  const n = new Notification({ title: title.slice(0, 120), body: body.slice(0, 300) });
  n.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  n.show();
  return true;
});

// Without the lock this process is quitting; it must not start a second backend.
app.whenReady().then(() => {
  if (!hasLock) return;
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('before-quit', stopBackend);
app.on('will-quit', stopBackend);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
