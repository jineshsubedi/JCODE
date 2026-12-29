import test from 'node:test';
import assert from 'node:assert/strict';
import { detectHardware } from './hardware.ts';

test('detectHardware reports free disk space cross-platform and a gpus array', async () => {
  const hw = await detectHardware();
  assert.ok(hw.freeDiskGb !== null && hw.freeDiskGb > 0, `freeDiskGb was ${hw.freeDiskGb}`);
  assert.ok(Array.isArray(hw.gpus));
  assert.ok(hw.accelerators.includes('CPU'));
  assert.ok(hw.totalRamGb > 0);
});

test('gpuName and vramGb describe the GPU with the most VRAM, or are null with no GPU', async () => {
  const hw = await detectHardware();
  if (hw.gpus.length === 0) {
    assert.equal(hw.gpuName, null);
    assert.equal(hw.vramGb, null);
  } else {
    const best = [...hw.gpus].sort((a, b) => (b.vramTotalGb ?? 0) - (a.vramTotalGb ?? 0))[0];
    assert.equal(hw.gpuName, best.name);
  }
});
