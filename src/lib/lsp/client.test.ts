import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket as ServerSocket } from 'ws';
import { createLspClient } from './client';

async function fakeServer(onConnection: (ws: ServerSocket) => void) {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((r) => wss.once('listening', r));
  wss.on('connection', onConnection);
  return { url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}`, stop: () => { wss.clients.forEach((c) => c.terminate()); wss.close(); } };
}
const waitFor = async (cond: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!cond()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 10)); }
};

test('correlates responses to requests and surfaces LSP errors', async () => {
  const s = await fakeServer((ws) => ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    ws.send(JSON.stringify(m.method === 'bad' ? { jsonrpc: '2.0', id: m.id, error: { code: -1, message: 'nope' } } : { jsonrpc: '2.0', id: m.id, result: { echoed: m.method } }));
  }));
  const c = createLspClient(s.url);
  await c.ready;
  const [a, b] = await Promise.all([c.request('one', {}), c.request('two', {})]);
  assert.deepEqual([a, b], [{ echoed: 'one' }, { echoed: 'two' }]);
  await assert.rejects(() => c.request('bad', {}), /nope/);
  c.close();
  s.stop();
});

test('dispatches server notifications to subscribers', async () => {
  const s = await fakeServer((ws) => ws.on('message', () => ws.send(JSON.stringify({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { n: 1 } }))));
  const c = createLspClient(s.url);
  await c.ready;
  const got: unknown[] = [];
  c.onNotification('textDocument/publishDiagnostics', (p) => got.push(p));
  c.notify('ping', {});
  await waitFor(() => got.length === 1);
  assert.deepEqual(got, [{ n: 1 }]);
  c.close();
  s.stop();
});

test('answers server-to-client requests so the server never stalls', async () => {
  const replies: any[] = [];
  const s = await fakeServer((ws) => {
    ws.on('message', (raw) => replies.push(JSON.parse(String(raw))));
    ws.send(JSON.stringify({ jsonrpc: '2.0', id: 'cfg', method: 'workspace/configuration', params: { items: [{}, {}, {}] } }));
    ws.send(JSON.stringify({ jsonrpc: '2.0', id: 'reg', method: 'client/registerCapability', params: { registrations: [] } }));
    ws.send(JSON.stringify({ jsonrpc: '2.0', id: 'unk', method: 'something/else', params: {} }));
  });
  const c = createLspClient(s.url);
  await c.ready;
  await waitFor(() => replies.length === 3);
  assert.deepEqual(replies.find((r) => r.id === 'cfg').result, [null, null, null]);
  assert.equal(replies.find((r) => r.id === 'reg').result, null);
  assert.equal(replies.find((r) => r.id === 'unk').error.code, -32601);
  c.close();
  s.stop();
});

test('pending requests reject when the connection drops, and the close callback fires once', async () => {
  const s = await fakeServer((ws) => ws.on('message', () => ws.close(1011, 'Exited with code 3. boom')));
  const c = createLspClient(s.url);
  await c.ready;
  let closed = 0;
  let reason = '';
  c.onClose((r) => { closed++; reason = r; });
  await assert.rejects(() => c.request('never', {}), /closed|disconnected/i);
  await waitFor(() => closed === 1);
  assert.equal(reason, 'Exited with code 3. boom');
  await assert.rejects(() => c.request('after', {}), /closed|disconnected/i);
  s.stop();
});

test('a request that gets no answer times out', async () => {
  const s = await fakeServer(() => undefined);
  const c = createLspClient(s.url);
  await c.ready;
  await assert.rejects(() => c.request('slow', {}, 100), /timed out/i);
  c.close();
  s.stop();
});

test('ready rejects when the server refuses the connection', async () => {
  const c = createLspClient('ws://127.0.0.1:1');
  await assert.rejects(() => c.ready);
});
