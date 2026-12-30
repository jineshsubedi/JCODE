# OpenCode Studio

**A free, local-first AI IDE inspired by Visual Studio Code, Cursor, and Windsurf.**

OpenCode Studio combines a Monaco-powered code editor with local open-weight model management, hardware-aware memory sizing, Git source control, an approval-gated terminal, and an AI Assistant / Agent workbench—with zero mandatory subscriptions, no required API keys, and no telemetry.

---

## Key Features

- **VS Code-style workbench**: Activity Bar, Explorer with real filesystem CRUD and drag-and-drop, multi-tab Monaco Editor, Split Editor, Diff Editor, Markdown Preview, Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`), and light/dark themes.
- **Model Marketplace**: Dynamically queries Hugging Face Hub for GGUF coding models (`Qwen Coder`, `DeepSeek Coder`, `StarCoder2`, `CodeGemma`, `IBM Granite Code`, `Gemma`, `Llama`, embeddings) with honest offline fallback.
- **First-run profile**: the setup wizard asks your role, interests, languages and theme, then recommends matching extensions you can tick and enable.
- **Fully offline UI**: the editor (Monaco), its language workers and all fonts ship inside the app, so it never contacts a CDN.
- **Code intelligence (language servers)**: completion, hover, signature help, go-to-definition and error checking for TypeScript/JavaScript and Python, which you can install from inside the app (*Language Servers* in the command palette; it asks first, downloads from the npm registry and verifies pinned checksums). Go, Rust and C/C++ use `gopls`, `rust-analyzer` and `clangd` if they are on your PATH. Servers run only on your machine and are never taken from the folder you open. Not included yet: format-on-save, rename and find-references through the server, and code actions. TypeScript's built-in checker stays in use until its server is installed; installing one asks for a one-time reload.
- **Open VSX extensions (data only)**: in *Extensions → Open VSX* you can search the Open VSX registry and install the data parts of VS Code extensions: color themes (applied to the editor area), syntax grammars (TextMate, including languages the editor does not ship), snippets and language settings. Search and install only happen when you press the buttons; install asks first, downloads from open-vsx.org, checks the file against the registry's checksum, and keeps only the files the extension declares as themes, grammars, snippets or language settings. **Nothing from an extension is ever run**: extensions that need code (language servers, commands, debuggers) show as "not supported", and ones that mix data with code install only their data. Open VSX's signature files are not verified yet. Grammars for TypeScript/JavaScript/JSON/CSS/HTML are ignored because the editor's own services handle those.
- **Real terminal**: your own shell (bash/zsh on Linux, PowerShell on Windows) in the project folder, with multiple tabs that keep running while hidden. Commands the AI agent runs stay allowlisted and need your approval; they show in the *Command Log* tab.
- **Claude-style chat**: multiple saved conversations (new, switch, rename, delete), streaming replies, and per-model "Agent-capable" / "Chat only" tags with a warning when Agent mode is used with a chat-only model.
- **One-click model install**: confirm once and watch real download progress, speed and a working Cancel button (Ollama).
- **System & Models home**: a landing tab with CPU, RAM, GPU, driver and CUDA/ROCm/Vulkan details, a live CPU/RAM/GPU/VRAM monitor, whether the AI runtime is actually using the GPU, and the models that fit your machine.
- **Hardware-aware fit checks**: Reads real OS, CPU, RAM, disk, and GPU/VRAM info and estimates memory usage across weights, quantization, KV cache, and runtime overhead before you confirm any download.
- **Local AI runtimes**: Connect **Ollama**, **llama.cpp**, or any local **OpenAI-compatible** server (LM Studio, vLLM) on your own hardware.
- **Privacy & safety by default**: Workspace paths are confined to the active workspace folder, terminal commands run without a shell behind an allowlist and require explicit approval, and every model download or code diff requires confirmation.
- **Built-in developer tools**: Real Git staging/diff/commit, workspace-wide regex search, REST API Client, Local Store & Database Explorer, Debugger launch presets, and multi-stack Extensions catalog.
- **Desktop packaging ready**: Includes a sandboxed Electron wrapper (`electron/main.ts` and `electron/preload.ts`) for packaging native installers on Linux, Windows, and macOS.

---

## Download and Install

Installers are built by CI for every release (see the **Releases** page of the repository).

| Platform | File | How to install |
| --- | --- | --- |
| **Windows 10 / 11** | `OpenCode Studio Setup x.y.z.exe` | Double-click and follow the installer (you can choose the install folder). |
| **Linux (any distro)** | `OpenCode Studio-x.y.z.AppImage` | `chmod +x "OpenCode Studio-x.y.z.AppImage"` then run it. |
| **Debian / Ubuntu** | `opencode-studio_x.y.z_amd64.deb` | `sudo apt install ./opencode-studio_x.y.z_amd64.deb` |

No Node.js, npm or API key is needed to run the installed app. The app starts a private backend on a random localhost port and protects it with a per-launch secret token, so nothing on your network can reach it.

### Install a local AI runtime (for the AI features)

OpenCode Studio runs models on your own machine. Install [Ollama](https://ollama.com):

```bash
# Linux
curl -fsSL https://ollama.com/install.sh | sh
```

```powershell
# Windows
winget install --id Ollama.Ollama -e
```

Then pick a model that fits your hardware from the in-app **Model Marketplace** (for example `qwen2.5-coder:1.5b` on 8 GB RAM or less). [llama.cpp](https://github.com/ggml-org/llama.cpp) and any local OpenAI-compatible server (LM Studio, vLLM) also work.

---

## Build from Source

Requires **Node.js 22 LTS**, npm and Git.

```bash
git clone <your-repo-url> opencode-studio
cd opencode-studio
npm ci
npm run dev          # development server at http://127.0.0.1:3000
npm run dist:linux   # builds .AppImage and .deb into release/
npm run dist:win     # builds the Windows installer (run this on Windows)
```

See [`electron/README.md`](./electron/README.md) for how the desktop shell and the private backend fit together.

---

## Configuring Local AI Runtimes

Open **Runtime Manager** (from the Status Bar, Command Palette, or Extensions tab) to configure and test your local inference engine:

| Runtime | Default Local Endpoint | Notes |
| --- | --- | --- |
| **Ollama** | `http://127.0.0.1:11434` | Easiest setup; supports pull, version detection, and model listing |
| **llama.cpp** | `http://127.0.0.1:8080` | Run `llama-server -m model.gguf --port 8080 -ngl 35` |
| **OpenAI-compatible** | `http://127.0.0.1:1234` | Works with LM Studio, vLLM, or local servers exposing `/v1/models` |

