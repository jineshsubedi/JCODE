# Desktop shell (Electron)

The installed app is an Electron shell around the React front end and the Express backend.

## How it starts

1. `main.ts` calls `startBackend()` (`backend.ts`), which
   - picks a free port on `127.0.0.1`,
   - generates a random 32-byte token,
   - starts `resources/dist-server/server.cjs` using Electron's own Node (`ELECTRON_RUN_AS_NODE=1`), so no external Node is needed,
   - waits until `/api/system/hardware` answers with the token.
2. The main process adds the token as the `x-opencode-token` header on every request the window makes to that origin.
3. The backend rejects any request with a missing or wrong token (401) or a `Host` other than `127.0.0.1:<port>` / `localhost:<port>` (403).
4. The backend child is stopped on `before-quit` and `will-quit`.

User data (settings, chats, workspaces) lives in the OS app-data folder (`app.getPath('userData')`).

## Scripts

| Command | Result |
| --- | --- |
| `npm run build:app` | Builds the front end (`dist/`), the backend bundle (`dist-server/server.cjs`) and the Electron bundles (`dist-electron/main.cjs`, `preload.cjs`). |
| `npm run dist:linux` | `release/*.AppImage` and `release/*.deb` |
| `npm run dist:win` | `release/*.exe` (run on Windows; CI does this) |
| `node scripts/verify-package.mjs release [--win]` | Checks the expected installers and bundled resources exist. |

## Development

`npm run dev` serves the app at `http://127.0.0.1:3000` without a token. To open it in an Electron window, run `NODE_ENV=development npx electron dist-electron/main.cjs` after `npm run build:electron`.

## Troubleshooting

- **"OpenCode Studio could not start"**: the backend did not answer within 15 seconds. Run `release/linux-unpacked/opencode-studio` from a terminal and check the output; make sure nothing blocks localhost listeners.
- **Linux sandbox error when launching the AppImage in a container**: add `--no-sandbox` (only for containers; regular desktops do not need it).
- The window icon is a placeholder in `build/icon.png`; replace it with real artwork (512x512 PNG).
