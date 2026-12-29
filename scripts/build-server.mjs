import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';

await build({
  entryPoints: ['server.ts'],
  outfile: 'dist-server/server.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['vite', 'node-pty'],
  logLevel: 'info',
});

execFileSync(process.execPath, ['scripts/stage-node-pty.mjs'], { stdio: 'inherit' });