### Choosing a Free Coding Model

| System Memory | Recommended Model | Use Case |
| --- | --- | --- |
| 4–8 GB RAM | `qwen2.5-coder:1.5b` / `starcoder2:3b` | Fast inline completion & light chat |
| 8–16 GB RAM | `qwen2.5-coder:7b` / `granite-code:8b` | Balanced refactoring, tests, and chat |
| 16–32 GB RAM / VRAM | `qwen2.5-coder:14b` / `deepseek-coder-v2:16b` | Repo understanding & agentic workflows |
| Embeddings | `nomic-embed-text:latest` | Local semantic code search |

OpenCode Studio computes estimated total memory (`weights + KV cache + runtime overhead`) against your detected hardware before showing the download confirmation dialog.

---

## Usage Guide

### 1. Onboarding Wizard
On first launch, follow the 7-step setup wizard to inspect your hardware, select a local AI runtime, review hardware-matched models, and open your starter workspace. You can skip directly to the editor anytime by clicking **Skip** or visiting `http://localhost:3000/?autostart=1`, and relaunch the wizard from **Settings** or the Command Palette.

### 2. Workspaces & File Explorer
- A starter workspace (`acme-auth-service`) is seeded under `./workspaces/` with TypeScript, tests, SQL schema docs, and an initialized Git repo.
- Use the Explorer icons to create files/folders, rename inline, delete, filter by filename, or drag and drop files into folders.
- Create additional TypeScript, Python, or empty workspaces using the **+** button beside the workspace selector.

### 3. Editing, Split View & Diff Review
- Edit files with Monaco (syntax highlighting, folding, multi-cursor, minimap, breadcrumbs).
- Save changes to disk with `Ctrl+S` / `Cmd+S` or the toolbar Save button.
- Toggle **Split Editor** for side-by-side editing or **Markdown Preview** when viewing `.md` files.
- Right-click inside the editor to run **Ask AI About Selection** or **Preview Refactor Diff**, which opens a side-by-side Monaco Diff Editor requiring explicit **Approve and Apply** before modifying disk files.

