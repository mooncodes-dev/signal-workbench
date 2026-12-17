// Local static preview. No file outside the built public tree is served.
import http from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const {values} = parseArgs({options: {dir: {type: 'string'}, port: {type: 'string'}, mount: {type: 'string'}}});
const port = Number(values.port ?? process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid port');
const baseDir = await realpath(values.dir || fileURLToPath(new URL('../dist/', import.meta.url)));
const mount = values.mount || '/';
if (!/^\/(?:[A-Za-z0-9_~-][A-Za-z0-9_.~-]*\/)*$/.test(mount)) throw Error('Use a URL path like --mount /repo/');
const mime = new Map(Object.entries({
  '.mjs':'text/javascript; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.xml':'application/xml; charset=utf-8', '.svg':'image/svg+xml',
  '.json':'application/json; charset=utf-8', '.txt':'text/plain; charset=utf-8',
  '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2'
}));
const server = http.createServer(async (req, res) => {
  const send = (status, body = '', type = 'text/plain; charset=utf-8') => {
    res.writeHead(status, {'Content-Type': type, 'Content-Length': Buffer.byteLength(body),
      'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'X-Robots-Tag':'noindex'});
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (!['GET','HEAD'].includes(req.method)) return send(405, 'Method not allowed');
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1/').pathname);
    if (mount !== '/' && pathname === mount.slice(0,-1)) {
      res.writeHead(308, { Location: mount }); res.end(); return;
    }
    if (!pathname.startsWith(mount)) return send(404, 'Not found');
    const local = pathname.slice(mount.length) || 'index.html';
    if (local.split('/').some(s => !s || s.startsWith('.') || /[\\:\0]/.test(s))) return send(404, 'Not found');
    const full = await realpath(path.join(baseDir, local));
    const rel = path.relative(baseDir, full);
    const type = mime.get(path.extname(full));
    if (rel.startsWith('..') || path.isAbsolute(rel) || !type) return send(404, 'Not found');
    send(200, await readFile(full), type);
  } catch {
    send(404, 'Not found');
  }
});
server.listen(port, '127.0.0.1', () => {
  console.log('Signal Workbench · http://127.0.0.1:' + server.address().port + mount);
  console.log('로컬 미리보기 전용 · 종료: Ctrl+C');
});
