// Local copy of the site at http://localhost:5173: files from site/, and /api/claude with the key from .env
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { Readable } from 'node:stream';
const root = new URL('./site/', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'), env = { ...process.env };
try { for (const l of (await readFile(new URL('./.env', import.meta.url), 'utf8')).split('\n')) { const m = l.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/); if (m) env[m[1]] = m[2]; } } catch {}
globalThis.Netlify = { env: { get: (k) => env[k] } };
const { default: claude } = await import('./netlify/functions/claude.js');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
createServer(async (q, s) => {
  const u = new URL(q.url, 'http://localhost:5173');
  if (u.pathname === '/api/claude') {
    const r = await claude(new Request(u, { method: q.method, headers: q.headers, ...(q.method === 'POST' ? { body: Readable.toWeb(q), duplex: 'half' } : {}) }));
    s.writeHead(r.status, Object.fromEntries(r.headers)); return r.body ? Readable.fromWeb(r.body).pipe(s) : s.end();
  }
  const p = normalize(join(root, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
  try { if (!p.startsWith(normalize(root))) throw 0; const d = await readFile(p); s.writeHead(200, { 'Content-Type': T[extname(p)] || 'application/octet-stream' }); s.end(d); } catch { s.writeHead(404); s.end('Not found'); }
}).listen(5173, () => console.log('LDC Digitizer: http://localhost:5173'));
