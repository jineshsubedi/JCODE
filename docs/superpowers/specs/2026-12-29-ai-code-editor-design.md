# OpenCode Studio: Local-First AI Code Editor (Design)

Status: draft for approval. Date: 2026-12-29.

## Intent and why

The owner wants a private code editor that replaces VS Code and Gemini IDE. Neither offers a marketplace of AI models that you download and run on your own hardware. The motivation is to cut paid subscriptions and to be ready for smaller models that run on low-end PCs and edge devices.

The product centre is a Claude-desktop-style experience (conversations, streaming chat, an agent that edits files with approval) powered only by local models. The marketplace shows only models that fit the user's machine, and installs them in one click. Beside it sits a real code editor.

Image studio and video studio are out of scope here and become later, separate projects.

## Goals

1. Installable desktop app for Windows (NSIS `.exe`) and Linux (`.AppImage`, `.deb`), built reproducibly in CI.
2. First-run onboarding: designation, interests, theme, coding languages. The answers drive recommended extensions and the starting theme.
3. Home screen after onboarding: CPU/RAM info, GPU info (model, VRAM, driver, CUDA/Vulkan/ROCm availability), a live monitor (CPU, RAM, GPU, VRAM), GPU connection status (whether the AI runtime is actually using the GPU), and models that fit this machine.
4. Claude-desktop-style local AI: conversation list, model picker limited to installed models, streaming, stop button, agent mode with diff approval. Marketplace models are tagged `chat-only` or `agent-capable` and ranked by fit.
5. A real editor: real terminal, language-server (LSP) support, themes, grammars and snippets.
6. Extensions: install the data-only parts of VS Code extensions from Open VSX (themes, TextMate grammars, snippets, language configuration), plus LSP server packages managed by the app.
7. Runs acceptably on low-end hardware (8 GB RAM, no discrete GPU).

## Non-goals

- Cloud AI and API keys. Removed entirely, including `@google/genai` and the Gemini `.env` leftovers.
- Running JavaScript VS Code extensions (no extension host). Possible future phase.
- Image studio, video studio, macOS packaging (macOS can follow because Electron supports it; it is not a target now).
- Full debugger parity. Launch presets stay; a basic Debug Adapter Protocol client is a later phase.

## Anti-goals (failure even if it technically works)

- The packaged app needs the user to install Node.js or run `npm`.
- The local server is reachable from the network (it currently listens on `0.0.0.0`; see Security).
- Any telemetry or network call the user did not trigger (marketplace queries and model downloads are user-triggered).
- Recommending a model that will not fit or will freeze the machine.

## Constraints

- Build on the existing stack: Electron shell, React, Monaco, Express backend, Zustand. No Code-OSS fork.
- Low-end friendly: no heavy always-on background services; installer size target under about 200 MB excluding models.
- Local AI runtimes: Ollama and llama.cpp (and any OpenAI-compatible local server) via the existing `server/runtimeProxy.ts`.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Evolve current app with own extension system | Light and fast to ship; no VS Code extension reuse |
| B | Fork Code-OSS | Full extension compatibility; heavy on low-end PCs, 300 MB+ installers, permanent upstream merging |
| **C (chosen)** | A, plus Open VSX data-only extensions, LSP and a real terminal | Light; gets most of what people use extensions for; JS extensions unsupported |

The owner chose C on 2026-12-29.

## Findings that shape the design

- The "desktop app" does not exist yet: `electron` and `electron-builder` are not dependencies, there is no build script, and the packaged server would start with `node --experimental-strip-types`, which assumes an external Node.
- `server.ts` binds `0.0.0.0` and exposes file write, terminal and git routes with no authentication. Fine for a developer laptop-only browser demo, unacceptable for an installed app.
- AI chat is local-only already (`/api/ai/chat`, `/api/ai/chat/stream`), including streaming and abort.
- Hardware detection exists (`server/hardware.ts`, `src/lib/hardwareFit.ts`) but is a snapshot, not a live monitor.
- The terminal is an allowlisted command runner (`server/terminalService.ts`), not an interactive shell.

## Design

### Architecture
Electron main process starts the backend in-process (or as a child using Electron's own Node via `ELECTRON_RUN_AS_NODE`), bundled to plain JavaScript with esbuild. The backend binds `127.0.0.1` on a random free port and requires a per-launch random token on every request. The renderer loads from that origin.

### Phase 0: Foundation
Remove Gemini leftovers; rename package; add `electron`, `electron-builder`, build scripts (`build:app`, `dist:win`, `dist:linux`); bundle the server; loopback plus token; GitHub Actions workflow producing Windows and Linux artifacts. Exit: install the `.exe` on Windows and the `.AppImage`/`.deb` on Linux, launch, open a folder, edit a file.

### Phase 1: Hardware home and live monitor
Use the `systeminformation` library for CPU, RAM, disk and GPU basics. For NVIDIA, read `nvidia-smi` for utilisation, VRAM, driver, CUDA version; for AMD on Linux, `rocm-smi`/sysfs; for Windows and Intel, fall back to what `systeminformation` and Vulkan enumeration give, and say "usage unavailable" honestly rather than inventing numbers. GPU connection status comes from the runtime itself (Ollama `/api/ps` reports VRAM-resident size; llama.cpp logs/flags), showing "GPU in use / CPU only". Live data is pushed to the UI roughly every second while the home screen is visible and paused otherwise.

### Phase 2: Onboarding and extension recommendations
Wizard with designation, interests, theme and languages. A local mapping table turns answers into recommended items (LSP servers, themes, snippet packs), shown as one-click installs, never auto-installed. Profile is stored locally and editable in Settings.

### Phase 3: Marketplace and Claude-style chat
Rank models by fit for this machine using the existing fit estimator. Add capability tags (`agent-capable` only for families known to support tool calling). One-click install via Ollama pull for now. Chat gets a conversation list and persistence; agent mode keeps diff approval.

### Phase 4: Real terminal
Interactive terminal in the bottom panel (xterm.js plus a pty). The AI agent's own commands remain allowlisted and approval-gated; the user's terminal is unrestricted because it is the user's.

### Phase 5: LSP and code intelligence
Spawn language servers per language on demand (TypeScript, Python, Go, Rust, C/C++ first), downloaded through the extension flow, bridged to Monaco. Inline completion from a small local model is a stretch item.

### Phase 6: Open VSX data extensions
Search and download `.vsix`, extract themes, grammars, snippets and language configs, load them in Monaco. Extensions that need code execution are shown as "not supported".

Each phase gets its own implementation plan; Phase 0 first.

## Calls I made (change any of these)

1. Backend runs inside the Electron app, not as a separate process the user manages.
2. Bind loopback with a per-launch token (replacing `0.0.0.0`).
3. Phase 1 relies on the user having Ollama installed (the app detects it and guides the install). Bundling llama.cpp so the app works standalone is a later improvement.
4. The user's interactive terminal is unrestricted; only AI-issued commands are gated.
5. Phase order: foundation, hardware home, onboarding, chat and marketplace, terminal, LSP, Open VSX.
6. macOS is not a target now.

## Open risks

- A pty needs a native module (`node-pty`) that must be rebuilt per platform in CI; if that proves painful, fall back to a pipe-based shell with limited interactivity.
- GPU usage telemetry on Windows for AMD/Intel is limited without vendor tools.
- Small local models may be poor at agent tool use; the capability tags and honest messaging mitigate this.
