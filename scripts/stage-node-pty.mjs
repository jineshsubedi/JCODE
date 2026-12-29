// node-pty is a native module, so it cannot live inside the esbuild bundle. This copies just
// what the current platform needs next to the bundle: dist-server/node_modules/node-pty.
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve('node_modules/node-pty');
const dest = path.resolve('dist-server/node_modules/node-pty');
if (!fs.existsSync(src)) {
  console.error('stage-node-pty: node_modules/node-pty is missing. Run npm install first.');
  process.exit(1);
}
fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
for (const f of ['package.json', 'LICENSE']) fs.copyFileSync(path.join(src, f), path.join(dest, f));
fs.cpSync(path.join(src, 'lib'), path.join(dest, 'lib'), {
  recursive: true,
  filter: (p) => !p.endsWith('.map') && !p.endsWith('.test.js') && !p.includes(`${path.sep}.`),
});

const platformDir = `${process.platform}-${process.arch}`;
let copied = 0;
const release = path.join(src, 'build', 'Release');
if (fs.existsSync(release)) {
  fs.cpSync(release, path.join(dest, 'build', 'Release'), { recursive: true });
  copied++;
}
const prebuilt = path.join(src, 'prebuilds', platformDir);
if (fs.existsSync(prebuilt)) {
  fs.cpSync(prebuilt, path.join(dest, 'prebuilds', platformDir), {
    recursive: true,
    filter: (p) => !p.endsWith('.pdb'),
  });
  copied++;
}
if (!copied) {
  console.error(`stage-node-pty: no native build for ${platformDir} (looked in build/Release and prebuilds/).`);
  process.exit(1);
}
console.log(`stage-node-pty: staged node-pty for ${platformDir}`);
