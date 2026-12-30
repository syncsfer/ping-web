// Runs the site plus three small local Nostr relays. Usage: npm run dev
// Everything the relays see is available at /relay-log. POST /relay-stop/<n> takes one down.
import http from 'node:http'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { WebSocketServer } from 'ws'; import { schnorr } from '@noble/curves/secp256k1'; import { sha256 } from '@noble/hashes/sha2'; import { bytesToHex } from '@noble/hashes/utils';
const PORT = Number(process.env.PORT || 3000), log = [];
const match = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f['#p'] || e.tags.some(t => t[0] === 'p' && f['#p'].includes(t[1]))) && e.created_at >= (f.since || 0) && e.created_at <= (f.until || Infinity);
const relays = [1, 2, 3].map(n => {
  const events = new Map(), wss = new WebSocketServer({ port: PORT + n, host: '127.0.0.1' });
  wss.on('connection', ws => {
    ws.subs = new Map(); const out = m => ws.send(JSON.stringify(m));
    ws.on('message', d => {
      const m = JSON.parse(d); log.push(m);
      if (m[0] === 'EVENT') {
        const e = m[1], id = bytesToHex(sha256(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
        const good = id === e.id && schnorr.verify(e.sig, e.id, e.pubkey);
        if (good) { events.set(id, e); for (const c of wss.clients) for (const [s, fs] of c.subs || []) if (fs.some(f => match(f, e))) c.send(JSON.stringify(['EVENT', s, e])); }
        out(['OK', e.id, good, good ? '' : 'invalid']);
      } else if (m[0] === 'REQ') {
        const [, s, ...f] = m; ws.subs.set(s, f);
        [...events.values()].filter(e => f.some(x => match(x, e))).sort((a, b) => b.created_at - a.created_at).slice(0, 60).forEach(e => out(['EVENT', s, e])); // small cap to exercise paging
        out(['EOSE', s]);
      } else if (m[0] === 'CLOSE') ws.subs.delete(m[1]);
    });
  });
  return wss;
});
// The forwarder for alerts, with the push services replaced by a list at /push-log
const wake = createRequire(import.meta.url)('../api/wake.js'), pushed = [];
globalThis.fetch = async (url, o) => { pushed.push({ url, headers: o.headers, body: o.body.toString('base64') }); return { ok: !url.includes('gone'), status: url.includes('gone') ? 410 : 201 }; };
const SITE = 'http://localhost:' + PORT;
execFileSync('node', ['scripts/build.mjs'], { env: { ...process.env, SITE, RELAYS: [1, 2, 3].map(n => 'ws://localhost:' + (PORT + n)).join(',') } });
const rules = JSON.parse(fs.readFileSync('vercel.json')).headers;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.zip': 'application/zip' };
http.createServer((q, r) => {
  const p = path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (p === '/relay-log') return r.end(JSON.stringify(log));
  if (p === '/push-log') return r.end(JSON.stringify(pushed));
  if (p === '/api/wake') { let d = ''; q.on('data', x => d += x); return q.on('end', () => { q.body = d ? JSON.parse(d) : null; r.status = c => { r.statusCode = c; return r; }; r.json = j => r.end(JSON.stringify(j)); wake(q, r); }); }
  if (p.startsWith('/relay-stop/')) { const w = relays[p.at(-1) - 1]; w.clients.forEach(c => c.terminate()); w.close(); return r.end(); }
  for (const x of rules) if (new RegExp('^' + x.source + '$').test(p)) for (const y of x.headers) r.setHeader(y.key, y.value.replace('wss:', 'ws:'));
  let f = path.join(process.cwd(), p.startsWith('/app') ? 'dist/test-web' + (process.env.PORT || '') : '', p); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f += '/index.html';
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end('Not found'); }
  r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r);
}).listen(PORT, '127.0.0.1', () => console.log(SITE + '/app/'));
