# OpenCode Studio — Complete Linux Electron Setup & Packaging Guide

This guide walks through installing, configuring, running, and packaging **OpenCode Studio** as a native Linux desktop app using Electron (`.AppImage`, `.deb`, and `.rpm`), with full local AI runtime integration (**Ollama** / **llama.cpp**).

---

## 1. Install Linux System Prerequisites

### Ubuntu / Debian (22.04 / 24.04+)
```bash
sudo apt update && sudo apt install -y \
  git curl build-essential \
  libgtk-3-0 libnotify4 libnss3 libxss1 libxtst6 \
  xdg-utils libatspi2.0-0 libuuid1 libsecret-1-0 \
  libnspr4 libgbm1 libdrm2 libxkbcommon0
```

> **Note for Ubuntu 24.04+ audio & AppImage libraries:**
> ```bash
> # ALSA library (t64 transition package on Ubuntu 24.04+)
> sudo apt install -y libasound2t64 || sudo apt install -y libasound2
>
> # Needed to run .AppImage binaries directly
> sudo apt install -y libfuse2t64 || sudo apt install -y libfuse2
> ```

### Fedora (39 / 40 / 41+)
```bash
sudo dnf install -y \
  git curl gcc-c++ make \
  gtk3 nss libXScrnSaver libXtst libnotify \
  alsa-lib mesa-libgbm libdrm libxkbcommon xdg-utils fuse-libs
```

### Arch Linux / Manjaro / EndeavourOS
```bash
sudo pacman -S --needed \
  git curl base-devel \
  gtk3 nss libxss libxtst libnotify \
  alsa-lib mesa libdrm libxkbcommon xdg-utils fuse2
```

---

## 2. Install Node.js 22 LTS & Project Dependencies

```bash
# Install nvm + Node 22
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.bashrc
nvm install 22
node -v   # Should print v22.x.x

# Inside the opencode-studio directory
npm install

# Install Electron & electron-builder as devDependencies
npm install -D electron electron-builder
```

---

## 3. Add Electron Scripts to `package.json`

Root `package.json` uses `"type": "module"` for Vite and Express, while `electron/tsconfig.json` compiles `electron/main.ts` and `electron/preload.ts` into CommonJS under `dist-electron/`.

Add these fields to your local `package.json`:

```json
{
  "main": "dist-electron/main.js",
  "scripts": {
    "electron:compile": "tsc -p electron/tsconfig.json && node -e \"require('fs').writeFileSync('dist-electron/package.json', JSON.stringify({type:'commonjs'}))\"",
    "electron:dev": "npm run electron:compile && NODE_ENV=development OPENCODE_DEV_URL=http://127.0.0.1:3000 electron .",
    "electron:start": "npm run build && npm run electron:compile && electron .",
    "electron:dist:linux": "npm run build && npm run electron:compile && electron-builder --linux AppImage deb",
    "electron:dist:rpm": "npm run build && npm run electron:compile && electron-builder --linux rpm"
  }
}
```

> Why write `dist-electron/package.json` with `{"type":"commonjs"}`?
> Because the root `package.json` declares `"type": "module"`. Marking `dist-electron/` as CommonJS ensures Electron loads `main.js` and `preload.js` cleanly with zero `ERR_REQUIRE_ESM` or `exports is not defined` errors.

*(Optional)* Add a `512x512` PNG icon at `build/icon.png` so `electron-builder` and the Linux window dock display your custom icon.

---

## 4. Run in Electron Development Mode

Open two terminals from the project root:

**Terminal 1 — Start the Vite + Express backend:**
```bash
npm run dev
```

**Terminal 2 — Compile & launch Electron:**
```bash
npm run electron:dev
```

