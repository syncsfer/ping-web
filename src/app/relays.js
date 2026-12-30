import { isEvent } from './crypto.js';
// Independent public Nostr relays. None is run by SendBloc and any one of them is enough to deliver.
export const DEFAULT_RELAYS = __RELAYS__;
export const customRelays = () => { try { return JSON.parse(localStorage.relays || '[]'); } catch { return []; } };
export const allRelays = () => [...new Set([...DEFAULT_RELAYS, ...customRelays()])];

class Relay {
  constructor(url, pool) { this.url = url; this.pool = pool; this.up = false; this.wait = 1000; this.acks = new Map(); this.pages = new Map(); this.asks = new Map(); this.connect(); }
  connect() {
    if (this.closed) return;
    clearTimeout(this.timer);
    let ws; try { ws = this.ws = new WebSocket(this.url); } catch { return this.retry(); }
    const slow = setTimeout(() => ws.close(), 10000);
    ws.onopen = () => { clearTimeout(slow); this.up = true; this.wait = 1000; this.subscribe(); this.pool.onStatus(); };
    ws.onmessage = e => { try { this.handle(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => { clearTimeout(slow); if (this.ws !== ws) return; const was = this.up; this.up = false; for (const f of this.acks.values()) f(false, 'disconnected'); if (was) this.pool.onStatus(); this.retry(); };
  }
  retry() { if (!this.closed) { this.timer = setTimeout(() => this.connect(), this.wait * (0.7 + Math.random() * 0.6)); this.wait = Math.min(this.wait * 2, 60000); } }
  tell(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  subscribe() {
    if (!this.up) return;
    for (const id of this.pages.keys()) this.tell(['CLOSE', id]);
    this.pages.clear(); this.pending = 0; this.started = Date.now();
    this.pool.filters(this.url).forEach(f => this.request(f, true));
  }
  request(filter, live) {
    const id = Math.random().toString(36).slice(2, 12);
    this.pages.set(id, { filter, live, n: 0, oldest: Infinity }); this.pending++;
    this.tell(['REQ', id, filter]);
  }
  // One-off question. Resolves when the relay has sent everything it has, or after 8 seconds.
  // Gives a relay that is still connecting a few seconds first, as after opening an invite link.
  async ask(filter, sink) {
    for (let i = 0; i < 30 && !this.up && !this.closed; i++) await new Promise(r => setTimeout(r, 200));
    return new Promise(done => {
      if (!this.up) return done();
      const id = Math.random().toString(36).slice(2, 12), end = () => { clearTimeout(t); this.asks.delete(id); this.tell(['CLOSE', id]); done(); }, t = setTimeout(end, 8000);
      this.asks.set(id, { sink, end }); this.tell(['REQ', id, filter]);
    });
  }
  handle([type, id, a, b]) {
    const q = this.asks.get(id);
    if (q) { if (type === 'EVENT') q.sink(a); else if (type === 'EOSE' || type === 'CLOSED') q.end(); return; }
    if (type === 'OK') this.acks.get(id)?.(a, b);
    const p = this.pages.get(id);
    if (!p) return;
    if (type === 'EVENT') {
      if (!p.done) { p.n++; p.oldest = Math.min(p.oldest, a.created_at); }
      this.pool.onEvent(a);
    } else if (type === 'EOSE' && !p.done) {
      p.done = true;
      // Relays cap replies, so keep stepping back until a page is short or no longer moves.
      if (p.n >= 50 && p.oldest < (p.filter.until ?? Infinity)) this.request({ ...p.filter, until: p.oldest }, false);
      if (!p.live) { this.tell(['CLOSE', id]); this.pages.delete(id); }
      if (--this.pending === 0) this.pool.onSynced(this.url, this.started);
    } else if (type === 'CLOSED') this.pages.delete(id);
  }
  publish(ev) {
    return new Promise(ok => {
      if (!this.up) return ok({ ok: false, why: 'not connected' });
      const end = (good, why) => { clearTimeout(t); this.acks.delete(ev.id); ok({ ok: good, why }); };
      const t = setTimeout(() => end(false, 'no answer'), 8000);
      this.acks.set(ev.id, end); this.tell(['EVENT', ev]);
    });
  }
  close() { this.closed = true; clearTimeout(this.timer); this.ws?.close(); }
}

export class Pool {
  constructor(hooks) { Object.assign(this, hooks); }
  open(urls) { this.relays = urls.map(u => new Relay(u, this)); }
  get up() { return (this.relays || []).filter(r => r.up).length; }
  resubscribe() { this.relays?.forEach(r => r.subscribe()); }
  wake() { this.relays?.forEach(r => { if (!r.up && r.ws?.readyState !== 0) { r.wait = 1000; r.connect(); } }); }
  // Resolves once one relay has stored it; the rest carry on in the background.
  async publish(ev) {
    // Someone who just opened the app may send before the first relay has answered.
    for (let i = 0; i < 25 && !this.up; i++) await new Promise(r => setTimeout(r, 200));
    const jobs = this.relays.map(r => r.publish(ev));
    try { await Promise.any(jobs.map(async j => { const r = await j; if (!r.ok) throw r; })); }
    catch { const why = (await Promise.all(jobs)).map(r => r.why); throw new Error(why.every(w => w === 'not connected' || w === 'disconnected') ? 'No connection.' : 'No relay accepted it.'); }
  }
  // Passes each different event to check() and resolves with its first non-null answer.
  async find(filter, check) {
    // Each relay has its own limit, and only real events count, so one bad relay can't crowd out the others.
    const seen = new Set(), jobs = [];
    return new Promise(ok => {
      const from = () => { let n = 0; return ev => { if (n++ < 300) sink(ev); }; };
      const sink = ev => { if (seen.has(ev?.id) || !isEvent(ev)) return; seen.add(ev.id); jobs.push(check(ev).then(r => r && ok(r)).catch(() => {})); };
      Promise.all(this.relays.map(r => r.ask(filter, from()))).then(() => Promise.all(jobs)).then(() => ok(null));
    });
  }
  close() { this.relays?.forEach(r => r.close()); }
}
