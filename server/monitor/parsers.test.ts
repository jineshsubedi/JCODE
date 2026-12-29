import test from 'node:test';
import assert from 'node:assert/strict';
import { cpuLoadPercent, parseAmdSysfs, parseCudaVersion, parseNvidiaSmi, parseOllamaPs, parseWindowsVideoControllers } from './parsers.ts';

const NVIDIA = [
  'NVIDIA GeForce RTX 4070, 551.23, 12282, 2048, 37, [N/A], 4, 16',
  'NVIDIA T400, 551.23, 4096, 100, [Not Supported], 55, 3, 8',
].join('\n');

test('parseNvidiaSmi reads two GPUs and turns [N/A] fields into null', () => {
  const g = parseNvidiaSmi(NVIDIA);
  assert.equal(g.length, 2);
  assert.equal(g[0].name, 'NVIDIA GeForce RTX 4070');
  assert.equal(g[0].vendor, 'nvidia');
  assert.equal(g[0].driver, '551.23');
  assert.equal(g[0].vramTotalGb, 12);
  assert.equal(g[0].vramUsedGb, 2);
  assert.equal(g[0].utilPct, 37);
  assert.equal(g[0].tempC, null);
  assert.deepEqual(g[0].pcie, { gen: 4, width: 16 });
  assert.equal(g[1].utilPct, null);
  assert.equal(g[1].tempC, 55);
});

test('parseNvidiaSmi ignores empty and garbage output', () => {
  assert.deepEqual(parseNvidiaSmi(''), []);
  assert.deepEqual(parseNvidiaSmi('NVIDIA-SMI has failed because it could not communicate with the driver'), []);
});

test('parseCudaVersion finds the version in the nvidia-smi header', () => {
  assert.equal(parseCudaVersion('| NVIDIA-SMI 551.23   Driver Version: 551.23   CUDA Version: 12.4 |'), '12.4');
  assert.equal(parseCudaVersion('nothing here'), null);
});

test('parseAmdSysfs converts bytes to GB and rejects non-AMD vendors', () => {
  const gpu = parseAmdSysfs({
    vendor: '0x1002',
    vramTotal: String(8 * 1024 ** 3),
    vramUsed: String(2 * 1024 ** 3),
    busyPct: '41',
    name: 'Radeon RX 6600',
  });
  assert.equal(gpu?.vendor, 'amd');
  assert.equal(gpu?.vramTotalGb, 8);
  assert.equal(gpu?.vramUsedGb, 2);
  assert.equal(gpu?.utilPct, 41);
  assert.equal(parseAmdSysfs({ vendor: '0x10de' }), null);
});

const t = (user: number, idle: number) => ({ times: { user, nice: 0, sys: 0, idle, irq: 0 } });

test('cpuLoadPercent is 0 when only idle grew and 100 when only busy grew', () => {
  assert.equal(cpuLoadPercent([t(0, 0)], [t(0, 100)]), 0);
  assert.equal(cpuLoadPercent([t(0, 0)], [t(100, 0)]), 100);
  assert.equal(cpuLoadPercent([t(0, 0)], [t(0, 0)]), 0);
});

test('parseOllamaPs classifies GPU residency', () => {
  const gb = 1024 ** 3;
  assert.equal(parseOllamaPs({ models: [] }).status, 'idle');
  assert.equal(parseOllamaPs({ models: [{ name: 'a', size: 4 * gb, size_vram: 4 * gb }] }).status, 'gpu');
  assert.equal(parseOllamaPs({ models: [{ name: 'a', size: 4 * gb, size_vram: 0 }] }).status, 'cpu');
  assert.equal(parseOllamaPs({ models: [{ name: 'a', size: 4 * gb, size_vram: 2 * gb }] }).status, 'partial');
  assert.equal(parseOllamaPs('nope').status, 'unknown');
});

test('parseWindowsVideoControllers handles one object, an array, and junk', () => {
  const one = parseWindowsVideoControllers('{"Name":"Intel(R) UHD Graphics 620","DriverVersion":"27.20"}');
  assert.equal(one[0].vendor, 'intel');
  assert.equal(one[0].vramTotalGb, null);
  const many = parseWindowsVideoControllers('[{"Name":"NVIDIA GeForce GTX 1650"},{"Name":"AMD Radeon(TM) Graphics"}]');
  assert.deepEqual(many.map((g) => g.vendor), ['nvidia', 'amd']);
  assert.deepEqual(parseWindowsVideoControllers('not json'), []);
});