Electron opens `http://127.0.0.1:3000` inside a sandboxed native window (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`) with DevTools detached.

---

## 5. Build & Install Native Linux Packages

Build the frontend, compile Electron main/preload, and generate installers in `release/`:

```bash
npm run electron:dist:linux
```

This uses `electron-builder.yml` at the project root and outputs:
- `release/OpenCode Studio-<version>.AppImage` (portable, works on almost any Linux distro)
- `release/opencode-studio_<version>_amd64.deb` (Debian / Ubuntu / Mint / Pop!_OS)

### Option A: Install the `.deb` package (Recommended for Ubuntu/Debian)
```bash
sudo apt install ./release/opencode-studio_*_amd64.deb
```
Launch from your application menu (**Development → OpenCode Studio**) or run:
```bash
opencode-studio
```

To uninstall later:
```bash
sudo apt remove opencode-studio
```

### Option B: Run the portable `.AppImage`
```bash
chmod +x ./release/OpenCode\ Studio-*.AppImage
./release/OpenCode\ Studio-*.AppImage
```

To move it into your user path cleanly:
```bash
mkdir -p ~/.local/bin
mv ./release/OpenCode\ Studio-*.AppImage ~/.local/bin/opencode-studio
```

### Option C: Create a Desktop Launcher (`.desktop` file for AppImage)
Create `~/.local/share/applications/opencode-studio.desktop`:

```ini
[Desktop Entry]
Name=OpenCode Studio
Comment=Free, local-first AI IDE
Exec=/home/YOUR_USERNAME/.local/bin/opencode-studio %F
Icon=/home/YOUR_USERNAME/.local/share/icons/opencode-studio.png
Terminal=false
Type=Application
Categories=Development;IDE;TextEditor;
StartupWMClass=opencode-studio
```

Register it with your desktop environment:
```bash
chmod +x ~/.local/share/applications/opencode-studio.desktop
update-desktop-database ~/.local/share/applications/
```

---

## 6. Connect Local AI Runtimes on Linux

OpenCode Studio never requires paid API keys or accounts.

### Ollama (Recommended)
```bash
curl -fsSL https://ollama.com/install.sh | sh

# Start Ollama (or enable systemd service: sudo systemctl enable --now ollama)
ollama serve &

# Pull a coding model matching your RAM/VRAM
ollama pull qwen2.5-coder:7b       # 8–16 GB RAM
# or: ollama pull qwen2.5-coder:1.5b  # 4–8 GB RAM / CPU-only laptops
# or: ollama pull deepseek-coder-v2:16b # 16–32 GB RAM / VRAM
```

Verify from terminal:
```bash
curl http://127.0.0.1:11434/api/tags
```

### llama.cpp (`llama-server`, optional)
```bash
llama-server -m ~/models/qwen2.5-coder-7b-instruct-q4_k_m.gguf \
  --host 127.0.0.1 --port 8080 -ngl 35 -c 8192
```
Then open **Runtime Manager** inside OpenCode Studio, select **llama.cpp**, and click **Check Runtime**.

---

## 7. Production Runtime Behavior

When launched in production (`electron .` or installed `.AppImage` / `.deb`):
1. Electron enforces a single-instance lock so opening the launcher twice focuses the existing window.
2. It checks if `http://127.0.0.1:3000` is already running. If not, it spawns the bundled `server.ts` backend automatically inside `app.getPath('userData')` (`~/.config/OpenCode Studio/`), using `ELECTRON_RUN_AS_NODE=1`.
3. Workspace files and `.opencode/store.json` stay strictly local to your user profile.
4. When you quit the app, Electron cleanly sends `SIGTERM` to stop the background backend process.

---

## 8. Linux Troubleshooting

### 1. Ubuntu 24.04 AppArmor / SUID Sandbox Error
If you see:
> `The SUID sandbox helper binary was found, but is not configured correctly` or `No usable sandbox!`

**Preferred fix (system package):** Install the `.deb` package, or fix ownership on an unpacked build:
```bash
sudo chown root:root /path/to/chrome-sandbox
sudo chmod 4755 /path/to/chrome-sandbox
```

**Alternative (user-only AppImage workaround):**
```bash
./OpenCode\ Studio-*.AppImage --no-sandbox
```
*(Only use `--no-sandbox` when running an AppImage on Ubuntu 24.04+ with restricted unprivileged user namespaces.)*

### 2. Wayland vs. X11 Scaling / Blurry Fonts
On GNOME/KDE Wayland sessions, pass Ozone flags for crisp native Wayland rendering:
```bash
opencode-studio --enable-features=UseOzonePlatform --ozone-platform=wayland
```
Or switch back to XWayland if you hit GPU driver glitches:
```bash
opencode-studio --ozone-platform=x11
```

### 3. Black Window or GPU Driver Flickering
Test with hardware acceleration disabled:
```bash
opencode-studio --disable-gpu
```

### 4. AppImage Fails with `dlopen(): error loading libfuse.so.2`
Install `libfuse2t64` (Ubuntu 24.04+) or `libfuse2` (Debian/Ubuntu 22.04), OR run without FUSE:
```bash
./OpenCode\ Studio-*.AppImage --appimage-extract-and-run
```

### 5. Port 3000 Already in Use
Run with a custom port:
```bash
PORT=3001 opencode-studio
```

---

## 9. Security Defaults

`electron/main.ts` enforces:
- `contextIsolation: true`
- `sandbox: true`
- `nodeIntegration: false`
- `webSecurity: true`
- `setWindowOpenHandler` & `will-navigate` deny untrusted navigation and route only `http:` / `https:` URLs to the system browser
- Minimal IPC surface exposed in `electron/preload.ts` (`openWorkspaceDialog`, `openExternal`, `platform`, `isDesktop`)
