# Phase 0: Foundation and Installers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn OpenCode Studio from a browser-run dev app into an installable desktop app (Windows `.exe`, Linux `.AppImage` and `.deb`) whose backend is private to the machine and needs no external Node.

**Architecture:** The Express backend is bundled by esbuild to one CommonJS file. Electron's main process starts it as a child (`ELECTRON_RUN_AS_NODE=1`) on a random free loopback port with a per-launch secret token; the main process injects the token into every request the window makes. The renderer and API code stay unchanged.

**Tech Stack:** Electron, electron-builder, esbuild, Express 4, `node:test` run through `tsx`, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-29-ai-code-editor-design.md` (Phase 0 and the Architecture section).

## Global Constraints

- Targets: Windows NSIS `.exe`; Linux `.AppImage` and `.deb`. No macOS, no `.rpm`.
- The packaged app must not require Node.js or `npm` on the user's machine.
- Backend binds `127.0.0.1` only, on a random free port, with a per-launch random token required on every request.
- No cloud AI and no API keys: remove `@google/genai` and the Gemini `.env` text.
- Installer size target under about 200 MB (excluding models).
- No telemetry; no network calls the user did not trigger.
- Electron window keeps `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.

## Review Focus

1. Port 3000 already used by another program: the app must still start on its own random port and never talk to the other program.
2. Windows username or install path with spaces or non-ASCII characters: backend entry and data dir still resolve and spawn.
3. Request to the backend with a foreign `Host` header (DNS rebinding, e.g. `evil.example`): rejected with 403 even when the token is correct.
4. Request with no token or a wrong token to a write route such as `/api/fs/write`: rejected with 401, nothing written.
5. Closing the window or quitting must not leave an orphaned backend process behind.

---

### Task 1: Remove Gemini leftovers, rename package, add test script

**Files:**
- Modify: `package.json`, `server.ts` (drop `import 'dotenv/config'`), `metadata.json` if it names Gemini/AI Studio
- Modify: `.env.example` (replace contents: `# PORT=3000`, `# HOST=127.0.0.1`, one comment line each)
- Modify: `vite.config.ts` (remove the "AI Studio" comments; keep behavior)

**Interfaces:**
- Produces: `npm test` runs every `*.test.ts` under `src/` and `server/` and `electron/`; package name `opencode-studio`, version `0.1.0`.

- [ ] **Step 1:** In `package.json` set `name` to `opencode-studio`, `version` to `0.1.0`, add `description`, `author` (`OpenCode Studio Contributors`), `license` `Apache-2.0`; remove `@google/genai` and `dotenv` from dependencies; add script `"test": "node --import tsx --test \"src/**/*.test.ts\" \"server/**/*.test.ts\" \"electron/**/*.test.ts\""`.
- [ ] **Step 2:** Delete `bun.lock`, run `npm install` to generate `package-lock.json` (CI will use `npm ci`).
- [ ] **Step 3:** Run `npm test`. Expected: the 4 existing test files pass. If a glob matches nothing on your shell, quote it as shown.
- [ ] **Step 4:** Run `npm run lint`. Expected: no type errors.
- [ ] **Step 5:** Commit: `chore: remove Gemini leftovers, rename package, add test script`.

### Task 2: Server configuration (loopback by default, overridable data dir)

**Files:**
- Create: `server/config.ts`, `server/config.test.ts`
- Modify: `server/security.ts` (`WORKSPACES_ROOT`, `DATA_ROOT` derive from config), `server.ts` (use config for host, port, static dir)

**Interfaces:**
- Produces: `loadServerConfig(env: NodeJS.ProcessEnv, cwd: string): ServerConfig` where `ServerConfig = { host: string; port: number; token: string | null; dataDir: string; workspacesRoot: string; staticDir: string; isProduction: boolean }`. Env names: `HOST`, `PORT`, `OPENCODE_TOKEN`, `OPENCODE_DATA_DIR`, `OPENCODE_STATIC_DIR`, `NODE_ENV`.

- [ ] **Step 1: Write failing tests** in `server/config.test.ts`:
  - empty env, cwd `/x`: `host === '127.0.0.1'`, `port === 3000`, `token === null`, `dataDir === '/x/.opencode'`, `workspacesRoot === '/x/workspaces'`, `staticDir === '/x/dist'`.
  - env `HOST=0.0.0.0` is ignored unless `OPENCODE_ALLOW_LAN=1` (then honored): assert both cases. Reason: the packaged app must never go LAN by accident.
  - env `PORT=0` yields `port === 0`; `PORT=abc` falls back to 3000.
  - `OPENCODE_DATA_DIR=/data` gives `dataDir === '/data'` and `workspacesRoot === '/data/workspaces'`.
  - `OPENCODE_TOKEN=''` yields `token === null`.
