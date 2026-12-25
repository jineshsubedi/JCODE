import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateHardwareFit } from './hardwareFit';

test('fits GPU when VRAM exceeds total quantized weights + KV cache + overhead', () => {
  const fit = calculateHardwareFit({
    parametersB: 7,
    bitsPerWeight: 4.8,
    contextWindow: 8192,
    totalRamGb: 32,
    vramGb: 12,
    diskFreeGb: 50,
  });
  assert.equal(fit.tier, 'fits-gpu');
  assert.equal(fit.diskSufficient, true);
  assert.ok(fit.kvCacheGb > 0);
  assert.ok(fit.totalRequiredGb > fit.weightsGb);
});

test('marks large model as exceeds memory when context + weights exceed RAM', () => {
  const fit = calculateHardwareFit({
    parametersB: 32,
    bitsPerWeight: 8.5,
    contextWindow: 32768,
    totalRamGb: 16,
    vramGb: null,
    diskFreeGb: 100,
  });
  assert.equal(fit.tier, 'exceeds');
});

test('accounts for KV cache scaling when context window increases', () => {
  const smallCtx = calculateHardwareFit({
    parametersB: 7,
    bitsPerWeight: 4.8,
    contextWindow: 4096,
    totalRamGb: 16,
    vramGb: null,
    diskFreeGb: 20,
  });
  const largeCtx = calculateHardwareFit({
    parametersB: 7,
    bitsPerWeight: 4.8,
    contextWindow: 32768,
    totalRamGb: 16,
    vramGb: null,
    diskFreeGb: 20,
  });
  assert.ok(largeCtx.kvCacheGb > smallCtx.kvCacheGb);
  assert.ok(largeCtx.totalRequiredGb > smallCtx.totalRequiredGb);
});

test('flags insufficient disk space when free space is below weights plus safety buffer', () => {
  const fit = calculateHardwareFit({
    parametersB: 7,
    bitsPerWeight: 4.8,
    contextWindow: 4096,
    totalRamGb: 32,
    vramGb: 12,
    diskFreeGb: 2.0,
  });
  assert.equal(fit.diskSufficient, false);
});
