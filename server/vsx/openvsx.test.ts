import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenVsxClient, type VsxHttp } from './openvsx.ts';

const BASE = 'https://open-vsx.org';
const fakeHttp = (routes: Record<string, unknown>): VsxHttp & { seen: string[] } => {
  const seen: string[] = [];
  const get = (url: string) => {
    seen.push(url);
    if (!(url in routes)) throw new Error(`unexpected ${url}`);
    return routes[url];
  };
  return {
    seen,
    getJson: async (u) => get(u),
    getText: async (u) => get(u) as string,
    getBytes: async (u) => Buffer.from(get(u) as string),
  };
};

test('search maps the Open VSX response and sends only the query', async () => {
  const http = fakeHttp({
    [`${BASE}/api/-/search?query=night%20owl&size=20&sortBy=relevance`]: {
      extensions: [
        { namespace: 'sdras', name: 'night-owl', version: '2.1.0', displayName: 'Night Owl', description: 'A theme', downloadCount: 1234, files: { icon: `${BASE}/i.png` } },
        { namespace: '../bad', name: 'x', version: '1' },
        { name: 'no-namespace' },
      ],
    },
  });
  const hits = await createOpenVsxClient({ baseUrl: BASE, http }).search('night owl');
  assert.deepEqual(hits, [{ id: 'sdras.night-owl', namespace: 'sdras', name: 'night-owl', displayName: 'Night Owl', version: '2.1.0', description: 'A theme', downloads: 1234, iconUrl: `${BASE}/i.png` }]);
});

test('resolve returns the download URL and the sha256 published by the registry', async () => {
  const http = fakeHttp({
    [`${BASE}/api/sdras/night-owl`]: { version: '2.1.0', license: 'MIT', files: { download: `${BASE}/api/sdras/night-owl/2.1.0/file/x.vsix`, sha256: `${BASE}/api/sdras/night-owl/2.1.0/file/x.sha256` } },
    [`${BASE}/api/sdras/night-owl/2.1.0/file/x.sha256`]: `${'ab'.repeat(32)}  x.vsix\n`,
  });
  const r = await createOpenVsxClient({ baseUrl: BASE, http }).resolve('sdras', 'night-owl');
  assert.deepEqual(r, { version: '2.1.0', license: 'MIT', downloadUrl: `${BASE}/api/sdras/night-owl/2.1.0/file/x.vsix`, sha256: 'ab'.repeat(32) });
});

test('a pinned version is requested in the path', async () => {
  const http = fakeHttp({
    [`${BASE}/api/a/b/1.0.0`]: { version: '1.0.0', files: { download: `${BASE}/d.vsix`, sha256: `${BASE}/d.sha256` } },
    [`${BASE}/d.sha256`]: 'cd'.repeat(32),
  });
  assert.equal((await createOpenVsxClient({ baseUrl: BASE, http }).resolve('a', 'b', '1.0.0')).sha256, 'cd'.repeat(32));
});

test('download or hash URLs on another origin are refused', async () => {
  const http = fakeHttp({ [`${BASE}/api/a/b`]: { version: '1', files: { download: 'https://evil.example/d.vsix', sha256: `${BASE}/d.sha256` } } });
  await assert.rejects(() => createOpenVsxClient({ baseUrl: BASE, http }).resolve('a', 'b'), /another site|origin/i);
  const http2 = fakeHttp({ [`${BASE}/api/a/b`]: { version: '1', files: { download: `${BASE}/d.vsix`, sha256: 'https://evil.example/h' } } });
  await assert.rejects(() => createOpenVsxClient({ baseUrl: BASE, http: http2 }).resolve('a', 'b'), /another site|origin/i);
});

test('a malformed hash file or missing files block is refused', async () => {
  const http = fakeHttp({ [`${BASE}/api/a/b`]: { version: '1', files: { download: `${BASE}/d.vsix`, sha256: `${BASE}/h` } }, [`${BASE}/h`]: 'not a hash' });
  await assert.rejects(() => createOpenVsxClient({ baseUrl: BASE, http }).resolve('a', 'b'), /checksum/i);
  const http2 = fakeHttp({ [`${BASE}/api/a/b`]: { version: '1' } });
  await assert.rejects(() => createOpenVsxClient({ baseUrl: BASE, http: http2 }).resolve('a', 'b'), /download/i);
});

test('namespace, name and version are validated before any request', async () => {
  const http = fakeHttp({});
  const c = createOpenVsxClient({ baseUrl: BASE, http });
  await assert.rejects(() => c.resolve('../x', 'b'), /invalid/i);
  await assert.rejects(() => c.resolve('a', 'b/c'), /invalid/i);
  await assert.rejects(() => c.resolve('a', 'b', '1/../2'), /invalid/i);
  assert.deepEqual(http.seen, []);
});