- [ ] **Step 2:** Run `npx tsx --test server/config.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `loadServerConfig` in `server/config.ts` with the signature above (use `node:path`).
- [ ] **Step 4:** In `server/security.ts` replace the two `process.cwd()` constants with values from `loadServerConfig(process.env, process.cwd())`. In `server.ts` replace the hard-coded port, `'0.0.0.0'` and `path.resolve(process.cwd(), 'dist')` with config values; log the actual bound address.
- [ ] **Step 5:** Add a test that `readLocalStore()` returns defaults when `OPENCODE_DATA_DIR` points at an empty temp dir (set the env before a dynamic `import('./store.ts')`). Fix `server/store.ts` to create the directory if it does not.
- [ ] **Step 6:** Run `npm test`. Expected: PASS.
- [ ] **Step 7:** Commit: `feat(server): loopback-only config with overridable data dir`.

### Task 3: Token and Host guard

**Files:**
- Create: `server/auth.ts`, `server/auth.test.ts`
- Modify: `server.ts` (mount guard before all routes)

**Interfaces:**
- Consumes: `ServerConfig` from Task 2.
- Produces: `createRequestGuard(opts: { token: string | null; port: number }): express.RequestHandler`. Header name `x-opencode-token`. Allowed Host values: `127.0.0.1:<port>`, `localhost:<port>`.

- [ ] **Step 1: Write failing tests** with fake `req`/`res` objects (`res.status(n).json(...)` recorder, `next` spy):
  - token `null`: any request with an allowed Host passes (dev mode).
  - token `'s3cret'`, header missing: 401, `next` not called.
  - token `'s3cret'`, header `'wrong'` (different length) and `'s3cretX'`: 401 both.
  - token `'s3cret'`, correct header, Host `evil.example`: 403 (Review Focus 3).
  - correct header and Host `127.0.0.1:4321` with `port: 4321`: `next` called.
- [ ] **Step 2:** Run `npx tsx --test server/auth.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `createRequestGuard`; compare tokens with `crypto.timingSafeEqual` after a length check. Check Host first (403), then token (401).
- [ ] **Step 4:** In `server.ts`, `app.use(createRequestGuard({ token: config.token, port: <actual listening port> }))` before the routes. Because `PORT=0` is allowed, resolve the port from the listening server's address and construct the guard after `listen` binds (move route registration into a function called after listen, or have the guard read the port lazily; pick whichever needs fewer edits).
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6:** Manual check: `OPENCODE_TOKEN=abc PORT=0 NODE_ENV=production npx tsx server.ts` then `curl` without the header on `/api/system/hardware` returns 401, with `-H 'x-opencode-token: abc'` returns 200, with `-H 'Host: evil.example'` returns 403.
- [ ] **Step 7:** Commit: `feat(server): require per-launch token and loopback Host`.

### Task 4: Bundle the backend to one CommonJS file

**Files:**
- Create: `scripts/build-server.mjs`, `scripts/smoke-server.mjs`
- Modify: `server.ts` (make the dev-only Vite import dynamic: `const { createServer } = await import('vite')` inside the non-production branch), `package.json` (scripts `build:server`, `smoke:server`), `.gitignore` (add `dist-server/`, `dist-electron/`, `release/`)

**Interfaces:**
- Produces: `dist-server/server.cjs`; `npm run build:server`; `npm run smoke:server` exits 0 only when the bundle starts and answers correctly.

- [ ] **Step 1:** `scripts/build-server.mjs` uses esbuild: entry `server.ts`, `platform: 'node'`, `format: 'cjs'`, `target: 'node22'`, `bundle: true`, `external: ['vite']`, output `dist-server/server.cjs`. If the bundle fails or warns because of `import.meta`, replace those usages (check with `grep -rn "import.meta" server.ts server/`) with `process.cwd()` or an env value.
- [ ] **Step 2:** `scripts/smoke-server.mjs`: spawn `node dist-server/server.cjs` with env `NODE_ENV=production`, `PORT=0` is not parseable from outside, so pick a free port in the script, `OPENCODE_TOKEN=smoke`, `OPENCODE_DATA_DIR=<temp dir>`, `OPENCODE_STATIC_DIR=dist`; poll `/api/system/hardware` with the token header until 200 (15 s timeout); then assert a request without the token returns 401; kill the child; exit non-zero on any failure.
- [ ] **Step 3:** Run `npm run build && npm run build:server && npm run smoke:server`. Expected: prints success, exit 0.
- [ ] **Step 4:** Commit: `build: bundle backend to dist-server/server.cjs with smoke check`.

