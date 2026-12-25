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
import { spawn, type ChildProcess } from 'node:child_process';
import { app, BrowserWindow, ipcMain, dialog, shell, Notification } from 'electron';

const APP_PORT = Number(process.env.PORT ?? 3000);
const LOCAL_URL = process.env.OPENCODE_DEV_URL ?? `http://127.0.0.1:${APP_PORT}`;
const isDev = process.env.NODE_ENV === 'development';

let mainWindow: BrowserWindow | null = null;
let backendProcess: ChildProcess | null = null;

// Single-instance lock prevents duplicate IDE windows spawning competing local servers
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

async function waitForServer(url: string, timeoutMs = 15000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/system/hardware`);
      if (res.ok) return true;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function ensureBackendRunning(): Promise<string> {
  if (isDev) {
    return LOCAL_URL;
  }

  // Check if a local server is already listening
  if (await waitForServer(LOCAL_URL, 600)) {
    return LOCAL_URL;
  }

  // Start the bundled Express server from app resources or project root
  const appRoot = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  const serverEntry = path.join(appRoot, 'server.ts');

  if (fs.existsSync(serverEntry)) {
    const userDataDir = app.getPath('userData');
    backendProcess = spawn(process.execPath, ['--experimental-strip-types', serverEntry], {
      cwd: userDataDir,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(APP_PORT),
        ELECTRON_RUN_AS_NODE: '1',
      },
      stdio: 'ignore',
    });
    backendProcess.on('error', () => {
      backendProcess = null;
    });
    const ready = await waitForServer(LOCAL_URL, 15000);
    if (ready) return LOCAL_URL;
  }

  return '';
}

function resolveWindowIcon(): string | undefined {
  const candidates = [
    path.join(__dirname, '../build/icon.png'),
    path.join(process.resourcesPath, 'build/icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function createWindow(): Promise<void> {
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
      preload: path.join(__dirname, 'preload.js'),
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

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowedOrigin = new URL(LOCAL_URL).origin;
    if (!url.startsWith(allowedOrigin) && !url.startsWith('file://')) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) {
        void shell.openExternal(url);
      }
    }
  });

  const serverUrl = await ensureBackendRunning();
  if (serverUrl) {
    await mainWindow.loadURL(serverUrl);
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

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

app.whenReady().then(() => {
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('before-quit', () => {
  if (backendProcess && !backendProcess.killed) {
    backendProcess.kill('SIGTERM');
    backendProcess = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
