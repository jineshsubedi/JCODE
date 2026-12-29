import { useMemo } from 'react';
import { Cpu, MemoryStick, MonitorCog, Plug, Download } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { useMonitor } from '../hooks/useMonitor';
import { rankModelsForHardware } from '../lib/modelRanking';
import { Sparkline } from './monitor/Sparkline';
import type { GpuSample, RuntimeGpuStatus } from '../../shared/monitor';

const RUNTIME_LABEL: Record<RuntimeGpuStatus, { text: string; tone: string }> = {
  gpu: { text: 'GPU in use', tone: 'text-[var(--color-nominal)]' },
  partial: { text: 'Partly on GPU, partly on CPU', tone: 'text-[var(--color-caution)]' },
  cpu: { text: 'CPU only (model is not using the GPU)', tone: 'text-[var(--color-caution)]' },
  idle: { text: 'Idle (no model loaded)', tone: 'text-[var(--color-ink-secondary)]' },
  unknown: { text: 'Unknown (this runtime does not report it)', tone: 'text-[var(--color-ink-muted)]' },
};

const fmtPct = (v: number | null) => (v === null ? 'Unavailable' : `${Math.round(v)}%`);
const fmtGb = (v: number | null) => (v === null ? 'Unavailable' : `${v.toFixed(1)} GB`);

function bestGpu(gpus: GpuSample[]): GpuSample | null {
  return [...gpus].sort((a, b) => (b.vramTotalGb ?? 0) - (a.vramTotalGb ?? 0))[0] ?? null;
}

function Tile(props: { label: string; value: string; values: Array<number | null>; max: number; color: string }) {
  return (
    <div className="space-y-2 rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-3">
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-[var(--color-ink-secondary)]">{props.label}</span>
        <span className="tabular-nums text-sm font-semibold text-[var(--color-ink-primary)]">{props.value}</span>
      </div>
      <Sparkline values={props.values} max={props.max} color={props.color} />
    </div>
  );
}

function Card(props: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
        {props.icon}
        {props.title}
      </h2>
      <div className="space-y-1 text-xs text-[var(--color-ink-secondary)]">{props.children}</div>
    </section>
  );
}

