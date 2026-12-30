// A tiny Open VSX look-alike for development and tests: three real .vsix files built on start-up.
// Usage: node scripts/dev-fake-openvsx.mjs [port]   then start the app with OPENCODE_OPENVSX_URL=http://127.0.0.1:<port>
import http from 'node:http';
import crypto from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';

const port = Number(process.argv[2] ?? process.env.PORT ?? 4100);
const base = `http://127.0.0.1:${port}`;

const pkg = (name, extra) => JSON.stringify({ name, publisher: 'acme', version: '1.0.0', displayName: name, ...extra });
const z = (files) => Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [`extension/${k}`, strToU8(v)]))));

const extensions = {
  'midnight-theme': {
    description: 'A very dark theme',
    vsix: z({
      'package.json': pkg('midnight-theme', { displayName: 'Midnight', description: 'A very dark theme', contributes: { themes: [{ label: 'Midnight Blue', uiTheme: 'vs-dark', path: './themes/midnight.json' }] } }),
      // JSONC on purpose: comments and a trailing comma
      'themes/midnight.json': `{
  // colors the editor
  "name": "Midnight Blue",
  "colors": { "editor.background": "#0a1233", "editor.foreground": "#e6ecff" },
  "tokenColors": [
    { "scope": ["comment"], "settings": { "foreground": "#5c6fa8", "fontStyle": "italic" } },
    { "scope": ["keyword", "storage"], "settings": { "foreground": "#ff7ac6" } },
    { "scope": "string", "settings": { "foreground": "#7efc9a" } },
  ]
}`,
    }),
  },
  'mini-lang': {
    description: 'Syntax and snippets for the Mini language',
    vsix: z({
      'package.json': pkg('mini-lang', {
        displayName: 'Mini Language',
        description: 'Syntax and snippets for the Mini language',
        main: './out/extension.js', // present, but never run
        contributes: {
          languages: [{ id: 'minilang', aliases: ['Mini'], extensions: ['.mini'], configuration: './language-configuration.json' }],
          grammars: [{ language: 'minilang', scopeName: 'source.mini', path: './syntaxes/mini.tmLanguage.json' }],
          snippets: [{ language: 'minilang', path: './snippets/mini.json' }, { language: 'typescript', path: './snippets/ts.json' }],
        },
      }),
      'language-configuration.json': '{ "comments": { "lineComment": "#" }, "brackets": [["(", ")"], ["{", "}"]], "autoClosingPairs": [["(", ")"], ["{", "}"], { "open": "\\"", "close": "\\"", "notIn": ["string"] }] }',
      'syntaxes/mini.tmLanguage.json': JSON.stringify({
        scopeName: 'source.mini',
        patterns: [
          { match: '\\b(let|func|return|if|else)\\b', name: 'keyword.control.mini' },
          { begin: '"', end: '"', name: 'string.quoted.double.mini' },
          { match: '#.*$', name: 'comment.line.number-sign.mini' },
          { match: '\\b\\d+\\b', name: 'constant.numeric.mini' },
        ],
      }),
      'snippets/mini.json': '{ "Function": { "prefix": "mfunc", "body": ["func ${1:name}(${2}) {", "\\t$0", "}"], "description": "A Mini function" } }',
      'snippets/ts.json': '{ "Mini log": { "prefix": "minilog", "body": "console.log(${1:value});" } }',
    }),
  },
  'code-only': {
    description: 'Needs to run code',
    vsix: z({ 'package.json': pkg('code-only', { displayName: 'Code Only', description: 'Needs to run code', main: './x.js', contributes: { commands: [{ command: 'x', title: 'X' }] } }) }),
  },
};

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };

http.createServer((req, res) => {
  const url = new URL(req.url, base);
  console.log(req.method, url.pathname + url.search);
  if (url.pathname === '/api/-/search') {
    const q = (url.searchParams.get('query') ?? '').toLowerCase();
    const list = Object.entries(extensions).filter(([n, e]) => `${n} ${e.description}`.toLowerCase().includes(q) || 'acme'.includes(q));
    return json(res, 200, { extensions: list.map(([name, e]) => ({ namespace: 'acme', name, version: '1.0.0', displayName: name, description: e.description, downloadCount: 1000 })) });
  }
  let m = /^\/api\/acme\/([\w-]+)(?:\/1\.0\.0)?$/.exec(url.pathname);
  if (m && extensions[m[1]]) {
    const n = m[1];
    return json(res, 200, { namespace: 'acme', name: n, version: '1.0.0', license: 'MIT', files: { download: `${base}/api/acme/${n}/1.0.0/file/acme.${n}-1.0.0.vsix`, sha256: `${base}/api/acme/${n}/1.0.0/file/acme.${n}-1.0.0.sha256` } });
  }
  m = /^\/api\/acme\/([\w-]+)\/1\.0\.0\/file\/.*\.(vsix|sha256)$/.exec(url.pathname);
  if (m && extensions[m[1]]) {
    if (m[2] === 'sha256') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(`${sha(extensions[m[1]].vsix)}  acme.${m[1]}-1.0.0.vsix\n`); }
    res.writeHead(302, { location: `${base}/cdn/${m[1]}.vsix` }); // like the real registry's file storage
    return res.end();
  }
  m = /^\/cdn\/([\w-]+)\.vsix$/.exec(url.pathname);
  if (m && extensions[m[1]]) { res.writeHead(200, { 'content-type': 'application/octet-stream' }); return res.end(extensions[m[1]].vsix); }
  json(res, 404, { error: 'not found' });
}).listen(port, '127.0.0.1', () => console.log(`fake Open VSX on ${base}`));