### Task 5: Electron backend launcher and main-process rewrite

**Files:**
- Create: `electron/backend.ts`, `electron/backend.test.ts`, `scripts/build-electron.mjs`
- Modify: `electron/main.ts`, `electron/preload.ts` (unchanged content, now bundled), `package.json` (`"main": "dist-electron/main.cjs"`, script `build:electron`), `electron/tsconfig.json` (`noEmit`, used only for type checking)

**Interfaces:**
- Produces in `electron/backend.ts`:
  - `findFreePort(): Promise<number>` (binds `127.0.0.1` port 0, closes, returns the port).
  - `buildBackendEnv(input: { baseEnv: NodeJS.ProcessEnv; port: number; token: string; dataDir: string; staticDir: string }): NodeJS.ProcessEnv` (sets `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT`, `OPENCODE_TOKEN`, `OPENCODE_DATA_DIR`, `OPENCODE_STATIC_DIR`, `ELECTRON_RUN_AS_NODE=1`).
  - `startBackend(opts: { execPath: string; serverEntry: string; dataDir: string; staticDir: string }): Promise<{ url: string; token: string; stop(): void }>` (random 32-byte hex token, spawn, poll readiness with the token, reject after 15 s).

- [ ] **Step 1: Write failing tests** in `electron/backend.test.ts` (no Electron import allowed in this file):
  - `findFreePort()` returns a number 1024-65535 while a dummy server holds 3000 (Review Focus 1), and two calls while the first port is held return different ports.
  - `buildBackendEnv` sets every key above and does not leak `OPENCODE_ALLOW_LAN`.
  - `startBackend` with `execPath: process.execPath` and `serverEntry` pointing at a tiny fixture script that serves 200 on `/api/system/hardware` only when the token header matches resolves with a `url` starting `http://127.0.0.1:`; `stop()` ends the child (assert `process.kill(pid, 0)` throws afterwards). Use a fixture dir whose name contains a space and a non-ASCII character (Review Focus 2, 5).
  - `startBackend` rejects when the child exits immediately.