export function SystemHomeView() {
  const hardware = useIdeStore((s) => s.hardware);
  const settings = useIdeStore((s) => s.settings);
  const catalog = useIdeStore((s) => s.catalogModels);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const requestDownloadModel = useIdeStore((s) => s.requestDownloadModel);
  const { snapshot, history, error } = useMonitor(true);

  const gpu = snapshot ? bestGpu(snapshot.gpus) : null;
  const ranked = useMemo(
    () =>
      hardware
        ? rankModelsForHardware(catalog, {
            totalRamGb: hardware.totalRamGb,
            vramGb: hardware.vramGb,
            freeDiskGb: hardware.freeDiskGb,
          }).slice(0, 6)
        : [],
    [catalog, hardware]
  );
  const runtime = snapshot?.runtime;
  const runtimeLabel = runtime ? RUNTIME_LABEL[runtime.status] : null;

  const series = (pick: (s: (typeof history)[number]) => number | null) => history.map(pick);
  const gpuOf = (s: (typeof history)[number]) => bestGpu(s.gpus);

  return (
    <div className="h-full min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--color-canvas)]">
      <div className="mx-auto w-full max-w-5xl space-y-6 p-6 pb-12">
        <div className="border-b border-[var(--color-border-hairline)] pb-5">
          <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-ink-primary)]">
            System &amp; Models
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
            What this machine can run, how busy it is right now, and which local models fit it.
          </p>
        </div>

        {/* Hardware */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card icon={<Cpu className="h-4 w-4" />} title="Processor">
            <p className="text-[var(--color-ink-primary)]">{hardware?.cpuModel ?? 'Detecting...'}</p>
            <p>{hardware ? `${hardware.cpuCores} threads, ${hardware.arch}` : ''}</p>
            <p>{hardware?.os}</p>
          </Card>
          <Card icon={<MemoryStick className="h-4 w-4" />} title="Memory and disk">
            <p className="text-[var(--color-ink-primary)]">{hardware ? `${hardware.totalRamGb} GB RAM` : 'Detecting...'}</p>
            <p>{hardware ? `${hardware.freeRamGb} GB free right now` : ''}</p>
            <p>{hardware?.freeDiskGb != null ? `${hardware.freeDiskGb} GB free for models` : 'Free disk unavailable'}</p>
          </Card>
          <Card icon={<MonitorCog className="h-4 w-4" />} title="Graphics">
            {hardware && hardware.gpus.length === 0 && (
              <p className="text-[var(--color-ink-primary)]">No dedicated GPU detected. Models will run on the CPU.</p>
            )}
            {hardware?.gpus.map((g) => (
              <div key={g.name} className="pb-1">
                <p className="text-[var(--color-ink-primary)]">{g.name}</p>
                <p>
                  {fmtGb(g.vramTotalGb)} VRAM
                  {g.driver ? `, driver ${g.driver}` : ''}
                  {g.pcie ? `, PCIe Gen${g.pcie.gen} x${g.pcie.width}` : ''}
                </p>
              </div>
            ))}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {hardware?.accelerators.map((a) => (
                <span
                  key={a}
                  className="rounded border border-[var(--color-border-strong)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-ink-secondary)]"
                >
                  {a}
                  {a === 'CUDA' && snapshot?.cudaVersion ? ` ${snapshot.cudaVersion}` : ''}
                </span>
              ))}
            </div>
          </Card>
        </div>

        {/* Live monitor */}
        <section aria-label="Live monitor" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-ink-primary)]">Live monitor</h2>
            {error && <span className="text-xs text-[var(--color-caution)]">Monitor unavailable: {error}</span>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile
              label="CPU load"
              value={snapshot ? fmtPct(snapshot.cpu.loadPct) : '...'}
              values={series((s) => s.cpu.loadPct)}
              max={100}
              color="var(--color-accent)"
            />
            <Tile
              label="Memory used"
              value={snapshot ? `${snapshot.ram.usedGb} / ${snapshot.ram.totalGb} GB` : '...'}
              values={series((s) => s.ram.usedGb)}
              max={snapshot?.ram.totalGb ?? 1}
              color="var(--color-nominal)"
            />
            <Tile
              label="GPU load"
              value={snapshot ? (gpu ? fmtPct(gpu.utilPct) : 'No GPU') : '...'}
              values={series((s) => gpuOf(s)?.utilPct ?? null)}
              max={100}
              color="var(--color-caution)"
            />
            <Tile
              label="VRAM used"
              value={
                snapshot
                  ? gpu
                    ? gpu.vramUsedGb === null
                      ? 'Unavailable'
                      : `${gpu.vramUsedGb.toFixed(1)} / ${fmtGb(gpu.vramTotalGb)}`
                    : 'No GPU'
                  : '...'
              }
              values={series((s) => gpuOf(s)?.vramUsedGb ?? null)}
              max={gpu?.vramTotalGb ?? 1}
              color="var(--color-danger)"
            />
          </div>
        </section>

        {/* AI runtime connection */}
        <Card icon={<Plug className="h-4 w-4" />} title="AI runtime connection">
          <p>
            <span className="text-[var(--color-ink-primary)]">{settings.runtimeProvider}</span> at {settings.runtimeEndpoint}:{' '}
            <span className={runtime?.online ? 'text-[var(--color-nominal)]' : 'text-[var(--color-caution)]'}>
              {runtime ? (runtime.online ? 'online' : 'not reachable') : 'checking...'}
            </span>
          </p>
          {runtime?.online && runtimeLabel && <p className={runtimeLabel.tone}>{runtimeLabel.text}</p>}
          {runtime?.models.map((m) => (
            <p key={m.name}>
              {m.name}: {m.vramGb.toFixed(1)} of {m.sizeGb.toFixed(1)} GB on GPU
            </p>
          ))}
          {runtime && !runtime.online && (
            <button
              type="button"
              onClick={() => openSpecialTab('runtime', 'Runtime Manager')}
              className="mt-1 rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-xs text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
            >
              Open Runtime Manager
            </button>
          )}
        </Card>

        {/* Models that fit */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-ink-primary)]">Models that fit this machine</h2>
            <button
              type="button"
              onClick={() => openSpecialTab('marketplace', 'Model Marketplace')}
              className="text-xs text-[var(--color-accent)] hover:underline"
            >
              Browse the marketplace
            </button>
          </div>
          {ranked.length === 0 ? (
            <p className="rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-4 text-xs text-[var(--color-ink-secondary)]">
              {catalog.length === 0
                ? 'Loading the model catalog...'
                : 'No catalog model fits this machine at its default quantization. Try the marketplace for smaller options.'}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border-hairline)] rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)]">
              {ranked.map(({ model, quant, fit }) => (
                <li key={model.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-[var(--color-ink-primary)]">{model.name}</p>
                    <p className="text-xs text-[var(--color-ink-secondary)]">
                      {model.parametersLabel} · {quant} · needs about {fit.totalRequiredGb.toFixed(1)} GB · {fit.label}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => requestDownloadModel(model)}
                    className="flex shrink-0 items-center gap-1.5 rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Install
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
