import { isEvent } from './crypto.js';
// Independent public Nostr relays. None is run by SendBloc and any one of them is enough to deliver.
export const DEFAULT_RELAYS = __RELAYS__;
const GAP = DEFAULT_RELAYS[0].startsWith('ws:') ? 5 : 140; // between pieces of files: about 7 a second to each relay
const STRICT = ['wss://relay.damus.io']; // allows only a few events a minute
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
    ws.onmessage = e => { this.heard = Date.now(); try { this.handle(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => { clearTimeout(slow); if (this.ws !== ws) return; const was = this.up; this.up = false; for (const f of this.acks.values()) f(false, 'disconnected'); if (was) this.pool.onStatus(); this.retry(); };
  }
  // A connection can go silent without closing, as after a change of network. Asks something small, and starts again if there
  // is no answer.
  async check() {
    if (!this.up || this.checking) return; const ws = this.ws; this.checking = true;
    const ok = await this.ask({ kinds: [1059], '#p': ['0'.repeat(64)], limit: 1 }, () => {}, 7000); this.checking = false;
    if (ok || this.ws !== ws || this.closed) return;
    ws.onclose = ws.onmessage = ws.onopen = null; ws.close(); this.up = false; for (const f of this.acks.values()) f(false, 'disconnected'); this.pool.onStatus(); this.wait = 1000; this.connect();
  }
  retry() { if (!this.closed) { this.timer = setTimeout(() => this.connect(), this.wait * (0.7 + Math.random() * 0.6)); this.wait = Math.min(this.wait * 2, 60000); } }
  tell(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  subscribe() {
    if (!this.up) return;
    for (const id of this.pages.keys()) this.tell(['CLOSE', id]);
    this.round = {}; this.pages.clear(); this.pending = 0; this.started = Date.now();
    this.pool.filters(this.url).forEach(f => this.request(f, true));
  }
  request(filter, live, tries = 0, again) { // again: it's still being waited for
    const id = Math.random().toString(36).slice(2, 12);
    this.pages.set(id, { filter, live, n: 0, oldest: Infinity, tries }); if (!again) this.pending++;
    this.tell(['REQ', id, filter]);
  }
  // One-off question. Resolves with true when the relay has sent everything it has, or false after 8 seconds.
  // Gives a relay that is still connecting a few seconds first, as after opening an invite link.
  async ask(filter, sink, ms = 8000) {
    for (let i = 0; i < 30 && !this.up && !this.closed; i++) await new Promise(r => setTimeout(r, 200));
    return new Promise(done => {
      if (!this.up) return done(false);
      const id = Math.random().toString(36).slice(2, 12), end = (ok = true) => { clearTimeout(t); this.asks.delete(id); this.tell(['CLOSE', id]); done(ok); }, t = setTimeout(end, ms, false);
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
    } else if (type === 'CLOSED') { // it refused, so it's asked again after a while
      this.pages.delete(id); const round = this.round;
      if (p.live || !p.done) setTimeout(() => { if (this.up && this.round === round) this.request(p.filter, p.live, p.tries + 1, !p.done); }, Math.min(4000 * 2 ** p.tries, 300000));
    }
  }
  publish(ev, ms = 8000) {
    return new Promise(ok => {
      if (!this.up) return ok({ ok: false, why: 'not connected' });
      const end = (good, why) => { clearTimeout(t); this.acks.delete(ev.id); ok({ ok: good, why }); };
      const t = setTimeout(() => { end(false, 'no answer'); this.check(); }, ms);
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
  tend() { this.relays?.forEach(r => { if (r.up && !(r.heard > Date.now() - 90000)) r.check(); }); }
  wake() { this.relays?.forEach(r => { if (r.up) r.check(); else if (!r.up && r.ws?.readyState !== 0) { r.wait = 1000; r.connect(); } }); }
  // Resolves once one relay has stored it; the rest carry on in the background.
  async publish(ev, again) {
    // Someone who just opened the app may send before the first relay has answered.
    for (let i = 0; i < 25 && !this.up; i++) await new Promise(r => setTimeout(r, 200));
    const jobs = this.relays.map(r => r.publish(ev));
    try { await Promise.any(jobs.map(async j => { const r = await j; if (!r.ok) throw r; })); }
    catch {
      const why = (await Promise.all(jobs)).map(r => r.why);
      // The connections had gone dead without our knowing. Tried once more on new ones, where the same event twice does no harm.
      if (!again && why.some(w => w === 'no answer' || w === 'disconnected')) { for (let i = 0; i < 50 && !this.relays.some(r => r.up && !r.checking); i++) await new Promise(r => setTimeout(r, 200)); if (this.up) return this.publish(ev, true); }
       throw new Error(why.every(w => w === 'not connected' || w === 'disconnected') ? 'No connection.' : 'No relay accepted it.'); }
  }
  // The relays to use for files. One that asked us to slow down is left alone for a while. A strict one is used only if there
  // is no other, so that files don't use up what ordinary messages need.
  forFiles() { const up = this.relays.filter(r => r.up), easy = up.filter(r => !STRICT.includes(r.url)); return (easy.length ? easy : up).filter(r => !(r.rest > Date.now())); }
  // Stores one piece of a file on two or three relays, taking turns. Resolves once two have it, or one if that's all there is.
  async store(ev, copies = 3, turn = 0) {
    for (let i = 0; i < 25 && !this.up; i++) await new Promise(r => setTimeout(r, 200));
    if (!this.up) throw new Error('No connection.');
    const all = this.forFiles(), list = all.map((_, i) => all[(i + turn) % all.length]);
    const want = Math.min(2, list.length); let good = 0, busy = 0;
    if (!want) throw new Error('The relays are busy.');
    await new Promise((ok, no) => {
      const more = () => {
        while (busy < copies - good && list.length) { busy++; send(list.shift()); }
        if (good >= want || (!busy && good)) ok(); else if (!busy) no(new Error('The relays are busy.'));
      };
      const send = async r => {
        const at = r.slot = Math.max(Date.now(), (r.slot || 0) + GAP);
        await new Promise(go => setTimeout(go, at - Date.now()));
        const a = r.rest > Date.now() ? { ok: false } : await r.publish(ev, 40000);
        if (a.ok) good++; else if (/rate|slow|ban|too many|larger|size/i.test(a.why || '')) r.rest = Date.now() + 60000;
        busy--; more();
      };
      more();
    });
  }
  // Asks one relay, and another if it takes more than 3 seconds, so that a large thing isn't fetched from all of them.
  // want: which ones count, for a mailbox that others can write to. It then looks further back, past whatever they put there.
  async collect(filter, first, check, want) {
    for (let i = 0; i < 25 && !this.up; i++) await new Promise(r => setTimeout(r, 200));
    const on = this.relays.filter(r => r.up).sort((a, b) => STRICT.includes(a.url) - STRICT.includes(b.url)), likely = on.splice(0, 3), n = first % (likely.length || 1), late = r => r.late > Date.now();
    const order = [...likely.slice(n), ...likely.slice(0, n), ...on].sort((a, b) => late(a) - late(b)); // one that didn't answer goes last for a while
    const one = async r => {
      const got = []; let until, last;
      do {
        last = until; let n = 0, oldest = Infinity;
        const ok = await r.ask(until ? { ...filter, until } : filter, ev => { n++; oldest = Math.min(oldest, ev?.created_at || Infinity); if (got.length < 5 && (!want || want(ev))) got.push(ev); }, 20000); if (!ok) r.late = Date.now() + 120000;
        until = want && !got.length && n >= 50 && oldest < Infinity ? oldest : 0;
      } while (until && until !== last && (r.dug = (r.dug || 0) + 1) < 200);
      for (const ev of got) if (isEvent(ev)) try { return { v: await check(ev) }; } catch {}
    };
    return new Promise(done => {
      let at = 0, busy = 0;
      const next = () => {
        if (at >= order.length) { if (!busy) done(null); return; }
        const r = order[at++]; let moved = false; busy++; const go = () => { if (!moved) { moved = true; next(); } }, t = setTimeout(() => { r.late = Date.now() + 60000; go(); }, 3000);
        one(r).catch(() => {}).then(x => { clearTimeout(t); busy--; if (x) { moved = true; done(x.v); } else if (moved) { if (!busy && at >= order.length) done(null); } else go(); });
      };
      next();
    });
  }
  // Waits for the relays to connect, but not long for the slow ones.
  async ready() { for (let i = 0; i < 60 && this.up < this.relays.length && !(this.up && i >= 15); i++) await new Promise(r => setTimeout(r, 200)); }
  // Everything the relays have for a filter, or what has come after 6 seconds.
  async gather(filter) {
    const got = new Map(), sink = ev => { if (got.size < 1000 && !got.has(ev?.id) && isEvent(ev)) got.set(ev.id, ev); };
    await Promise.race([Promise.all(this.relays.filter(r => r.up).map(r => r.ask(filter, sink, 6000))), new Promise(r => setTimeout(r, 6000))]); return [...got.values()];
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
