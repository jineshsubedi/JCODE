import type { GpuSample, RuntimeGpuUse } from '../../shared/monitor.ts';

const GB = 1024 ** 3;

function num(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const n = Number(raw.trim());
  return raw.trim() !== '' && Number.isFinite(n) ? n : null;
}

function gb(raw: string | undefined, unitBytes: number): number | null {
  const n = num(raw);
  return n === null ? null : Number(((n * unitBytes) / GB).toFixed(1));
}

/** Parses `nvidia-smi --query-gpu=name,driver_version,memory.total,memory.used,utilization.gpu,temperature.gpu,pcie.link.gen.current,pcie.link.width.current --format=csv,noheader,nounits`. */
export function parseNvidiaSmi(csv: string): GpuSample[] {
  const gpus: GpuSample[] = [];
  for (const line of csv.split('\n')) {
    const cols = line.split(',').map((c) => c.trim());
    if (cols.length < 8 || !cols[0]) continue;
    const gen = num(cols[6]);
    const width = num(cols[7]);
    gpus.push({
      name: cols[0],
      vendor: 'nvidia',
      driver: cols[1] || null,
      vramTotalGb: gb(cols[2], 1024 ** 2),
      vramUsedGb: gb(cols[3], 1024 ** 2),
      utilPct: num(cols[4]),
      tempC: num(cols[5]),
      pcie: gen !== null && width !== null ? { gen, width } : null,
    });
  }
  return gpus;
}

export function parseCudaVersion(smiHeader: string): string | null {
  return /CUDA Version:\s*([0-9]+(?:\.[0-9]+)?)/.exec(smiHeader)?.[1] ?? null;
}

export function parseAmdSysfs(f: {
  vendor: string;
  vramTotal?: string;
  vramUsed?: string;
  busyPct?: string;
  name?: string;
}): GpuSample | null {
  if (f.vendor.trim().toLowerCase() !== '0x1002') return null;
  return {
    name: f.name?.trim() || 'AMD Radeon GPU',
    vendor: 'amd',
    driver: null,
    vramTotalGb: gb(f.vramTotal, 1),
    vramUsedGb: gb(f.vramUsed, 1),
    utilPct: num(f.busyPct),
    tempC: null,
    pcie: null,
  };
}

interface CpuTimesLike {
  times: { user: number; nice: number; sys: number; idle: number; irq: number };
}

export function cpuLoadPercent(prev: CpuTimesLike[], curr: CpuTimesLike[]): number {
  let busy = 0;
  let total = 0;
  const n = Math.min(prev.length, curr.length);
  for (let i = 0; i < n; i++) {
    const a = prev[i].times;
    const b = curr[i].times;
    const idle = b.idle - a.idle;
    const all = b.user - a.user + (b.nice - a.nice) + (b.sys - a.sys) + (b.irq - a.irq) + idle;
    busy += all - idle;
    total += all;
  }
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Number(((busy / total) * 100).toFixed(1))));
}

export function parseOllamaPs(json: unknown): RuntimeGpuUse {
  const models = (json as { models?: unknown } | null)?.models;
  if (!Array.isArray(models)) return { status: 'unknown', models: [] };
  const mapped = models.map((m: { name?: string; size?: number; size_vram?: number }) => ({
    name: String(m?.name ?? 'model'),
    sizeGb: Number(((m?.size ?? 0) / GB).toFixed(2)),
    vramGb: Number(((m?.size_vram ?? 0) / GB).toFixed(2)),
  }));
  if (mapped.length === 0) return { status: 'idle', models: [] };
  const size = mapped.reduce((s, m) => s + m.sizeGb, 0);
  const vram = mapped.reduce((s, m) => s + m.vramGb, 0);
  const status = vram <= 0 ? 'cpu' : vram >= size * 0.98 ? 'gpu' : 'partial';
  return { status, models: mapped };
}

export function gpuQueryArgs(): string[] {
  return [
    '--query-gpu=name,driver_version,memory.total,memory.used,utilization.gpu,temperature.gpu,pcie.link.gen.current,pcie.link.width.current',
    '--format=csv,noheader,nounits',
  ];
}

function vendorFromName(name: string): GpuSample['vendor'] {
  if (/nvidia|geforce|quadro|rtx|gtx/i.test(name)) return 'nvidia';
  if (/amd|radeon/i.test(name)) return 'amd';
  if (/intel|iris|uhd|arc/i.test(name)) return 'intel';
  if (/apple/i.test(name)) return 'apple';
  return 'other';
}

/** Parses `Get-CimInstance Win32_VideoController | Select Name,DriverVersion | ConvertTo-Json`. VRAM is left null: AdapterRAM is capped at 4 GB and would mislead. */
export function parseWindowsVideoControllers(json: string): GpuSample[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return [];
  }
  const rows = Array.isArray(data) ? data : data ? [data] : [];
  return rows
    .filter((r): r is { Name: string; DriverVersion?: string } => typeof r?.Name === 'string' && r.Name.length > 0)
    .map((r) => ({
      name: r.Name,
      vendor: vendorFromName(r.Name),
      driver: r.DriverVersion ?? null,
      vramTotalGb: null,
      vramUsedGb: null,
      utilPct: null,
      tempC: null,
      pcie: null,
    }));
}
