// Runs the site, the API and an Upstash-compatible shim over a local redis-server. Usage: npm run dev
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { createClient } from 'redis';
const PORT = Number(process.env.PORT || 3000), RP = PORT + 1000, SHIM = PORT + 1;
const rs = spawn('redis-server', ['--port', RP, '--save', '', '--appendonly', 'no', '--bind', '127.0.0.1'], { stdio: 'ignore' });
process.on('exit', () => rs.kill()); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());
const db = createClient({ url: 'redis://127.0.0.1:' + RP }); db.on('error', () => {}); await db.connect();
const read = async r => { let s = ''; for await (const c of r) s += c; return s; };
http.createServer(async (q, r) => {
  const out = []; for (const c of JSON.parse(await read(q))) { try { out.push({ result: await db.sendCommand(c.map(String)) }); } catch (e) { out.push({ error: e.message }); } }
  r.end(JSON.stringify(out, (k, v) => typeof v === 'bigint' ? Number(v) : v));
}).listen(SHIM, '127.0.0.1');
process.env.KV_REST_API_URL = 'http://127.0.0.1:' + SHIM; process.env.KV_REST_API_TOKEN = 'dev';
const require = createRequire(import.meta.url), api = require('../api/v1.js');
const rules = JSON.parse(fs.readFileSync('vercel.json')).headers;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.zip': 'application/zip' };
http.createServer(async (q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  for (const x of rules) if (new RegExp('^' + x.source + '$').test(p)) for (const y of x.headers) r.setHeader(y.key, y.value);
  if (p === '/api/v1') {
    r.status = n => { r.statusCode = n; return r; }; r.json = o => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(o)); };
    try { q.body = JSON.parse(await read(q)); } catch {} return api(q, r);
  }
  let f = path.join(process.cwd(), path.normalize(p)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f += '/index.html';
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end('Not found'); }
  r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r);
}).listen(PORT, () => console.log('http://localhost:' + PORT + '/app/'));
