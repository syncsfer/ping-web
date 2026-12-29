// Independent public Nostr relays. None is run by SendBloc and any one of them is enough to deliver.
export const DEFAULT_RELAYS = __RELAYS__;
export const customRelays = () => { try { return JSON.parse(localStorage.relays || '[]'); } catch { return []; } };
export const allRelays = () => [...new Set([...DEFAULT_RELAYS, ...customRelays()])];

class Relay {
  constructor(url, pool) { this.url = url; this.pool = pool; this.up = false; this.wait = 1000; this.acks = new Map(); this.pages = new Map(); this.connect(); }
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
  handle([type, id, a, b]) {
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
    const jobs = this.relays.map(r => r.publish(ev));
    try { await Promise.any(jobs.map(async j => { const r = await j; if (!r.ok) throw r; })); }
    catch { const why = (await Promise.all(jobs)).map(r => r.why); throw new Error(why.every(w => w === 'not connected' || w === 'disconnected') ? 'No connection.' : 'No relay accepted it.'); }
  }
  close() { this.relays?.forEach(r => r.close()); }
}
