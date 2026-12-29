import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import type { GpuSample } from '../shared/monitor.ts';
import { gpuQueryArgs, parseAmdSysfs, parseNvidiaSmi, parseWindowsVideoControllers } from './monitor/parsers.ts';
import { DATA_ROOT } from './security.ts';

const execFileAsync = promisify(execFile);

export interface HardwareProfile {
  os: string;
  platform: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  totalRamGb: number;
  freeRamGb: number;
  freeDiskGb: number | null;
  gpuName: string | null;
  vramGb: number | null;
  gpus: GpuSample[];
  accelerators: string[];
  detectedBinaries: {
    ollama: string | null;
    llamaCpp: string | null;
    git: string | null;
    node: string;
  };
  detectedAt: string;
}

async function tryExec(cmd: string, args: string[], timeout = 2500): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

export async function detectHardware(): Promise<HardwareProfile> {
  const cpus = os.cpus();
  const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(1));
  const platform = os.platform();
  const arch = os.arch();

  const osLabel =
    platform === 'darwin'
      ? `macOS ${os.release()}`
      : platform === 'win32'
        ? `Windows ${os.release()}`
        : `Linux ${os.release()}`;

  // Free disk space where models and data live (cross-platform, no subprocess)
  let freeDiskGb: number | null = null;
  try {
    let dir = DATA_ROOT;
    while (!fs.existsSync(dir) && path.dirname(dir) !== dir) dir = path.dirname(dir);
    const st = fs.statfsSync(dir);
    freeDiskGb = Number(((st.bavail * st.bsize) / 1024 ** 3).toFixed(1));
  } catch {
    freeDiskGb = null;
  }

  const accelerators: string[] = ['CPU'];
  let gpus: GpuSample[] = [];

  const nvidiaOut = await tryExec('nvidia-smi', gpuQueryArgs());
  if (nvidiaOut) {
    gpus = parseNvidiaSmi(nvidiaOut);
    if (gpus.length > 0) accelerators.unshift('CUDA');
  }
  if (platform === 'linux') {
    try {
      for (const n of fs.readdirSync('/sys/class/drm').filter((x) => /^card\d+$/.test(x))) {
        const d = `/sys/class/drm/${n}/device`;
        const read = (f: string) => {
          try {
            return fs.readFileSync(`${d}/${f}`, 'utf8').trim();
          } catch {
            return undefined;
          }
        };
        const amd = parseAmdSysfs({
          vendor: read('vendor') ?? '',
          vramTotal: read('mem_info_vram_total'),
          vramUsed: read('mem_info_vram_used'),
          busyPct: read('gpu_busy_percent'),
          name: read('product_name'),
        });
        if (amd) gpus.push(amd);
      }
    } catch {
      // no DRM subsystem (containers, WSL)
    }
  }
  if (platform === 'win32' && gpus.length === 0) {
    const win = await tryExec('powershell', [
      '-NoProfile',
      '-Command',
      'Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion | ConvertTo-Json',
    ]);
    if (win) gpus = parseWindowsVideoControllers(win);
  }
  if (platform === 'darwin' && arch === 'arm64') {
    gpus.push({
      name: 'Apple Silicon Unified GPU',
      vendor: 'apple',
      driver: null,
      vramTotalGb: Number((totalRamGb * 0.72).toFixed(1)),
      vramUsedGb: null,
      utilPct: null,
      tempC: null,
      pcie: null,
    });
    accelerators.unshift('Metal');
  }
  if (gpus.some((g) => g.vendor === 'amd')) accelerators.unshift('ROCm');
  const [rocm, vulkan] = await Promise.all([tryExec('rocm-smi', ['--showproductname']), tryExec('vulkaninfo', ['--summary'])]);
  if (rocm && !accelerators.includes('ROCm')) accelerators.unshift('ROCm');
  if (vulkan) accelerators.push('Vulkan');

  const best = [...gpus].sort((a, b) => (b.vramTotalGb ?? 0) - (a.vramTotalGb ?? 0))[0];
  const gpuName: string | null = best?.name ?? null;
  const vramGb: number | null = best?.vramTotalGb ?? null;

  const [ollamaVersion, llamaVersion, gitVersion] = await Promise.all([
    tryExec('ollama', ['--version']),
    tryExec('llama-cli', ['--version']),
    tryExec('git', ['--version']),
  ]);

  return {
    os: osLabel,
    platform,
    arch,
    cpuModel: cpus[0]?.model?.trim() ?? 'Unknown CPU',
    cpuCores: cpus.length,
    totalRamGb,
    freeRamGb,
    freeDiskGb,
    gpuName,
    vramGb,
    gpus,
    accelerators,
    detectedBinaries: {
      ollama: ollamaVersion,
      llamaCpp: llamaVersion,
      git: gitVersion,
      node: process.version,
    },
    detectedAt: new Date().toISOString(),
  };
}
