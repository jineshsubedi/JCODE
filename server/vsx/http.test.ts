import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createVsxHttp } from './http.ts';

const stops: Array<() => void> = [];
test.afterEach(() => stops.splice(0).forEach((s) => s()));
async function serve(handler: http.RequestListener): Promise<string> {
  const s = http.createServer(handler);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  stops.push(() => s.close());
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}
const client = () => createVsxHttp({ requireHttps: false });

test('json follows redirects inside the same origin only', async () => {
  const other = await serve((_q, r) => r.end('{"x":1}'));
  const a = await serve((q, r) => {
    if (q.url === '/same') { r.writeHead(302, { location: '/final' }); r.end(); }
    else if (q.url === '/final') r.end('{"ok":true}');
    else { r.writeHead(302, { location: `${other}/` }); r.end(); }
  });
  assert.deepEqual(await client().getJson(`${a}/same`), { ok: true });
  await assert.rejects(() => client().getJson(`${a}/away`), /another site|redirect/i);
});

test('checksum text may also be served from the registry\'s file storage on another host', async () => {
  const storage = await serve((_q, r) => r.end('ab'.repeat(32) + '  x.vsix\n'));
  const a = await serve((_q, r) => { r.writeHead(302, { location: `${storage}/x.sha256` }); r.end(); });
  assert.match(await client().getText(`${a}/x.sha256`), /^abab/);
});

test('bytes may be served from another host after a redirect (the caller verifies a checksum)', async () => {
  const cdn = await serve((_q, r) => r.end('payload'));
  const a = await serve((_q, r) => { r.writeHead(302, { location: `${cdn}/f` }); r.end(); });
  assert.equal((await client().getBytes(`${a}/d`, 1000)).toString(), 'payload');
});

test('bytes stop at the size cap, even without a content-length', async () => {
  const a = await serve((_q, r) => { r.write('a'.repeat(600)); r.write('b'.repeat(600)); r.end(); });
  await assert.rejects(() => client().getBytes(`${a}/d`, 1000), /larger than|too large/i);
});

test('too many redirects and HTTP errors are reported plainly; 404 carries a status', async () => {
  const loop = await serve((_q, r) => { r.writeHead(302, { location: '/again' }); r.end(); });
  await assert.rejects(() => client().getBytes(`${loop}/`, 100), /redirect/i);
  const nf = await serve((_q, r) => { r.statusCode = 404; r.end('no'); });
  await assert.rejects(() => client().getJson(`${nf}/`), (e: any) => e.status === 404);
});

test('plain http is refused unless explicitly allowed (loopback dev server)', async () => {
  const a = await serve((_q, r) => r.end('{}'));
  await assert.rejects(() => createVsxHttp({ requireHttps: true }).getJson(`${a}/`), /https/i);
});
