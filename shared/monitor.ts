export type GpuVendor = 'nvidia' | 'amd' | 'intel' | 'apple' | 'other';

export interface GpuSample {
  name: string;
  vendor: GpuVendor;
  driver: string | null;
  vramTotalGb: number | null;
  vramUsedGb: number | null;
  utilPct: number | null;
  tempC: number | null;
  pcie: { gen: number; width: number } | null;
}

export type RuntimeGpuStatus = 'gpu' | 'partial' | 'cpu' | 'idle' | 'unknown';

export interface RuntimeGpuUse {
  status: RuntimeGpuStatus;
  models: Array<{ name: string; sizeGb: number; vramGb: number }>;
}

export interface MonitorSnapshot {
  at: string;
  cpu: { loadPct: number; cores: number };
  ram: { usedGb: number; totalGb: number };
  gpus: GpuSample[];
  cudaVersion: string | null;
  runtime: RuntimeGpuUse & { provider: string; online: boolean };
}
