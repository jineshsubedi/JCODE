// A minimal language server for tests. Own framing code on purpose: independent of server/lsp/framing.ts.
let buf = Buffer.alloc(0);
const send = (m) => {
  const body = Buffer.from(JSON.stringify(m));
  process.stdout.write(Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`), body]));
};
function handle(msg) {
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { capabilities: { hoverProvider: true }, echoedParams: msg.params, cwd: process.cwd(), env: { token: process.env.OPENCODE_TOKEN ?? null, electron: process.env.ELECTRON_RUN_AS_NODE ?? null } } });
  if (msg.method === 'textDocument/hover') return send({ jsonrpc: '2.0', id: msg.id, result: { contents: 'hover for ' + msg.params.textDocument.uri } });
  if (msg.method === 'textDocument/didOpen') {
    const uri = msg.params.textDocument.uri;
    return send({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri, diagnostics: [{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 3 } }, severity: 1, message: 'fake problem 😀', source: 'fake' }] } });
  }
  if (msg.method === 'test/exit') { process.stderr.write('fake stderr line\n'); setTimeout(() => process.exit(3), 30); return; }
  if (msg.method === 'shutdown') return send({ jsonrpc: '2.0', id: msg.id, result: null });
  if (msg.method === 'exit') process.exit(0);
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'unknown ' + msg.method } });
}
process.stdin.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  for (;;) {
    const end = buf.indexOf('\r\n\r\n');
    if (end < 0) return;
    const len = Number(/Content-Length: (\d+)/i.exec(buf.subarray(0, end).toString())[1]);
    if (buf.length < end + 4 + len) return;
    const body = buf.subarray(end + 4, end + 4 + len).toString('utf8');
    buf = buf.subarray(end + 4 + len);
    handle(JSON.parse(body));
  }
});
process.stdin.on('end', () => process.exit(0));
