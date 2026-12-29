import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeInput, encodeResize, parseServerMessage, terminalWsUrl } from './terminalProtocol';

test('builds ws:// for http and wss:// for https and encodes the workspace', () => {
  assert.equal(
    terminalWsUrl({ protocol: 'http:', host: '127.0.0.1:3000' }, 'my ws/1', 100, 30),
    'ws://127.0.0.1:3000/api/terminal/ws?workspace=my%20ws%2F1&cols=100&rows=30'
  );
  assert.ok(terminalWsUrl({ protocol: 'https:', host: 'x:1' }, 'w', 1, 1).startsWith('wss://x:1/'));
});

test('parses output and exit messages and rejects everything else', () => {
  assert.deepEqual(parseServerMessage('{"type":"output","data":"hi"}'), { type: 'output', data: 'hi' });
  assert.deepEqual(parseServerMessage('{"type":"exit","code":3}'), { type: 'exit', code: 3 });
  assert.equal(parseServerMessage('nope'), null);
  assert.equal(parseServerMessage('{"type":"output","data":5}'), null);
  assert.equal(parseServerMessage('{"type":"other"}'), null);
});

test('encodes input and resize as the server protocol expects', () => {
  assert.deepEqual(JSON.parse(encodeInput('ls\r')), { type: 'input', data: 'ls\r' });
  assert.deepEqual(JSON.parse(encodeResize(90, 25)), { type: 'resize', cols: 90, rows: 25 });
});
