import test from 'node:test';
import assert from 'node:assert/strict';
import { createSnapshotCollector, type SnapshotDeps } from './snapshot.ts';

const GB = 1024 ** 3;
const cpu = (idle: number, user: number) => ({ model: 'x', speed: 1, times: { user, nice: 0, sys: 0, idle, irq: 0 } });

function deps(over: Partial<SnapshotDeps> = {}): SnapshotDeps {
  let call = 0;
  return {
    exec: async () => null,
    readFile: () => null,
    listDrmCards: () => [],
    cpus: () => (call++ === 0 ? [cpu(0, 0)] : [cpu(50, 50)]),
    totalmem: () => 16 * GB,
    freemem: () => 4 * GB,
    runtime: async () => ({ provider: 'ollama', online: false, status: 'unknown', models: [] }),
    ...over,
  };
}

test('machine with no GPU and no runtime: empty gpus, sane numbers', async () => {
  const collect = createSnapshotCollector(deps());
  const s = await collect();
  assert.deepEqual(s.gpus, []);
  assert.equal(s.cudaVersion, null);
  assert.equal(s.ram.totalGb, 16);
  assert.equal(s.ram.usedGb, 12);
  assert.equal(s.cpu.loadPct, 50);
  assert.equal(s.runtime.online, false);
  assert.equal(s.runtime.status, 'unknown');
  assert.ok(Number.isFinite(s.cpu.loadPct));
});

test('nvidia-smi output becomes a GPU and CUDA version', async () => {
  const collect = createSnapshotCollector(
    deps({
      exec: async (cmd, args) => {
        if (cmd !== 'nvidia-smi') return null;
        return args.some((a) => a.startsWith('--query-gpu'))
          ? 'NVIDIA GeForce RTX 4070, 551.23, 12282, 2048, 37, 61, 4, 16'
          : '| NVIDIA-SMI 551.23   Driver Version: 551.23   CUDA Version: 12.4 |';
      },
    })
  );
  const s = await collect();
  assert.equal(s.gpus.length, 1);
  assert.equal(s.gpus[0].utilPct, 37);
  assert.equal(s.cudaVersion, '12.4');
});

test('AMD sysfs card is listed when vendor is 0x1002', async () => {
  const files: Record<string, string> = {
    '/sys/class/drm/card0/device/vendor': '0x1002',
    '/sys/class/drm/card0/device/mem_info_vram_total': String(8 * GB),
    '/sys/class/drm/card0/device/mem_info_vram_used': String(GB),
    '/sys/class/drm/card0/device/gpu_busy_percent': '12',
  };
  const collect = createSnapshotCollector(
    deps({ listDrmCards: () => ['/sys/class/drm/card0/device'], readFile: (p) => files[p] ?? null })
  );
  const s = await collect();
  assert.equal(s.gpus[0].vendor, 'amd');
  assert.equal(s.gpus[0].vramTotalGb, 8);
});

test('runtime status is passed through', async () => {
  const collect = createSnapshotCollector(
    deps({ runtime: async () => ({ provider: 'ollama', online: true, status: 'gpu', models: [{ name: 'q', sizeGb: 4, vramGb: 4 }] }) })
  );
  const s = await collect();
  assert.equal(s.runtime.status, 'gpu');
  assert.equal(s.runtime.models[0].name, 'q');
});
