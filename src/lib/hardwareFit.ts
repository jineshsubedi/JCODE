export interface FitInput {
  parametersB: number;
  bitsPerWeight: number;
  contextWindow: number;
  totalRamGb: number;
  vramGb: number | null;
  diskFreeGb: number | null;
}

export type FitTier = 'fits-gpu' | 'fits-ram' | 'tight' | 'exceeds';

export interface FitResult {
  weightsGb: number;
  kvCacheGb: number;
  runtimeOverheadGb: number;
  totalRequiredGb: number;
  tier: FitTier;
  label: string;
  reason: string;
  diskSufficient: boolean;
}

/**
 * Estimates whether a local quantized model will fit on available VRAM/RAM.
 * Accounts for weight memory, KV cache scaling with context window, and runtime overhead.
 */
export function calculateHardwareFit(input: FitInput): FitResult {
  const safeParams = Math.max(0.05, input.parametersB);
  const safeBits = Math.max(2, input.bitsPerWeight);
  const safeCtx = Math.max(512, input.contextWindow);

  // Weight footprint in GB (binary-decimal approximation matching GGUF sizes)
  const weightsGb = Number(((safeParams * safeBits) / 8).toFixed(2));

  // KV cache estimate scales with parameter size and context window (fp16 KV approx)
  const kvPer1kTokensGb = Math.max(0.03, Math.sqrt(safeParams) * 0.045);
  const kvCacheGb = Number(((safeCtx / 1024) * kvPer1kTokensGb).toFixed(2));

  // Runtime + OS scratch buffers
  const runtimeOverheadGb = Number((0.75 + safeParams * 0.06).toFixed(2));
  const totalRequiredGb = Number((weightsGb + kvCacheGb + runtimeOverheadGb).toFixed(2));

  const diskSufficient = input.diskFreeGb === null ? true : input.diskFreeGb >= weightsGb + 1.5;

  if (input.vramGb !== null && totalRequiredGb <= input.vramGb * 0.9) {
    return {
      weightsGb,
      kvCacheGb,
      runtimeOverheadGb,
      totalRequiredGb,
      tier: 'fits-gpu',
      label: 'Fits GPU',
      reason: `Estimated ${totalRequiredGb} GB total fits comfortably inside ${input.vramGb} GB VRAM.`,
      diskSufficient,
    };
  }

  if (totalRequiredGb <= input.totalRamGb * 0.72) {
    return {
      weightsGb,
      kvCacheGb,
      runtimeOverheadGb,
      totalRequiredGb,
      tier: 'fits-ram',
      label: 'Fits System RAM',
      reason: `Requires ${totalRequiredGb} GB total (${weightsGb} GB weights + ${kvCacheGb} GB KV + ${runtimeOverheadGb} GB overhead). Runs on CPU/RAM with ${input.totalRamGb} GB installed.`,
      diskSufficient,
    };
  }

  if (totalRequiredGb <= input.totalRamGb * 0.92) {
    return {
      weightsGb,
      kvCacheGb,
      runtimeOverheadGb,
      totalRequiredGb,
      tier: 'tight',
      label: 'Tight Fit',
      reason: `Needs ${totalRequiredGb} GB out of ${input.totalRamGb} GB RAM. Lower context window or pick a smaller quantization.`,
      diskSufficient,
    };
  }

  return {
    weightsGb,
    kvCacheGb,
    runtimeOverheadGb,
    totalRequiredGb,
    tier: 'exceeds',
    label: 'Exceeds Memory',
    reason: `Needs ~${totalRequiredGb} GB total, which exceeds ${input.totalRamGb} GB available system RAM.`,
    diskSufficient,
  };
}