### 4. AI Assistant & Agent Mode
- Switch between **Chat** and **Agent** in the right-hand panel.
- The context manager ranks open files, selections, and query matches to stay within your configured token budget rather than sending the whole repository.
- Open the wrench icon to inspect all 13 agent tools (`read_file`, `write_file`, `edit_file`, `delete_file`, `search_files`, `list_directory`, `execute_terminal`, `install_dependency`, `run_tests`, `git_status`, `git_diff`, `git_commit`, `inspect_project`) and their approval requirements.

### 5. Extensions & Stack DevTools
- Open the **Extensions** icon in the Activity Bar to search, filter by stack, install/enable, or disable popular devtools across Web/JS, React/Vue/Angular/Svelte, Python, Go/Rust/C++, Java/Kotlin/.NET, PHP/Ruby/Mobile, Databases, DevOps/Cloud, API/Docs, Security, and Local AI.
- Extensions with companion CLI tools include a copyable setup command to install the real local binary or language server on your machine.
- Built-in interactive tabs (**REST Client**, **Database Explorer**, **Runtime Manager**) open directly from their extension cards.

### 6. Terminal, Problems & Source Control
- **Terminal**: Type allowlisted commands (`ls`, `pwd`, `node`, `npm`, `npx`, `git`, `cat`, `echo`, `mkdir`, `touch`, `find`, `grep`, `wc`, `head`, `tail`, `whoami`, `uname`). Each command prompts for approval when **Approve terminal commands** is enabled in Settings.
- **Problems**: Live offline syntax and hygiene checks (JSON validity, unbalanced braces/parentheses, `console.log` warnings, `TODO`/`FIXME` notes).
- **Source Control**: Stage/unstage files, view live `git diff` tabs, and commit with a message.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Shift+P` / `Cmd+Shift+P` | Open Command Palette |
| `Ctrl+S` / `Cmd+S` | Save active file |
| `Ctrl+B` / `Cmd+B` | Toggle sidebar |
| `` Ctrl+` `` / `` Cmd+` `` | Toggle bottom panel |
| `Alt+Click` | Add multi-cursor in Monaco |

---

## Development & Verification Commands

```bash
# Start full-stack dev server (Express + Vite)
npm run dev

# Build production web bundle
npm run build

# Type-check codebase
npm run lint

# Run all unit tests
npm test

# Try the UI without Ollama or a GPU (fake Ollama on 127.0.0.1:11434)
node scripts/dev-fake-ollama.mjs

# Bundle the backend and check it starts and enforces its token
npm run build && npm run build:server && npm run smoke:server
```

---

## Privacy & Security Architecture

- **No telemetry** and no mandatory accounts, cloud connections or API keys.
- **Localhost only**: the backend binds `127.0.0.1`, rejects foreign `Host` headers and, in the installed app, requires a per-launch secret token.
- **Local persistence** is stored in `.opencode/store.json` (settings, chat history, agent logs).
- **Strict path confinement** validates every filesystem and Git path against the active workspace root, blocking traversal and symlink escapes.
- **No shell injection**: backend Git and terminal services execute binaries via `execFile` without invoking a shell.
- **SSRF guards** restrict local runtime calls to known loopback inference ports and block private/metadata IP ranges in the REST Client.

---

## Troubleshooting

- **Ollama shows offline**: Make sure `ollama serve` is running locally and reachable at `http://127.0.0.1:11434`. Click **Check Runtime** in Runtime Manager.
- **Model exceeds memory**: Pick a smaller parameter size or quantization (`Q4_K_M`), or reduce the context window in Runtime Manager.
- **Terminal rejects a command**: The web sandbox disables shell operators (`;`, `|`, `&&`, `` ` ``, `$()`) and restricts binaries to the safe allowlist. Run one command at a time.
- **Port 3000 already in use (source builds)**: Start with `PORT=3001 npm run dev`. The installed app picks a free port automatically.
- **"OpenCode Studio could not start"**: The local backend failed to launch. Reinstall, and check that no security software blocks the app from listening on `127.0.0.1`.