- [ ] **Step 2:** Run `npx tsx --test electron/backend.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `electron/backend.ts` with the signatures above. Spawn with `stdio: 'ignore'`, `windowsHide: true`, and kill with `child.kill()` (not a POSIX signal name, for Windows).
- [ ] **Step 4:** Rewrite `electron/main.ts`: remove the port-3000 probe and `LOCAL_URL`/`APP_PORT`. In production call `startBackend` with `serverEntry = path.join(process.resourcesPath, 'dist-server/server.cjs')`, `staticDir = path.join(process.resourcesPath, 'dist')`, `dataDir = app.getPath('userData')`, `execPath = process.execPath`. Register `session.defaultSession.webRequest.onBeforeSendHeaders` for `${url}/*` adding `x-opencode-token`. Keep dev mode: load `OPENCODE_DEV_URL` or `http://127.0.0.1:3000` without a token. If the backend fails to start, show `dialog.showErrorBox` with the reason and quit (no silent fallback to `dist/index.html`, which cannot work without the API). Call `stop()` on `before-quit` and `will-quit`. Point preload at `preload.cjs`. Keep all existing IPC handlers and window settings.
- [ ] **Step 5:** `scripts/build-electron.mjs`: esbuild bundles `electron/main.ts` and `electron/preload.ts` to `dist-electron/main.cjs` and `dist-electron/preload.cjs` (`platform: 'node'`, `format: 'cjs'`, `external: ['electron']`).
- [ ] **Step 6:** Run `npm test && npx tsc -p electron/tsconfig.json --noEmit && npm run build:electron`. Expected: PASS, no type errors, both `.cjs` files exist.
- [ ] **Step 7:** Commit: `feat(electron): private backend launcher with random port and token`.

### Task 6: electron-builder packaging for Linux and Windows

**Files:**
- Modify: `electron-builder.yml`, `package.json` (devDependencies `electron`, `electron-builder`; scripts `build:app`, `dist:linux`, `dist:win`)
- Create: `build/icon.png` (512x512 placeholder, replaceable), `scripts/verify-package.mjs`

**Interfaces:**
- Produces: `npm run dist:linux` creates `release/*.AppImage` and `release/*.deb`; `npm run dist:win` creates `release/*.exe`.

- [ ] **Step 1:** `package.json` scripts: `build:app` = `npm run build && npm run build:server && npm run build:electron`; `dist:linux` = `npm run build:app && electron-builder --linux AppImage deb`; `dist:win` = `npm run build:app && electron-builder --win nsis`.
- [ ] **Step 2:** Update `electron-builder.yml`: `files` is `dist-electron/**/*` and `package.json` only (the frontend and server go in `extraResources`, unpacked, so the child process reads real files); `extraResources` copies `dist` to `dist`, `dist-server` to `dist-server`; remove the old `server.ts`/`server` entries, the `rpm` and `mac` blocks, and `asar` stays true. Keep the `deb` depends list and Linux desktop entry. NSIS: `oneClick: false`, `allowToChangeInstallationDirectory: true`, desktop and start-menu shortcuts.
- [ ] **Step 3:** Add `build/icon.png` placeholder (any 512x512 PNG; note in the commit that it is a placeholder).
- [ ] **Step 4:** `scripts/verify-package.mjs` takes a `release/` dir and asserts: at least one `.AppImage` and one `.deb` (or one `.exe` when `--win`), and the unpacked `resources/dist-server/server.cjs` and `resources/dist/index.html` exist in `release/linux-unpacked` or `release/win-unpacked`.
- [ ] **Step 5:** Run `npm run dist:linux && node scripts/verify-package.mjs release`. Expected: exit 0; note the AppImage size (should be under about 200 MB).
- [ ] **Step 6:** Launch smoke on Linux: run `release/linux-unpacked/opencode-studio --no-sandbox` under `xvfb-run` if available; confirm via `ss -ltnp` that exactly one loopback listener from the app exists on a random port and that nothing listens on `0.0.0.0`; then kill the app and confirm no `opencode` process remains (Review Focus 5). If `xvfb-run` is not installed, report that this step was not run.
- [ ] **Step 7:** Commit: `build: package Linux and Windows installers with electron-builder`.

### Task 7: CI workflow

**Files:**
- Create: `.github/workflows/build.yml`

**Interfaces:**
- Produces: workflow `build` on push to `main`, tags `v*`, and pull requests; matrix `ubuntu-latest` and `windows-latest`.

- [ ] **Step 1:** Steps per OS: checkout; `actions/setup-node` Node 22 with npm cache; `npm ci`; `npm run lint`; `npm test`; `npm run build:app`; `npm run smoke:server`; Linux runs `npm run dist:linux`, Windows runs `npm run dist:win`; `node scripts/verify-package.mjs release` (with `--win` on Windows); `actions/upload-artifact` for `release/*.AppImage`, `release/*.deb`, `release/*.exe`.
- [ ] **Step 2:** On tag `v*`, a final job downloads the artifacts and attaches them to a GitHub Release using `gh release create` (permissions `contents: write`).
- [ ] **Step 3:** Validate syntax locally with `npx --yes @action-validator/cli .github/workflows/build.yml` (or `python -c "import yaml,sys;yaml.safe_load(open('.github/workflows/build.yml'))"` if the validator cannot be fetched). Expected: no errors.
- [ ] **Step 4:** Commit: `ci: build and test installers on Linux and Windows`.

### Task 8: Documentation

**Files:**
- Modify: `README.md`, `electron/README.md`

- [ ] **Step 1:** README: lead with "Download and install" (Windows `.exe`, Linux `.AppImage`/`.deb` from GitHub Releases) and how to install Ollama; move the existing run-from-source steps under "Build from source" using `npm ci`, `npm run dev`, `npm run dist:linux` / `dist:win`; remove macOS-only install sections and anything saying local AI is optional-with-API-keys; state that the backend only listens on localhost.
- [ ] **Step 2:** `electron/README.md`: replace the outdated packaging instructions with the new scripts, the backend launcher design (random port, token), and troubleshooting for "backend failed to start".
- [ ] **Step 3:** Commit: `docs: installer-first README`.

---

## Self-review notes

- **Spec coverage (Phase 0):** Gemini removal (Task 1), packaging scripts (Task 6), bundled backend with no external Node (Tasks 4-5), loopback plus token (Tasks 2-3, 5), CI artifacts for Windows and Linux (Task 7), docs (Task 8). Phases 1-6 are separate plans.
- **Exit criterion** "install the `.exe` on Windows, launch, open a folder, edit a file" cannot be run in this Linux container. CI builds the Windows installer; a person must install it on Windows and confirm this once.
- **Type consistency:** `ServerConfig` (Task 2) feeds `createRequestGuard` (Task 3); `startBackend` (Task 5) sets exactly the env names `loadServerConfig` reads.
