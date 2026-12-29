// A tiny stand-in for Ollama on 127.0.0.1:11434 for UI testing without a GPU or downloads.
// Pull behaviour by tag: contains "starcoder" -> very slow (to test Cancel); contains "codegemma" -> error mid-stream;
// anything else -> a few seconds of progress, then success and the model appears in /api/tags.
import http from 'node:http';

const GB = 1024 ** 3;
const models = [];
const send = (res, obj) => res.write(JSON.stringify(obj) + '\n');
const readBody = (req) =>
  new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => resolve(b ? JSON.parse(b) : {}));
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

http
  .createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/api/version') return res.end(JSON.stringify({ version: '0.0.0-fake' }));
    if (req.method === 'GET' && req.url === '/api/tags')
      return res.end(
        JSON.stringify({ models: models.map((name) => ({ name, size: 2 * GB, modified_at: new Date().toISOString(), details: { family: 'fake' } })) })
      );
    if (req.method === 'GET' && req.url === '/api/ps') return res.end(JSON.stringify({ models: [] }));
    if (req.method === 'POST' && req.url === '/api/pull') {
      const { name } = await readBody(req);
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      let open = true;
      res.on('close', () => (open = false));
      send(res, { status: 'pulling manifest' });
      if (name.includes('codegemma')) {
        await sleep(300);
        send(res, { error: 'pull model manifest: file does not exist' });
        return res.end();
      }
      const steps = name.includes('starcoder') ? 600 : 10;
      for (let i = 1; i <= steps && open; i++) {
        await sleep(name.includes('starcoder') ? 200 : 300);
        send(res, { status: 'pulling aaa111', digest: 'sha256:aaa111', total: 2 * GB, completed: Math.floor((2 * GB * i) / steps) });
      }
      if (!open) return;
      models.push(name);
      send(res, { status: 'success' });
      return res.end();
    }
    if (req.method === 'POST' && req.url === '/api/chat') {
      await readBody(req);
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      for (const word of ['Hello ', 'from ', 'the ', 'fake ', 'local ', 'model.']) {
        send(res, { message: { role: 'assistant', content: word }, done: false });
        await sleep(60);
      }
      send(res, { message: { role: 'assistant', content: '' }, done: true, eval_count: 6, total_duration: 400000000 });
      return res.end();
    }
    res.statusCode = 404;
    res.end('{}');
  })
  .listen(11434, '127.0.0.1', () => console.log('fake ollama on 11434'));
