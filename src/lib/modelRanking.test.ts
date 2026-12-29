import test from 'node:test';
import assert from 'node:assert/strict';
import { rankModelsForHardware } from './modelRanking';
import type { CatalogModel } from '../types/ide';

function model(id: string, parametersB: number, sizeGb: number): CatalogModel {
  return {
    id,
    name: id,
    family: 'x',
    provider: 'x',
    ollamaTag: id,
    hfRepo: id,
    parametersB,
    parametersLabel: `${parametersB}B`,
    quantizations: [{ label: 'Q4_K_M', sizeGb, bitsPerWeight: 4.8 }],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 8192,
    license: 'mit',
    categories: ['general-coding'],
    runtimeCompatibility: ['ollama'],
    description: '',
    source: 'offline-index',
  };
}

const small = model('small-1.5b', 1.5, 1);
const mid = model('mid-7b', 7, 4.7);
const huge = model('huge-70b', 70, 42);

test('a 70B model is excluded on an 8 GB RAM machine and the 1.5B fits RAM', () => {
  const r = rankModelsForHardware([huge, small], { totalRamGb: 8, vramGb: null, freeDiskGb: 100 });
  assert.deepEqual(r.map((x) => x.model.id), ['small-1.5b']);
  assert.equal(r[0].fit.tier, 'fits-ram');
  assert.equal(r[0].quant, 'Q4_K_M');
});

test('with 12 GB VRAM the 7B ranks above the 1.5B and both fit the GPU', () => {
  const r = rankModelsForHardware([small, mid], { totalRamGb: 32, vramGb: 12, freeDiskGb: 100 });
  assert.deepEqual(r.map((x) => x.model.id), ['mid-7b', 'small-1.5b']);
  assert.equal(r[0].fit.tier, 'fits-gpu');
});

test('GPU-fitting models rank before RAM-only ones even when smaller', () => {
  const r = rankModelsForHardware([mid, small], { totalRamGb: 32, vramGb: 3, freeDiskGb: 100 });
  assert.equal(r[0].model.id, 'small-1.5b');
  assert.equal(r[0].fit.tier, 'fits-gpu');
});

test('empty catalog and unknown quantization do not throw', () => {
  assert.deepEqual(rankModelsForHardware([], { totalRamGb: 8, vramGb: null, freeDiskGb: null }), []);
  const odd = { ...small, defaultQuantization: 'NOPE' };
  assert.equal(rankModelsForHardware([odd], { totalRamGb: 8, vramGb: null, freeDiskGb: null }).length, 1);
});
