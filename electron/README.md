# Electron Desktop Packaging

The exact same OpenCode Studio React 19 + Monaco UI runs inside Electron with strict security defaults (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`).

## Build & Package

1. Install desktop packaging dependencies locally:
   ```bash
   npm install -D electron electron-builder
   ```
2. Build the web bundle:
   ```bash
   npm run build
   ```
3. Compile `electron/main.ts` and `electron/preload.ts` into `dist-electron/` and run `electron .` or `electron-builder` for Windows (`.exe`), Linux (`.AppImage` / `.deb`), and macOS (`.dmg`).
