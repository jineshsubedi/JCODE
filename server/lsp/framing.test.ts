import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameParser, encodeMessage } from './framing.ts';

function collect(opts?: { maxBytes?: number }) {
  const messages: unknown[] = [];
  const errors: string[] = [];
  const parser = createFrameParser((m) => messages.push(m), { ...opts, onError: (e) => errors.push(e) });
  return { messages, errors, parser };
}

test('encodes with a byte-accurate Content-Length', () => {
  const buf = encodeMessage({ jsonrpc: '2.0', method: 'x', params: { s: 'héllo 😀' } });
  const text = buf.toString('utf8');
  const [header, body] = text.split('\r\n\r\n');
  assert.equal(Number(/Content-Length: (\d+)/.exec(header)![1]), Buffer.byteLength(body));
});

test('parses a message delivered in arbitrary small chunks', () => {
  const { messages, parser } = collect();
  const buf = encodeMessage({ id: 1, result: 'ok' });
  for (let i = 0; i < buf.length; i++) parser.push(buf.subarray(i, i + 1));
  assert.deepEqual(messages, [{ id: 1, result: 'ok' }]);
});

test('parses several messages in one chunk and keeps the remainder', () => {
  const { messages, parser } = collect();
  const all = Buffer.concat([encodeMessage({ a: 1 }), encodeMessage({ b: 2 }), encodeMessage({ c: 3 }).subarray(0, 10)]);
  parser.push(all);
  assert.deepEqual(messages, [{ a: 1 }, { b: 2 }]);
  parser.push(encodeMessage({ c: 3 }).subarray(10));
  assert.deepEqual(messages, [{ a: 1 }, { b: 2 }, { c: 3 }]);
});

test('multi-byte characters split across chunks decode correctly', () => {
  const { messages, parser } = collect();
  const buf = encodeMessage({ text: '日本語 😀 ünï' });
  const cut = buf.indexOf(Buffer.from('😀')) + 2; // in the middle of the emoji
  parser.push(buf.subarray(0, cut));
  parser.push(buf.subarray(cut));
  assert.deepEqual(messages, [{ text: '日本語 😀 ünï' }]);
});

test('ignores extra headers such as Content-Type', () => {
  const { messages, parser } = collect();
  const body = JSON.stringify({ ok: true });
  parser.push(Buffer.from(`Content-Type: application/vscode-jsonrpc; charset=utf-8\r\nContent-Length: ${body.length}\r\n\r\n${body}`));
  assert.deepEqual(messages, [{ ok: true }]);
});

test('a header without Content-Length is reported and parsing stops', () => {
  const { messages, errors, parser } = collect();
  parser.push(Buffer.from('Garbage: 1\r\n\r\n{"a":1}'));
  parser.push(encodeMessage({ later: true }));
  assert.equal(messages.length, 0);
  assert.equal(errors.length, 1);
});

test('an oversized Content-Length is rejected before buffering the body', () => {
  const { messages, errors, parser } = collect({ maxBytes: 100 });
  parser.push(Buffer.from('Content-Length: 99999999\r\n\r\n'));
  assert.equal(errors.length, 1);
  assert.equal(messages.length, 0);
});

test('invalid JSON in a body is reported without killing the stream', () => {
  const { messages, errors, parser } = collect();
  parser.push(Buffer.from('Content-Length: 5\r\n\r\nnope!'));
  parser.push(encodeMessage({ good: 1 }));
  assert.equal(errors.length, 1);
  assert.deepEqual(messages, [{ good: 1 }]);
});
