# Phase 1: Hardware Home and Live Monitor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the owner chose Native execution). Steps use checkbox syntax.

**Goal:** A "System & Models" home tab showing CPU/RAM/GPU details, a live monitor (CPU, RAM, GPU, VRAM), GPU connection status of the AI runtime, and the models that fit this machine.

**Architecture:** Pure parsers (tested with fixtures, because this box has no GPU) feed a server-side snapshot collector exposed at `GET /api/system/monitor`. The client polls it once a second only while the home tab is visible, keeps a 60-sample history, and renders cards with SVG sparklines.

**Tech Stack:** Node `os`/`fs`, `nvidia-smi`, Linux sysfs (AMD), Ollama `/api/ps`, React + Zustand, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-29-ai-code-editor-design.md` (Phase 1).

## Global Constraints

- Report only what can be measured: unknown values are `null` and shown as "unavailable", never invented.
- No new network calls other than the existing local runtime endpoint (already validated by `validateRuntimeEndpoint`).
- Polling only while the home tab is the active tab (spec: "paused otherwise"); about 1 sample per second.
- Works with no GPU, no Ollama and no `nvidia-smi` present (this container) without errors.

## Review Focus

1. Machine with no GPU and no runtime: page renders "CPU only", no errors, no NaN.
2. `nvidia-smi` printing `[N/A]` or `[Not Supported]` for a field: that field becomes `null`.
3. Two GPUs (integrated plus NVIDIA): both listed; VRAM used for fit is the largest dedicated one.
4. Ollama running but no model loaded: status "idle", not "CPU only".
5. Tab hidden or closed: polling stops (no timer leak).

---

### Task 1: Pure parsers
**Files:** Create `shared/monitor.ts` (types), `server/monitor/parsers.ts`, `server/monitor/parsers.test.ts`
**Interfaces (produces):**
- `GpuSample = { name: string; vendor: 'nvidia'|'amd'|'intel'|'apple'|'other'; driver: string|null; vramTotalGb: number|null; vramUsedGb: number|null; utilPct: number|null; tempC: number|null; pcie: {gen:number; width:number}|null }`
- `parseNvidiaSmi(csv: string): GpuSample[]` for query `name,driver_version,memory.total,memory.used,utilization.gpu,temperature.gpu,pcie.link.gen.current,pcie.link.width.current` (`csv,noheader,nounits`).
- `parseCudaVersion(smiHeader: string): string|null` (from `CUDA Version: 12.4`).
- `parseAmdSysfs(f: {vendor: string; vramTotal?: string; vramUsed?: string; busyPct?: string; name?: string}): GpuSample|null` (vendor `0x1002`; bytes to GB).
- `cpuLoadPercent(prev: CpuTimes[], curr: CpuTimes[]): number` (0-100 from `os.cpus()` times).
- `parseOllamaPs(json: unknown): RuntimeGpuUse` where `RuntimeGpuUse = { status: 'gpu'|'partial'|'cpu'|'idle'|'unknown'; models: Array<{name:string; sizeGb:number; vramGb:number}> }` (`size_vram` vs `size`).
- [ ] Write tests: nvidia fixture with two rows and one `[N/A]` temp gives `tempC === null`; CUDA header parses `12.4`; amd sysfs bytes convert; `cpuLoadPercent` of idle delta is 0 and fully busy is 100; ollama `{models:[]}` is `idle`, `size_vram===size` is `gpu`, `size_vram===0` is `cpu`, between is `partial`, malformed input is `unknown`.
- [ ] Run, watch fail; implement; run, pass; commit `feat(monitor): pure hardware parsers`.

### Task 2: Snapshot collector and endpoint
**Files:** Create `server/monitor/snapshot.ts`, `server/monitor/snapshot.test.ts`; modify `server.ts`
**Interfaces:** `collectSnapshot(deps?: {exec, readFile, osApi, runtimeFetch}): Promise<MonitorSnapshot>`; `MonitorSnapshot = { at: string; cpu: {loadPct: number; cores: number}; ram: {usedGb: number; totalGb: number}; gpus: GpuSample[]; cudaVersion: string|null; runtime: RuntimeGpuUse & {provider: string; online: boolean} }`. Route `GET /api/system/monitor`.
- [ ] Test with injected fakes: no `nvidia-smi` and no sysfs gives `gpus: []`; fake nvidia output gives one GPU and the CUDA version; runtime fetch failing gives `online:false, status:'unknown'`; CPU load is clamped to 0-100.
- [ ] Implement with `execFile` (no shell), 2 s timeouts, Ollama `/api/ps` only when provider is `ollama`; llama.cpp and OpenAI-compatible give `unknown`. Wire the route using `readLocalStore().settings`.
- [ ] Run suite; commit `feat(server): /api/system/monitor snapshot`.

### Task 3: Richer hardware profile
**Files:** Modify `server/hardware.ts` (+ test `server/hardware.test.ts`), `src/types/ide.ts`
- [ ] Test: `detectHardware()` returns `freeDiskGb > 0` on this machine (uses `fs.statfsSync` on the data dir, replacing `df` on `process.cwd()`), and `gpus` is an array.
- [ ] Add `gpus: GpuSample[]` and `accelerators` entries `ROCm` (rocm-smi present or amd sysfs) and `Vulkan` (`vulkaninfo` present); `gpuName`/`vramGb` come from the dedicated GPU with the most VRAM.
- [ ] Commit `feat(hardware): GPU list, accelerators, cross-platform free disk`.

### Task 4: Model ranking for this machine
**Files:** Create `src/lib/modelRanking.ts`, `src/lib/modelRanking.test.ts`
**Interfaces:** `rankModelsForHardware(models: CatalogModel[], hw: {totalRamGb:number; vramGb:number|null; freeDiskGb:number|null}): Array<{model: CatalogModel; quant: string; fit: FitResult}>` returning only non-`exceeds`, best first (fits-gpu, then fits-ram, then tight; larger parameters first within a tier), using each model's default quantization and `calculateHardwareFit`.
- [ ] Test: a 70B model on 8 GB RAM is excluded; a 1.5B model on 8 GB RAM is `fits-ram`; with 12 GB VRAM a 7B ranks above a 1.5B.
- [ ] Implement; commit `feat(models): rank catalog by hardware fit`.

### Task 5: Client polling and history
**Files:** Create `src/lib/monitorHistory.ts` (+ test), `src/hooks/useMonitor.ts`; modify `src/services/api.ts`
**Interfaces:** `pushSample<T>(history: T[], sample: T, max = 60): T[]`; `api.getMonitor(): Promise<MonitorSnapshot>`; `useMonitor(active: boolean): { snapshot: MonitorSnapshot|null; history: MonitorSnapshot[]; error: string|null }` (interval 1000 ms, cleared when `active` is false or on unmount; skips overlapping requests).
- [ ] Test `pushSample` caps at 60 and keeps order; implement; commit `feat(client): monitor polling hook`.

### Task 6: System & Models home tab
**Files:** Create `src/components/SystemHomeView.tsx`, `src/components/monitor/Sparkline.tsx`; modify `src/types/ide.ts` (`EditorTab.kind` adds `'system'`), `src/stores/useIdeStore.ts` (`openSpecialTab` kind union; auto-open on startup when no tab opened), `src/components/EditorPane.tsx` (route, tab icon), `src/components/CommandPalette.tsx`, `src/App.tsx` header button.
- [ ] Sections: Hardware (CPU model/cores, RAM, disk, OS), GPU (name, VRAM, driver, CUDA/ROCm/Vulkan/Metal, PCIe link), Live monitor (CPU, RAM, GPU util, VRAM sparklines with current values; "unavailable" text when null), AI runtime connection (provider, online, "GPU in use" / "Partly on GPU" / "CPU only" / "Idle" / "Unknown", loaded models with VRAM), Models that fit (top 6 from `rankModelsForHardware`, button to open the Marketplace).
- [ ] Use existing CSS variables and components style; empty/error/loading states drawn; respects light and dark theme.
- [ ] `npm run lint` clean; commit `feat(ui): System & Models home with live monitor`.

### Task 7: Verify in a browser
- [ ] Start `npm run dev`, load with Playwright (Chromium preinstalled) at 1440x900, open the System tab, assert no console errors and that CPU and RAM values render, take a screenshot and review it; confirm the request count to `/api/system/monitor` stops after switching tabs (Review Focus 5).
- [ ] Update README feature list line; commit `docs: mention System & Models home`.
