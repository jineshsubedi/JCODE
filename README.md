# OpenCode Studio

**A free, local-first AI IDE inspired by Visual Studio Code, Cursor, and Windsurf.**

OpenCode Studio combines a Monaco-powered code editor with local open-weight model management, hardware-aware memory sizing, Git source control, an approval-gated terminal, and an AI Assistant / Agent workbench—with zero mandatory subscriptions, no required API keys, and no telemetry.

---

## Key Features

- **VS Code-style workbench**: Activity Bar, Explorer with real filesystem CRUD and drag-and-drop, multi-tab Monaco Editor, Split Editor, Diff Editor, Markdown Preview, Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`), and light/dark themes.
- **Model Marketplace**: Dynamically queries Hugging Face Hub for GGUF coding models (`Qwen Coder`, `DeepSeek Coder`, `StarCoder2`, `CodeGemma`, `IBM Granite Code`, `Gemma`, `Llama`, embeddings) with honest offline fallback.
- **Hardware-aware fit checks**: Reads real OS, CPU, RAM, disk, and GPU/VRAM info and estimates memory usage across weights, quantization, KV cache, and runtime overhead before you confirm any download.
- **Local AI runtimes**: Connect **Ollama**, **llama.cpp**, or any local **OpenAI-compatible** server (LM Studio, vLLM) on your own hardware.
- **Privacy & safety by default**: Workspace paths are confined to the active workspace folder, terminal commands run without a shell behind an allowlist and require explicit approval, and every model download or code diff requires confirmation.
- **Built-in developer tools**: Real Git staging/diff/commit, workspace-wide regex search, REST API Client, Local Store & Database Explorer, Debugger launch presets, and multi-stack Extensions catalog.
- **Desktop packaging ready**: Includes a sandboxed Electron wrapper (`electron/main.ts` and `electron/preload.ts`) for packaging native installers on Linux, Windows, and macOS.

---

## Prerequisites

- **Node.js** `20.x` or `22.x` (LTS recommended) and **npm**
- **Git** (optional, required for Source Control features)
- **Local AI runtime** (optional—the IDE remains fully usable offline without AI):
  - [Ollama](https://ollama.com) (recommended)
  - [llama.cpp](https://github.com/ggml-org/llama.cpp) (`llama-server` / `llama-cli`)
  - [LM Studio](https://lmstudio.ai) or any local OpenAI-compatible server

---

## Installation

### Linux (Ubuntu / Debian / Fedora / Arch)

1. **Install system prerequisites:**

   ```bash
   # Ubuntu / Debian
   sudo apt update && sudo apt install -y git curl build-essential

   # Fedora
   sudo dnf install -y git curl gcc-c++ make

   # Arch Linux
   sudo pacman -S --needed git curl base-devel
   ```

2. **Install Node.js 22 (via [nvm](https://github.com/nvm-sh/nvm)):**

   ```bash
   curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
   source ~/.bashrc
   nvm install 22
   node -v
   ```

3. **Clone and install OpenCode Studio:**

   ```bash
   git clone <your-repo-url> opencode-studio
   cd opencode-studio
   npm install
   ```

4. **Install Ollama (optional, for local AI coding):**

   ```bash
   curl -fsSL https://ollama.com/install.sh | sh
   ollama serve &
   ollama pull qwen2.5-coder:7b
   ```

   *(On machines with 8 GB RAM or less, prefer `ollama pull qwen2.5-coder:1.5b` or `ollama pull starcoder2:3b`.)*

5. **Run OpenCode Studio:**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` in your browser.

---

### Windows (Windows 10 / 11)

1. **Install Node.js 22 LTS and Git:**
   - Download Node.js 22 LTS from [nodejs.org](https://nodejs.org) (or use `winget`):

   ```powershell
   winget install --id OpenJS.NodeJS.LTS -e
   winget install --id Git.Git -e
   ```

   Restart PowerShell after installation and verify:

   ```powershell
   node -v
   git --version
   ```

2. **Clone and install OpenCode Studio:**

   ```powershell
   git clone <your-repo-url> opencode-studio
   cd opencode-studio
   npm install
   ```

3. **Install Ollama for Windows (optional, for local AI coding):**

   ```powershell
   winget install --id Ollama.Ollama -e
   ollama pull qwen2.5-coder:7b
   ```

   NVIDIA GPUs (CUDA) are detected automatically when drivers are installed.

4. **Run OpenCode Studio:**

   ```powershell
   npm run dev
   ```

   Open `http://localhost:3000` in your browser.

---

### macOS (Apple Silicon & Intel)

1. **Install Homebrew, Node.js 22, and Git:**

   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   brew install node@22 git
   brew link --overwrite node@22
   node -v
   ```

2. **Clone and install OpenCode Studio:**

   ```bash
   git clone <your-repo-url> opencode-studio
   cd opencode-studio
   npm install
   ```

3. **Install Ollama for macOS (optional, uses Metal acceleration on Apple Silicon):**

   ```bash
   brew install --cask ollama
   open -a Ollama
   ollama pull qwen2.5-coder:7b
   ```

4. **Run OpenCode Studio:**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` in your browser.

---

## Packaging as a Desktop App (Electron)

OpenCode Studio includes a hardened Electron shell under `electron/` (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`).

1. Build the production frontend bundle:

   ```bash
   npm run build
   ```

2. Install Electron packaging tools locally:

   ```bash
   npm install -D electron electron-builder
   ```

3. Compile `electron/main.ts` and `electron/preload.ts` into `dist-electron/`, then run `electron-builder` to produce native installers:
   - **Linux**: `.AppImage` and `.deb`
   - **Windows**: `.exe` (NSIS installer)
   - **macOS**: `.dmg` (Apple Silicon & Intel)

See [`electron/README.md`](./electron/README.md) for the **complete Linux Electron installation, configuration, `.AppImage`/`.deb`/`.rpm` packaging, `.desktop` launcher, and troubleshooting guide**.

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

# Run pure logic unit tests
npx --yes tsx --test src/lib/hardwareFit.test.ts src/lib/contextManager.test.ts src/lib/diagnostics.test.ts
```

---

## Privacy & Security Architecture

- **No telemetry** and no mandatory accounts or cloud connections.
- **Local persistence** is stored in `.opencode/store.json` (settings, chat history, agent logs).
- **Strict path confinement** validates every filesystem and Git path against the active workspace root, blocking traversal and symlink escapes.
- **No shell injection**: backend Git and terminal services execute binaries via `execFile` without invoking a shell.
- **SSRF guards** restrict local runtime calls to known loopback inference ports and block private/metadata IP ranges in the REST Client.

---

## Troubleshooting

- **Ollama shows offline**: Make sure `ollama serve` is running locally and reachable at `http://127.0.0.1:11434`. Click **Check Runtime** in Runtime Manager.
- **Model exceeds memory**: Pick a smaller parameter size or quantization (`Q4_K_M`), or reduce the context window in Runtime Manager.
- **Terminal rejects a command**: The web sandbox disables shell operators (`;`, `|`, `&&`, `` ` ``, `$()`) and restricts binaries to the safe allowlist. Run one command at a time or use the Electron desktop build for full local shell access.
- **Port 3000 already in use**: Stop the conflicting process or start with `PORT=3001 npm run dev`.
