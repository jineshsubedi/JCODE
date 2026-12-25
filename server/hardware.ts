import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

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

  // Detect free disk space safely without shell
  let freeDiskGb: number | null = null;
  if (platform !== 'win32') {
    const dfOut = await tryExec('df', ['-Pk', process.cwd()]);
    if (dfOut) {
      const lines = dfOut.split('\n');
      if (lines.length >= 2) {
        const cols = lines[1].trim().split(/\s+/);
        const availKb = Number(cols[3]);
        if (Number.isFinite(availKb)) {
          freeDiskGb = Number((availKb / 1024 ** 2).toFixed(1));
        }
      }
    }
  }

  // Detect NVIDIA GPU via nvidia-smi if present
  let gpuName: string | null = null;
  let vramGb: number | null = null;
  const accelerators: string[] = ['CPU'];

  const nvidiaOut = await tryExec('nvidia-smi', [
    '--query-gpu=name,memory.total',
    '--format=csv,noheader,nounits',
  ]);
  if (nvidiaOut) {
    const first = nvidiaOut.split('\n')[0];
    const [name, memMb] = first.split(',').map((s) => s.trim());
    if (name) {
      gpuName = name;
      accelerators.unshift('CUDA');
    }
    const mb = Number(memMb);
    if (Number.isFinite(mb) && mb > 0) {
      vramGb = Number((mb / 1024).toFixed(1));
    }
  } else if (platform === 'darwin' && arch === 'arm64') {
    gpuName = 'Apple Silicon Unified GPU';
    vramGb = Number((totalRamGb * 0.72).toFixed(1));
    accelerators.unshift('Metal');
  }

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
