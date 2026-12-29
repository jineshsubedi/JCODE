// Usage: node scripts/verify-package.mjs [release-dir] [--win]
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const win = args.includes('--win');
const dir = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'release');
const errors = [];
const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
const need = win ? [/\.exe$/] : [/\.AppImage$/, /\.deb$/];
for (const re of need) if (!files.some((f) => re.test(f))) errors.push(`no ${re} in ${dir}`);
const unpacked = path.join(dir, win ? 'win-unpacked' : 'linux-unpacked', 'resources');
for (const rel of ['dist-server/server.cjs', 'dist/index.html']) {
  if (!fs.existsSync(path.join(unpacked, rel))) errors.push(`missing resources/${rel}`);
}
if (errors.length) {
  console.error('verify-package FAILED:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('verify-package: OK');
