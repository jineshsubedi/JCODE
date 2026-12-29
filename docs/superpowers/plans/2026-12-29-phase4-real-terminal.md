# Phase 4: Real Terminal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Replace the allowlisted one-shot command box with a real interactive terminal (a PTY running the user's own shell in the workspace folder), while AI-issued commands stay allowlisted and approval-gated.

**Architecture:** `node-pty` spawns the shell on the backend. A WebSocket endpoint (`/api/terminal/ws`) streams bytes between the PTY and an `xterm.js` view in the bottom panel. Terminals live in a module-level client registry so they survive tab switches and panel collapse. The WebSocket is the most dangerous surface in the app (it is a shell), so its handshake enforces Host, Origin and token checks.

**Tech Stack:** `node-pty` (N-API, so it loads under Electron's Node as well as system Node), `ws`, `@xterm/xterm`, `@xterm/addon-fit`, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-29-ai-code-editor-design.md` (Phase 4).

## Global Constraints

- Backend stays loopback-only with the per-launch token; no network calls the user did not trigger.
- The user's terminal is unrestricted (it is their machine); **AI-issued commands stay allowlisted + approval-gated** via the existing `/api/terminal/exec`.
- Workspace path confinement: the shell's cwd is always a resolved workspace root; the cwd is never taken from the client as a raw path.
- The shell must not inherit private-backend plumbing: use `sanitizedChildEnv`.
- Linux and Windows must both work (shell resolution: `$SHELL`/`bash`/`sh`, `powershell.exe`/`COMSPEC`).
- A missing/unloadable `node-pty` must degrade to a visible "terminal unavailable" message, never crash the backend.
- Stop only processes this app started: closing a terminal kills only its own PTY; backend exit kills all of them.

## Review Focus

- Cross-site WebSocket hijacking: a web page on another origin must not get a shell (Origin check) and a wrong/missing token must be refused.
- Terminal leak: closing the socket, the tab, or the whole backend must not leave shells running.
- Resize with absurd values (0, negative, huge, NaN) must not crash the PTY.
- Workspace id that does not exist / escapes the root must be refused, not fall back to `$HOME`.
- Runaway session count (many tabs) is capped.

---

### Task 1: Shell resolution + PTY session manager

**Files:** Create `server/terminal/shell.ts`, `server/terminal/sessions.ts`; Test `server/terminal/shell.test.ts`, `server/terminal/sessions.test.ts`.

**Interfaces:**
- Produces `resolveShell(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): { file: string; args: string[] }` — linux: `$SHELL` if absolute path else `/bin/bash` else `/bin/sh` (args `['-l']` not used; no args); win32: `powershell.exe` (args `['-NoLogo']`), falling back to `env.COMSPEC` or `cmd.exe`.
- Produces `clampSize(cols: unknown, rows: unknown): { cols: number; rows: number }` — integers, cols 2..500, rows 1..200, default 80x24 for non-finite.
- Produces `createTerminalManager(opts?: { max?: number; loadPty?: () => Promise<PtyModule> }): TerminalManager` with `open({cwd, cols, rows, env}): Terminal` (throws `Error('Too many terminals…')` past max, throws `Error('Terminal support is unavailable: …')` when pty cannot load), `Terminal = { id; write(data); resize(cols, rows); kill(); onData(cb); onExit(cb) }`, `killAll()`, `count()`.

- [ ] **Step 1: Write failing tests.** `shell.test.ts`: linux uses absolute `$SHELL`, ignores a relative `$SHELL`, falls back to `/bin/bash`; win32 → `powershell.exe -NoLogo`; `clampSize` clamps 0/-5/1e9/NaN/"abc"/1.7. `sessions.test.ts` (real bash PTY): output of `echo hi` arrives; `resize` does not throw for hostile values; `kill()` ends the process (onExit fires, `count()` back to 0); `killAll()` ends all; 3rd open with `max: 2` throws; `loadPty` that rejects → `open` throws "unavailable"; env passed through does not contain `OPENCODE_TOKEN` when built by `sanitizedChildEnv`.
- [ ] **Step 2: Run, expect FAIL (module not found).**
- [ ] **Step 3: Implement** as specified. Lazy `await import('node-pty')` inside `loadPty` default.
- [ ] **Step 4: Run, expect PASS; commit.**

### Task 2: Guarded WebSocket endpoint

**Files:** Create `server/terminal/socket.ts`; Test `server/terminal/socket.test.ts`; Modify `server.ts`.

**Interfaces:**
- Consumes Task 1 `createTerminalManager`.
- Produces `attachTerminalSocket(server: http.Server, opts: { token: string | null; port: () => number; resolveCwd: (workspaceId: string) => string; env: NodeJS.ProcessEnv; manager?: TerminalManager }): void` — handles `upgrade` for path `/api/terminal/ws` only (other upgrades, e.g. Vite HMR, are left alone). Handshake refuses with HTTP 403 (Host not `127.0.0.1:<port>`/`localhost:<port>`, or Origin present and not `http://127.0.0.1:<port>`/`http://localhost:<port>`), 401 (token required and `x-opencode-token` header or `?token=` query missing/wrong), 400 (bad/absent workspace or `resolveCwd` throws), 503 (terminal unavailable / too many).
- Protocol: client→server JSON `{type:'input',data:string}` | `{type:'resize',cols,rows}`; server→client `{type:'output',data}` | `{type:'exit',code}`. Socket close kills that terminal. Messages larger than 64 KiB or non-JSON are ignored.

- [ ] **Step 1: Write failing tests** against a real `http.Server` + real `ws` client: good handshake echoes output of `echo ok`; bad Host header → 403; foreign Origin → 403; token required but missing → 401, wrong → 401, right → OK; unknown workspace → 400; closing the client socket makes `manager.count()` 0; a non-terminal upgrade path is not swallowed (socket stays open for another handler); resize hostile values keep the connection alive.
- [ ] **Step 2: Run, expect FAIL. Step 3: Implement** (`ws` with `noServer`, `maxPayload: 65536`). Mount in `server.ts` after `app.listen`, with `resolveCwd = resolveWorkspaceRoot` and `env = sanitizedChildEnv(process.env)`; kill all terminals on `server.close`/process exit.
- [ ] **Step 4: Run, expect PASS; commit.**

### Task 3: xterm client, registry and panel integration

**Files:** Create `src/lib/terminalRegistry.ts`, `src/components/TerminalView.tsx`; Test `src/lib/terminalProtocol.test.ts`; Modify `src/components/BottomPanel.tsx`, `vite.config.ts` (`ws: true` on `/api` proxy if a proxy exists), `src/index.css` (import xterm css).

**Interfaces:**
- Produces pure `terminalWsUrl(loc: {protocol:string; host:string}, workspace: string, cols: number, rows: number): string` (ws/wss by protocol) and `parseServerMessage(raw: string): {type:'output',data:string}|{type:'exit',code:number}|null`, plus `encodeInput(data)`/`encodeResize(cols, rows)`.
- Registry: `createTerminal(workspace) → id`, `attach(id, container)`, `closeTerminal(id)`, `listTerminals()`; xterm instance + socket owned by the registry so they persist while the view is unmounted.
- UI: Terminal tab shows terminal sub-tabs with `+` and close; theme follows CSS variables; refits on resize; message shown when no workspace is open or the server reports unavailable. The old exec-based view (AI/approved commands) moves to the Debug Console tab, retitled "Command log".

- [ ] **Steps:** failing protocol tests → implement → lint/build → commit.

### Task 4: Packaging, smoke test, e2e, docs

**Files:** Modify `scripts/build-server.mjs` (`external: ['vite','node-pty']`), `electron-builder.yml` (extraResources copy `node_modules/node-pty` into `dist-server/node_modules/node-pty`, excluding `src`, `deps`, `third_party`, `*.md`), `scripts/verify-package.mjs`, `scripts/smoke-server.mjs`, `README.md`.

- [ ] Smoke test: the bundled backend (with token) accepts a terminal WebSocket, echoes a command, refuses a foreign Origin and a missing token.
- [ ] Verify-package checks `resources/dist-server/node_modules/node-pty` has a loadable `.node` for the platform.
- [ ] Rebuild the Linux AppImage/deb; run the packaged app under xvfb and confirm the terminal works from the packaged backend and leaves no orphan shells after the app is killed.
- [ ] Playwright e2e on the dev server: type a command in the real terminal, see output; open a second terminal; switch tabs and come back (session preserved); close it; no console errors; screenshot review.
- [ ] Full `npm test`, `npm run lint`, `npm run build`, commit, push to `claude/pensive-johnson-7rjalm`.
