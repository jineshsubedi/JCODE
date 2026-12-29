import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GpuSample, MonitorSnapshot, RuntimeGpuStatus, RuntimeGpuUse } from '../../shared/monitor.ts';
import { checkRuntimeStatus } from '../runtimeProxy.ts';
import { readLocalStore } from '../store.ts';
import { validateRuntimeEndpoint } from '../security.ts';
import { cpuLoadPercent, parseAmdSysfs, parseCudaVersion, parseNvidiaSmi, parseOllamaPs } from './parsers.ts';

const execFileAsync = promisify(execFile);
const GB = 1024 ** 3;

export interface SnapshotDeps {
  exec: (cmd: string, args: string[]) => Promise<string | null>;
  readFile: (path: string) => string | null;
  listDrmCards: () => string[];
  cpus: () => Array<{ times: { user: number; nice: number; sys: number; idle: number; irq: number } }>;
  totalmem: () => number;
  freemem: () => number;
  runtime: () => Promise<RuntimeGpuUse & { provider: string; online: boolean }>;
}

export function gpuQueryArgs(): string[] {
  return [
    '--query-gpu=name,driver_version,memory.total,memory.used,utilization.gpu,temperature.gpu,pcie.link.gen.current,pcie.link.width.current',
    '--format=csv,noheader,nounits',
  ];
}

export function createSnapshotCollector(deps: SnapshotDeps): () => Promise<MonitorSnapshot> {
  let prev = deps.cpus();
  return async () => {
    const curr = deps.cpus();
    const loadPct = cpuLoadPercent(prev, curr);
    prev = curr;

    const [smiCsv, smiHeader, runtime] = await Promise.all([
      deps.exec('nvidia-smi', gpuQueryArgs()),
      deps.exec('nvidia-smi', []),
      deps.runtime(),
    ]);
    const gpus: GpuSample[] = smiCsv ? parseNvidiaSmi(smiCsv) : [];
    for (const dir of deps.listDrmCards()) {
      const amd = parseAmdSysfs({
        vendor: deps.readFile(`${dir}/vendor`) ?? '',
        vramTotal: deps.readFile(`${dir}/mem_info_vram_total`) ?? undefined,
        vramUsed: deps.readFile(`${dir}/mem_info_vram_used`) ?? undefined,
        busyPct: deps.readFile(`${dir}/gpu_busy_percent`) ?? undefined,
        name: deps.readFile(`${dir}/product_name`) ?? undefined,
      });
      if (amd) gpus.push(amd);
    }

    const totalGb = Number((deps.totalmem() / GB).toFixed(1));
    const usedGb = Number(((deps.totalmem() - deps.freemem()) / GB).toFixed(1));
    return {
      at: new Date().toISOString(),
      cpu: { loadPct, cores: curr.length },
      ram: { usedGb, totalGb },
      gpus,
      cudaVersion: smiHeader ? parseCudaVersion(smiHeader) : null,
      runtime,
    };
  };
}

async function tryExec(cmd: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout: 2500 });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

function readFileOrNull(p: string): string | null {
  try {
    return fs.readFileSync(p, 'utf8').trim();
  } catch {
    return null;
  }
}

function listDrmCards(): string[] {
  try {
    return fs
      .readdirSync('/sys/class/drm')
      .filter((n) => /^card\d+$/.test(n))
      .map((n) => `/sys/class/drm/${n}/device`);
  } catch {
    return [];
  }
}

async function runtimeUse(): Promise<RuntimeGpuUse & { provider: string; online: boolean }> {
  const { runtimeProvider: provider, runtimeEndpoint } = readLocalStore().settings;
  let status: RuntimeGpuStatus = 'unknown';
  let models: RuntimeGpuUse['models'] = [];
  let online = false;
  try {
    const endpoint = validateRuntimeEndpoint(runtimeEndpoint);
    if (provider === 'ollama') {
      const res = await fetch(`${endpoint}/api/ps`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        online = true;
        ({ status, models } = parseOllamaPs(await res.json()));
      }
    } else {
      online = (await checkRuntimeStatus(provider, runtimeEndpoint)).online;
    }
  } catch {
    online = false;
  }
  return { provider, online, status, models };
}

export function createDefaultCollector(): () => Promise<MonitorSnapshot> {
  return createSnapshotCollector({
    exec: tryExec,
    readFile: readFileOrNull,
    listDrmCards,
    cpus: () => os.cpus(),
    totalmem: () => os.totalmem(),
    freemem: () => os.freemem(),
    runtime: runtimeUse,
  });
}
