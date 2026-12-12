// Production static server for dist/ — gzip/brotli-style compression,
// immutable caching for hashed assets, security headers, health endpoint.
// (On Cloudflare Pages this is served by their CDN instead; this file is for
// local production testing and plain Node hosting.)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const PORT = Number(process.env.PORT || 8080);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const HASHED = /(\.[a-f0-9]{10}\.|fonts\/)/;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, ts: Date.now() }));
  }
  let rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = path.join(dist, rel);
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // SPA fallback: unknown paths serve index.html
    rel = 'index.html';
  }
  const fp = path.join(dist, rel);
  let body;
  try { body = fs.readFileSync(fp); } catch { res.writeHead(404); return res.end('not found'); }
  const ext = path.extname(rel);
  const headers = {
    'content-type': MIME[ext] || 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  };
  headers['cache-control'] = HASHED.test(rel)
    ? 'public, max-age=31536000, immutable'
    : 'public, max-age=300, must-revalidate';
  const accept = req.headers['accept-encoding'] || '';
  if (/\bgzip\b/.test(accept) && body.length > 1024) {
    body = zlib.gzipSync(body);
    headers['content-encoding'] = 'gzip';
  }
  headers['content-length'] = body.length;
  res.writeHead(200, headers);
  res.end(body);
});

server.listen(PORT, () => console.log(`prod server on http://localhost:${PORT} (dist/)`));
