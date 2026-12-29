import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { parsePullLine, streamOllamaPull, type PullEvent } from './pullStream.ts';

test('parsePullLine understands progress, success, errors and junk', () => {
  assert.deepEqual(parsePullLine('{"status":"pulling manifest"}'), {
    kind: 'progress',
    status: 'pulling manifest',
    completed: null,
    total: null,
  });
  assert.deepEqual(parsePullLine('{"status":"pulling abc","digest":"sha256:abc","total":1000,"completed":250}'), {
    kind: 'progress',
    status: 'pulling abc',
    completed: 250,
    total: 1000,
  });
  assert.deepEqual(parsePullLine('{"status":"success"}'), { kind: 'done' });
  assert.deepEqual(parsePullLine('{"error":"pull model manifest: file does not exist"}'), {
    kind: 'error',
    error: 'pull model manifest: file does not exist',
  });
  assert.equal(parsePullLine(''), null);
  assert.equal(parsePullLine('not json'), null);
});

function fakeOllama(lines: string[], opts: { hang?: boolean } = {}): Promise<{ url: string; close: () => void }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      for (const l of lines) res.write(l + '\n');
      if (!opts.hang) res.end();
    });
    server.listen(0, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        close: () => {
          server.closeAllConnections();
          server.close();
        },
      })
    );
  });
}

test('streamOllamaPull reports progress then resolves on success', async () => {
  const srv = await fakeOllama([
    '{"status":"pulling manifest"}',
    '{"status":"pulling abc","total":100,"completed":40}',
    '{"status":"pulling abc","total":100,"completed":100}',
    '{"status":"success"}',
  ]);
  try {
    const events: PullEvent[] = [];
    await streamOllamaPull({ endpoint: srv.url, model: 'm', onEvent: (e) => events.push(e) });
    assert.equal(events[events.length - 1].kind, 'done');
    assert.ok(events.some((e) => e.kind === 'progress' && e.completed === 40));
  } finally {
    srv.close();
  }
});

test('a mid-stream error line rejects with Ollama message (not completed)', async () => {
  const srv = await fakeOllama(['{"status":"pulling manifest"}', '{"error":"pull model manifest: file does not exist"}']);
  try {
    await assert.rejects(
      streamOllamaPull({ endpoint: srv.url, model: 'nope', onEvent: () => {} }),
      /file does not exist/
    );
  } finally {
    srv.close();
  }
});

test('a stream that ends without success rejects', async () => {
  const srv = await fakeOllama(['{"status":"pulling manifest"}']);
  try {
    await assert.rejects(
      streamOllamaPull({ endpoint: srv.url, model: 'm', onEvent: () => {} }),
      /ended before/
    );
  } finally {
    srv.close();
  }
});

test('aborting the signal stops a hanging pull with an AbortError', async () => {
  const srv = await fakeOllama(['{"status":"pulling manifest"}'], { hang: true });
  try {
    const ctrl = new AbortController();
    const p = streamOllamaPull({ endpoint: srv.url, model: 'm', onEvent: () => ctrl.abort(), signal: ctrl.signal });
    await assert.rejects(p, (e: Error) => e.name === 'AbortError');
  } finally {
    srv.close();
  }
});
