// تشغيل على أي استضافة Node 22.13 أو أحدث، من غير أي مكتبات:  ADMIN_PASSWORD=... node node-server.js
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { api } from './src/api.js';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const sq = new DatabaseSync(process.env.DB_FILE || 'vip.db');
sq.exec('PRAGMA journal_mode=WAL');
// نفس شكل D1
const stmt = (q, a = []) => {
  const args = () => /\?\d/.test(q) ? [Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v]))] : a;
  return {
    bind: (...x) => stmt(q, x),
    first: async () => sq.prepare(q).get(...args()) ?? null,
    all: async () => ({ results: sq.prepare(q).all(...args()) }),
    run: async () => { const r = sq.prepare(q).run(...args()); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
  };
};
const DB = { prepare: q => stmt(q), batch: async l => { sq.exec('BEGIN'); try { for (const s of l) await s.run(); sq.exec('COMMIT'); } catch (e) { sq.exec('ROLLBACK'); throw e; } } };
const env = { DB, ADMIN_PASSWORD: process.env.ADMIN_PASSWORD };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const sec = Object.fromEntries(readFileSync(join(root, '_headers'), 'utf8').split('\n').slice(1).map(l => l.trim()).filter(Boolean).map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));

createServer(async (q, s) => {
  try {
    const url = new URL(q.url, 'http://x');
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/u/')) {
      const parts = []; let n = 0;
      for await (const c of q) { n += c.length; if (n > 2e6) { s.writeHead(413); return s.end(); } parts.push(c); }
      const ip = process.env.TRUST_PROXY ? String(q.headers['x-forwarded-for'] || '').split(',').pop().trim() || '0' : q.socket.remoteAddress;
      const r = await api(new Request(url, { method: q.method, headers: { authorization: q.headers.authorization || '' }, body: q.method === 'POST' ? Buffer.concat(parts) : undefined }), env, ip);
      s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer()));
    }
    let p = decodeURIComponent(url.pathname); if (p === '/') p = '/index.html'; if (p === '/admin') p = '/admin.html';
    const f = normalize(join(root, p));
    if (!f.startsWith(root + sep) || !types[extname(f)]) { s.writeHead(404); return s.end('404'); }
    const d = await readFile(f); s.writeHead(200, { ...sec, 'content-type': types[extname(f)] }); s.end(d);
  } catch { if (!s.headersSent) s.writeHead(404); s.end('404'); }
}).listen(process.env.PORT || 3000, () => console.log('VIP on ' + (process.env.PORT || 3000)));
