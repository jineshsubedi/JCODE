import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import * as tar from 'tar';
import { installServer, tarballUrl } from './installer.ts';
import type { LspServerDef } from './servers.ts';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ocs-lsp-'));
const integrityOf = (buf: Buffer) => `sha512-${crypto.createHash('sha512').update(buf).digest('base64')}`;

/** Builds an npm-style tarball (everything under package/) from {relativePath: content}. */
async function makeTarball(files: Record<string, string>): Promise<Buffer> {
  const dir = tmp();
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  const chunks: Buffer[] = [];
  const stream = tar.c({ gzip: true, cwd: dir, portable: true }, Object.keys(files).length ? ['package'] : []);
  for await (const c of stream) chunks.push(c as Buffer);
  fs.rmSync(dir, { recursive: true, force: true });
  return Buffer.concat(chunks);
}


/** A hand-built gzip tarball so the test can contain entry names that tar.c would refuse to write. */
function rawTarball(entries: Array<{ name: string; content: string }>): Buffer {
  const blocks: Buffer[] = [];
  for (const { name, content } of entries) {
    const body = Buffer.from(content);
    const h = Buffer.alloc(512);
    h.write(name, 0, 'utf8');
    h.write('0000644\0', 100);
    h.write('0000000\0', 108);
    h.write('0000000\0', 116);
    h.write(`${body.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write('0', 156);
    h.write('ustar\0', 257);
    h.write('00', 263);
    const sum = [...h].reduce((a, b) => a + b, 0);
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    blocks.push(h, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(blocks));
}

function defFor(tgz: Buffer, integrity = integrityOf(tgz)): LspServerDef {
  return {
    id: 'demo', name: 'Demo', languages: ['demo'], binary: 'demo', args: [], hint: '',
    packages: [{ name: 'demo-pkg', version: '1.0.0', integrity }],
    entry: 'bin.js',
  };
}

test('tarball URLs come from the pinned name and version, including scoped packages', () => {
  assert.equal(tarballUrl({ name: 'pyright', version: '1.1.414', integrity: '' }), 'https://registry.npmjs.org/pyright/-/pyright-1.1.414.tgz');
  assert.equal(tarballUrl({ name: '@scope/x', version: '2.0.0', integrity: '' }), 'https://registry.npmjs.org/@scope/x/-/x-2.0.0.tgz');
});

test('installs a verified tarball under <data>/lsp/<id>/node_modules/<name>', async () => {
  const tgz = await makeTarball({ 'package/package.json': '{"name":"demo-pkg"}', 'package/bin.js': 'console.log(1)' });
  const data = tmp();
  const urls: string[] = [];
  await installServer(defFor(tgz), { dataDir: data, fetchBytes: async (u) => (urls.push(u), tgz) });
  assert.deepEqual(urls, ['https://registry.npmjs.org/demo-pkg/-/demo-pkg-1.0.0.tgz']);
  const dest = path.join(data, 'lsp', 'demo', 'node_modules', 'demo-pkg');
  assert.equal(fs.readFileSync(path.join(dest, 'bin.js'), 'utf8'), 'console.log(1)');
});

test('a hash mismatch installs nothing', async () => {
  const tgz = await makeTarball({ 'package/package.json': '{}', 'package/bin.js': 'x' });
  const data = tmp();
  await assert.rejects(
    () => installServer(defFor(tgz, 'sha512-AAAA'), { dataDir: data, fetchBytes: async () => tgz }),
    /integrity/i
  );
  assert.equal(fs.existsSync(path.join(data, 'lsp', 'demo')), false);
});

test('a tarball that tries to escape the install folder is refused and writes nothing outside', async () => {
  const data = tmp();
  const tgz = rawTarball([
    { name: 'package/package.json', content: '{}' },
    { name: 'package/bin.js', content: 'x' },
    { name: 'package/../../../escaped.txt', content: 'pwned' },
    { name: '/tmp/abs-escaped.txt', content: 'pwned' },
  ]);
  await assert.rejects(() => installServer(defFor(tgz), { dataDir: data, fetchBytes: async () => tgz }), /unsafe path/i);
  for (const f of [path.join(data, 'escaped.txt'), path.join(path.dirname(data), 'escaped.txt'), '/tmp/abs-escaped.txt']) {
    assert.equal(fs.existsSync(f), false, f);
  }
  assert.equal(fs.existsSync(path.join(data, 'lsp', 'demo')), false);
});

test('a symlink entry is refused', async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'package'));
  fs.writeFileSync(path.join(dir, 'package', 'package.json'), '{}');
  fs.writeFileSync(path.join(dir, 'package', 'bin.js'), 'x');
  fs.symlinkSync('/etc/passwd', path.join(dir, 'package', 'link'));
  const chunks: Buffer[] = [];
  for await (const c of tar.c({ gzip: true, cwd: dir, portable: true }, ['package'])) chunks.push(c as Buffer);
  const tgz = Buffer.concat(chunks);
  const data = tmp();
  await assert.rejects(() => installServer(defFor(tgz), { dataDir: data, fetchBytes: async () => tgz }), /unsupported|symlink|link/i);
  assert.equal(fs.existsSync(path.join(data, 'lsp', 'demo')), false);
});

test('a package missing its entry script is refused', async () => {
  const tgz = await makeTarball({ 'package/package.json': '{}' });
  const data = tmp();
  await assert.rejects(() => installServer(defFor(tgz), { dataDir: data, fetchBytes: async () => tgz }), /entry/i);
  assert.equal(fs.existsSync(path.join(data, 'lsp', 'demo')), false);
});

test('a failed download installs nothing and keeps an existing install working', async () => {
  const good = await makeTarball({ 'package/package.json': '{}', 'package/bin.js': 'v1' });
  const data = tmp();
  await installServer(defFor(good), { dataDir: data, fetchBytes: async () => good });
  await assert.rejects(() => installServer(defFor(good), { dataDir: data, fetchBytes: async () => { throw new Error('network down'); } }), /network down/);
  assert.equal(fs.readFileSync(path.join(data, 'lsp', 'demo', 'node_modules', 'demo-pkg', 'bin.js'), 'utf8'), 'v1');
});

test('a server with no packages cannot be installed', async () => {
  const data = tmp();
  await assert.rejects(() => installServer({ id: 'go', name: 'Go', languages: ['go'], binary: 'gopls', args: [], hint: '' }, { dataDir: data, fetchBytes: async () => Buffer.alloc(0) }), /cannot be installed/i);
});
