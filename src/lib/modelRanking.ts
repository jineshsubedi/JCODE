import type { CatalogModel } from '../types/ide';
import { calculateHardwareFit, type FitResult, type FitTier } from './hardwareFit';

export interface RankedModel {
  model: CatalogModel;
  quant: string;
  fit: FitResult;
}

const TIER_ORDER: Record<FitTier, number> = { 'fits-gpu': 0, 'fits-ram': 1, tight: 2, exceeds: 3 };

/** Models that can run on this machine, best first: GPU fits, then RAM fits, then tight; bigger first within a tier. */
export function rankModelsForHardware(
  models: CatalogModel[],
  hw: { totalRamGb: number; vramGb: number | null; freeDiskGb: number | null }
): RankedModel[] {
  const ranked: RankedModel[] = [];
  for (const model of models) {
    const q = model.quantizations.find((x) => x.label === model.defaultQuantization) ?? model.quantizations[0];
    if (!q) continue;
    const fit = calculateHardwareFit({
      parametersB: model.parametersB,
      bitsPerWeight: q.bitsPerWeight,
      contextWindow: model.contextWindow,
      totalRamGb: hw.totalRamGb,
      vramGb: hw.vramGb,
      diskFreeGb: hw.freeDiskGb,
    });
    if (fit.tier === 'exceeds') continue;
    ranked.push({ model, quant: q.label, fit });
  }
  return ranked.sort(
    (a, b) => TIER_ORDER[a.fit.tier] - TIER_ORDER[b.fit.tier] || b.model.parametersB - a.model.parametersB
  );
}
