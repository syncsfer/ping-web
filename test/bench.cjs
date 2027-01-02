// For delivery.cjs: the real app with its running Chat exposed as __sb, and relays that can be told to misbehave.
const http = require('http'), fs = require('fs'), path = require('path'), { WebSocketServer } = require('ws'), { chromium } = require('playwright');
const REPO = path.join(__dirname, '..'), OUT = REPO + '/dist/test-bench';
const wait = ms => new Promise(r => setTimeout(r, ms));
const match = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f['#p'] || e.tags.some(t => t[0] === 'p' && f['#p'].includes(t[1]))) && (!f.authors || f.authors.includes(e.pubkey)) && e.created_at >= (f.since || 0) && e.created_at <= (f.until || Infinity);
class R {
  constructor(port) { this.port = port; this.events = new Map(); this.mode = {}; this.stats = { ev: 0, req: 0 }; this.start(); }
  start() {
    const w = this.wss = new WebSocketServer({ port: this.port, host: '127.0.0.1' });
    w.on('connection', ws => {
      ws.subs = new Map(); ws.frozen = false; ws.on('error', () => {});
      const out = m => { if (ws.frozen || this.mode.mute || ws.readyState !== 1) return; const s = JSON.stringify(m), mo = this.mode;
        const go = () => ws.readyState === 1 && ws.send(s); const d = mo.delay ? mo.delay[0] + Math.random() * (mo.delay[1] - mo.delay[0]) : 0;
        d ? setTimeout(go, d) : go(); if (mo.dup && m[0] === 'EVENT') setTimeout(go, d + 50); };
      ws.out = out;
      ws.on('message', d => {
        if (ws.frozen || this.mode.mute) return; const m = JSON.parse(d);
        if (m[0] === 'EVENT') { const e = m[1]; this.stats.ev++;
          if (this.mode.drop && Math.random() < this.mode.drop) return;
          if (this.mode.reject) return out(['OK', e.id, false, 'error: no']);
          if (this.mode.noFuture && e.created_at > Date.now() / 1000 + 900) return out(['OK', e.id, false, 'invalid: created_at too late']);
          if (!this.mode.lie) { this.events.set(e.id, e); for (const c of w.clients) for (const [s, fs] of c.subs || []) if (fs.some(f => match(f, e))) c.out(['EVENT', s, e]); }
          out(['OK', e.id, true, '']);
        } else if (m[0] === 'REQ') { this.stats.req++; const [, s, ...f] = m;
          if (this.mode.closeSubs) return out(['CLOSED', s, 'rate-limited: slow down']);
          ws.subs.set(s, f);
          let l = [...this.events.values()].filter(e => f.some(x => match(x, e))).sort((a, b) => b.created_at - a.created_at).slice(0, this.mode.cap || 60);
          l.forEach(e => out(['EVENT', s, e])); const mo = this.mode; mo.delay ? setTimeout(() => ws.readyState === 1 && ws.send(JSON.stringify(['EOSE', s])), mo.delay[1] + 60) : out(['EOSE', s]);
        } else if (m[0] === 'CLOSE') ws.subs.delete(m[1]);
      });
    });
  }
  stop() { if (!this.wss) return; for (const c of this.wss.clients) c.terminate(); this.wss.close(); this.wss = null; }
  freeze() { for (const c of this.wss.clients) c.frozen = true; } // existing connections go silent, new ones work
}
async function build(ports, dir, old, src = REPO + '/src/app') { // src: another version of the app
  const { build } = require(REPO + '/node_modules/esbuild');
  fs.mkdirSync(dir + '/app', { recursive: true });
  await build({ entryPoints: [src + '/main.js'], bundle: true, minify: true, format: 'iife', target: ['chrome116'], outfile: dir + '/app/app.js', define: { __CIRCLE__: JSON.stringify(process.env.CIRCLE || 'http://localhost:1'), __ARC__: JSON.stringify(process.env.ARC || 'ws://localhost:1'), __ARC_REAL__: JSON.stringify(process.env.ARC_REAL || 'ws://localhost:1'), __REAL__: process.env.ARC_REAL ? 'true' : 'false', __SITE__: '"x"', __RELAYS__: JSON.stringify(ports.map(p => 'ws://localhost:' + p)), __OLD__: JSON.stringify(old.map(p => 'ws://localhost:' + p)) },
    plugins: [{ name: 'x', setup(b) { b.onLoad({ filter: /src\/app\/main\.js$/ }, () => ({ contents: fs.readFileSync(src + '/main.js', 'utf8') + '\nglobalThis.__sb={get chat(){return chat},get home(){return home?.chat},get ids(){return ids},sessions,go,render,restart,C,get view(){return view}};import * as BB from "./boards.js";globalThis.__B=BB;import * as RR from "./relays.js";globalThis.__R=RR;', loader: 'js', resolveDir: src })); } }] });
  fs.writeFileSync(dir + '/app/index.html', fs.readFileSync(REPO + '/src/app/index.html', 'utf8').replace('<!--WEB-->', '<base href="/app/">'));
  for (const f of ['style.css', 'icon-192.png', 'media.js']) fs.copyFileSync(REPO + '/src/app/' + f, dir + '/app/' + f);
  fs.writeFileSync(dir + '/app/sw.js', fs.readFileSync(REPO + '/src/app/sw.js', 'utf8'));
}
async function lab(PORT, opts = {}) {
  const ports = Array.from({ length: opts.relays || 3 }, (_, i) => PORT + 1 + i), old = (opts.old || []).map(n => PORT + n), dir = OUT + PORT; await build(ports, dir, old, opts.src); // old: the ones older versions use, which can be others too
  const relays = [...new Set([...ports, ...old])].map(p => new R(p)), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }, rule = JSON.parse(fs.readFileSync(REPO + '/vercel.json')).headers[0].headers;
  const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; r.setHeader('Age', '7200'); for (const y of rule) r.setHeader(y.key, y.value.replace('wss:', 'ws:').replace('https://iris-api-sandbox.circle.com', process.env.CIRCLE || '')); if (p.endsWith('/')) p += 'index.html'; const f = path.join(dir, path.normalize(p)); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(PORT, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--js-flags=--expose-gc', ...(opts.args || [])] }), errors = [], SITE = 'http://localhost:' + PORT;
  const L = { relays, b, errors, SITE, wait };
  L.watch = p => { p.setDefaultTimeout(30000); p.on('pageerror', e => errors.push(e.message)); require('./yes.cjs')(p); return p; };
  L.page = async (o, ctx) => { ctx ||= await b.newContext(o); const p = L.watch(await ctx.newPage()); await p.goto(SITE + '/app/'); return p; };
  L.guest0 = ctx => L.guest(null, ctx);
  L.guest = async (o, ctx) => { const p = await L.page(o, ctx); await p.getByRole('button', { name: 'Try it as a guest', exact: true }).click(); await p.waitForFunction(() => window.__sb?.chat?.pool); p.pub = await p.evaluate(() => __sb.chat.me.pub); return p; };
  L.boot = p => p.waitForFunction(() => window.__sb?.chat?.pool?.up > 0, null, { timeout: 60000 });
  L.pair = async (a, c) => { // both accepted, both have talked
    await a.evaluate(async p => { await __sb.chat.addContact(p, 'C'); await __sb.go(p); }, c.pub); await c.evaluate(async p => { await __sb.chat.addContact(p, 'A'); await __sb.go(p); }, a.pub);
    await a.evaluate(p => __sb.chat.send(p, 'hi'), c.pub); await c.evaluate(p => __sb.chat.send(p, 'hey'), a.pub);
    await Promise.all([[a, c], [c, a]].map(([x, y]) => x.waitForFunction(p => __sb.chat.msgs[p]?.length === 2 && __sb.chat.heard[p], y.pub))); await wait(600);
  };
  L.texts = (p, conv) => p.evaluate(c => (__sb.chat.msgs[c] || []).filter(m => !m.notice).map(m => m.text), conv);
  L.end = async () => { await b.close(); relays.forEach(r => r.stop()); srv.close(); srv.closeAllConnections(); };
  return L;
}
// Slides the payment slider all the way, as a thumb would. name: what the button under it says.
const slide = async (p, name) => { if (name) await p.locator('.slide .btn', { hasText: name }).waitFor({ state: 'attached' }); const k = p.locator('.track i'); await k.scrollIntoViewIfNeeded(); await wait(250); const a = await k.boundingBox(), t = await p.locator('.track').boundingBox(), y = a.y + a.height / 2, x = a.x + a.width / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + t.width / 2, y, { steps: 4 }); await p.mouse.move(x + t.width, y, { steps: 4 }); await p.mouse.up(); };
module.exports = { lab, wait, build, slide };
