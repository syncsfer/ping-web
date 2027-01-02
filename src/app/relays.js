import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { isEvent } from './crypto.js';
// Independent public Nostr relays. None is run by SendBloc. Messages are spread over them: everyone has three, worked out
// from their public key, so whoever writes to them knows where to leave it without asking anyone. Anything else that has to
// be found, like a short code or a file, has its three worked out from its mailbox label in the same way.
export const SPREAD = typeof __RELAYS__ === 'undefined' ? [] : __RELAYS__;
// Versions before spreading use only these. They listen to all of them, so until they're gone everything also goes to two.
// They write to whichever they're connected to at that moment, which can be a single one, so everyone listens to all of these.
// To end that, make this list empty, once nothing older is in use and 30 days have passed.
export const OLD = typeof __OLD__ === 'undefined' ? [] : __OLD__;
const HOMES = 3, SPARES = 2, FILES = 6, LOOK = 30 * 60000, IDLE = 2 * 60000;
const GAP = SPREAD[0]?.startsWith('ws:') ? 5 : 140; // between pieces of files: about 7 a second to each relay
const STRICT = ['wss://relay.damus.io']; // allows only a few events a minute, so it's only read from
const EASY = OLD.filter(u => !STRICT.includes(u));
export const customRelays = () => { try { return JSON.parse(localStorage.relays || '[]'); } catch { return []; } };
export const allRelays = () => uniq([...SPREAD, ...OLD, ...customRelays()]);
const uniq = l => [...new Set(l)], sleep = ms => new Promise(r => setTimeout(r, ms));
// The list in an order of its own for each id. When a relay is added or taken off, only those it affects move.
const ranks = new Map();
export function rank(id, list = SPREAD) {
  const key = id + (list === SPREAD ? '' : '|' + list), had = ranks.get(key); if (had) return had;
  const out = list.map(u => [bytesToHex(sha256(utf8ToBytes(id + '|' + u))), u]).sort((a, b) => a[0] < b[0] ? -1 : 1).map(x => x[1]);
  if (ranks.size > 5000) ranks.clear(); ranks.set(key, out); return out;
}
// Where something for this id is left.
export const where = id => uniq([...rank(id).slice(0, HOMES), ...rank(id, EASY).slice(0, 2), ...customRelays()]);
// Where its owner listens.
export const hears = id => uniq([...where(id), ...OLD]);
// Used when too few of those take it. Its owner looks there now and then, and all the time when one of theirs is down.
export const spares = id => rank(id).slice(HOMES, HOMES + SPARES);
// Everywhere it could be, also from an older version. For looking something up once.
export const everywhere = id => uniq([...where(id), ...spares(id), ...OLD]);
// The pieces of a file take turns over its relays: three, or six for a large one.
const turned = (l, i) => l.map((_, n) => l[(n + i) % l.length]);
export const piecesTo = (id, many, i) => ({ main: uniq([...turned(rank(id).slice(0, many ? FILES : HOMES), i), ...rank(id).slice(0, FILES), ...customRelays()]), old: turned(EASY, i) });
// seen: how many pieces were found only where new or only where old versions leave them, so a file from an old one is read as fast.
export function piecesFrom(id, many, i, seen = {}) { const { main, old } = piecesTo(id, many, i); return uniq([...(seen.old > (seen.new || 0) ? [...old, ...main] : [...main, ...old]), ...OLD]); }
export const foundAt = (id, url, seen) => { const a = rank(id).slice(0, FILES).includes(url), b = OLD.includes(url); if (a !== b) seen[a ? 'new' : 'old'] = (seen[a ? 'new' : 'old'] || 0) + 1; };
// Where to ask for a file to be deleted. at: the relays that took it, which versions before spreading didn't note.
export const erasedAt = at => uniq([...(at || []), ...EASY, ...(at ? [] : customRelays()), ...(EASY.length ? [] : SPREAD)]);

class Relay {
  constructor(url, pool) { this.url = url; this.pool = pool; this.up = false; this.wait = 1000; this.acks = new Map(); this.pages = new Map(); this.asks = new Map(); this.used = this.since = Date.now(); this.connect(); }
  connect() {
    if (this.closed) return;
    clearTimeout(this.timer);
    let ws; try { ws = this.ws = new WebSocket(this.url); } catch { return this.retry(); }
    const slow = setTimeout(() => ws.close(), 10000);
    ws.onopen = () => { clearTimeout(slow); this.up = true; this.wait = 1000; if (this.mine) this.subscribe(); this.status(); };
    ws.onmessage = e => { this.heard = Date.now(); try { this.handle(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => { clearTimeout(slow); if (this.ws !== ws) return; const was = this.up; this.up = false; if (was) this.since = Date.now(); for (const f of this.acks.values()) f(false, 'disconnected'); if (was) this.status(); this.retry(); };
  }
  status() { if (this.mine) this.pool.onStatus(); } // the others come and go as they're needed
  // A connection can go silent without closing, as after a change of network. Asks something small, and starts again if there
  // is no answer.
  async check() {
    if (!this.up || this.checking) return; const ws = this.ws; this.checking = true;
    const ok = await this.ask({ kinds: [1059], '#p': ['0'.repeat(64)], limit: 1 }, () => {}, 7000); this.checking = false;
    if (ok || this.ws !== ws || this.closed) return;
    ws.onclose = ws.onmessage = ws.onopen = null; ws.close(); this.up = false; this.since = Date.now(); for (const f of this.acks.values()) f(false, 'disconnected'); this.status(); this.wait = 1000; this.connect();
  }
  retry() { if (!this.closed) { this.timer = setTimeout(() => this.connect(), this.wait * (0.7 + Math.random() * 0.6)); this.wait = Math.min(this.wait * 2, 60000); } }
  tell(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  unsubscribe() { for (const id of this.pages.keys()) this.tell(['CLOSE', id]); this.round = {}; this.pages.clear(); this.pending = 0; }
  subscribe(ready) { // ready: the labels have been worked out, so they aren't waited for again
    if (!this.up) return;
    const turn = this.turn = {}, wait = !ready && this.pool.prepare(this.url); if (wait) return void wait.then(() => { if (this.turn === turn && this.mine && !this.closed) this.subscribe(true); });
    this.unsubscribe(); this.started = Date.now();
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
      // A page that's all from one second is passed over, or someone could hide everything older behind a pile of junk.
      if (p.n >= 50 && p.oldest <= (p.filter.until ?? Infinity)) this.request({ ...p.filter, until: p.oldest - (p.oldest === p.filter.until) }, false);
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
  // The same, but gives a connection that has only just been opened a moment first.
  async send(ev, ms, first = 5000) { for (let i = 0; i < first / 100 && !this.up && !this.closed; i++) await sleep(100); return this.publish(ev, ms); }
  get busy() { return this.acks.size > 0 || this.asks.size > 0; }
  close() { this.closed = true; clearTimeout(this.timer); this.ws?.close(); }
}

export class Pool {
  constructor(hooks = {}) { Object.assign(this, { filters: () => [], prepare() {}, onStatus() {}, onSynced() {}, onEvent() {}, relays: [] }, hooks); }
  // Starts listening at the relays of this id. Without one, relays are only connected to when they're needed.
  open(id) { this.id = id; for (const r of this.at(hears(id))) this.listen(r); }
  // Connections to these relays, made now if there aren't any.
  at(urls) {
    if (this.closed) return [];
    return uniq(urls).map(u => {
      let r = this.relays.find(r => r.url === u); if (!r) this.relays.push(r = new Relay(u, this));
      r.used = Date.now(); if (!r.up && r.ws?.readyState === 3 && r.wait > 2000) { r.wait = 1000; r.connect(); }
      return r;
    });
  }
  listen(r, extra) { if (r.mine) return; r.mine = true; r.extra = extra; if (r.up) r.subscribe(); }
  get own() { const l = where(this.id); return this.relays.filter(r => l.includes(r.url)); } // where others leave things for us
  get up() { return this.relays.filter(r => r.up && (!this.id || (r.mine && !r.extra))).length; }
  // Connects ahead of time to where these people get their messages.
  warm(ids) { this.at(ids.flatMap(where)); }
  resubscribe() { this.relays.forEach(r => { if (r.mine) r.subscribe(); }); }
  tend() {
    this.relays = this.relays.filter(r => { if (r.mine || r.busy || r.used > Date.now() - IDLE) return true; r.close(); return false; });
    this.relays.forEach(r => { if (r.up && !(r.heard > Date.now() - 90000)) r.check(); }); if (this.id) this.lookAtSpares();
  }
  // Someone who couldn't reach our relays left it at the next ones. They're read for a minute every half hour, and for as long
  // as one of ours is down.
  lookAtSpares(t = Date.now()) {
    if (!(this.looked > t - LOOK)) this.looked = t;
    const on = t < this.looked + 60000 || this.own.some(r => !r.up && r.since < t - 20000);
    if (on) this.at(spares(this.id)).forEach(r => this.listen(r, true));
    else for (const r of this.relays) if (r.extra) { r.mine = r.extra = false; r.unsubscribe(); }
  }
  wake() { this.relays.forEach(r => { if (r.up) r.check(); else if (r.mine && r.ws?.readyState !== 0) { r.wait = 1000; r.connect(); } }); }
  // Leaves it at the relays of an id, or at a list of them. Resolves once one has stored it; the rest carry on in the background.
  async publish(ev, to, again) {
    if (!to?.length) throw new Error('Nowhere to send it.');
    const list = Array.isArray(to), urls = list ? to : where(to), extra = list ? [] : spares(to), rs = this.at(urls), jobs = rs.map(r => r.send(ev));
    const early = setTimeout(() => { if (!rs.some(r => r.up)) this.at(extra); }, 2000);
    const all = Promise.all(jobs).then(async got => { clearTimeout(early); return extra.length && got.filter(r => r.ok).length < 2 ? [...got, ...await Promise.all(this.at(extra).map(r => r.send(ev, 8000, 2000)))] : got; });
    try { await Promise.any([...jobs.map(async j => { const r = await j; if (!r.ok) throw r; }), all.then(got => { if (!got.some(r => r.ok)) throw got; })]); }
    catch {
      const why = (await all).map(r => r.why);
      // The connections had gone dead without our knowing. Tried once more on new ones, where the same event twice does no harm.
      if (!again && why.some(w => w === 'no answer' || w === 'disconnected')) { for (let i = 0; i < 50 && !rs.some(r => r.up && !r.checking); i++) await sleep(200); if (rs.some(r => r.up)) return this.publish(ev, to, true); }
      throw new Error(why.every(w => w === 'not connected' || w === 'disconnected') ? 'No connection.' : 'No relay accepted it.'); }
  }
  // Stores one piece of a file on two or three relays, one of them where old versions look. One that asked us to slow down, or
  // that we can't reach, is left alone for a while. Resolves once two have it, or one if that's all there is.
  // at collects the relays that took any, for deleting it later.
  async store(ev, copies, { main, old }, at = []) {
    const taken = new Set(), want = Math.min(2, uniq([...main, ...old]).length); let good = 0;
    const put = async r => {
      if (r.rest > Date.now() || (!r.up && r.away > Date.now())) return false;
      const t = r.slot = Math.max(Date.now(), (r.slot || 0) + GAP); await sleep(t - Date.now());
      if (r.rest > Date.now()) return false;
      const a = await r.send(ev, 40000); if (a.ok) return true;
      if (a.why === 'not connected') r.away = Date.now() + 60000; else if (/rate|slow|ban|too many|larger|size|no answer/i.test(a.why || '')) r.rest = Date.now() + 60000;
      return false;
    };
    await new Promise((ok, no) => {
      const copy = async urls => { for (const u of urls) { if (taken.has(u)) continue; taken.add(u); const [r] = this.at([u]); if (r && await put(r)) { if (!at.includes(u)) at.push(u); if (++good >= want) ok(); return; } } };
      const jobs = [...(old.length ? [copy(old)] : []), ...Array.from({ length: copies - (old.length ? 1 : 0) }, () => copy([...main, ...old]))];
      Promise.all(jobs).then(() => good ? ok() : no(new Error(this.relays.some(r => r.up) ? 'The relays are busy.' : 'No connection.')), no);
    });
  }
  // Asks one relay, and the next if it takes more than 3 seconds, so that a large thing isn't fetched from all of them.
  // want: which ones count, for a mailbox that others can write to. It then looks further back, past whatever they put there.
  async collect(filter, urls, check, want) {
    const some = () => this.relays.some(r => r.up); this.at(urls.slice(0, 2));
    for (let i = 0; i < 40 && !some(); i++) { if (i === 15) this.at(urls); await sleep(200); }
    if (!some()) return null;
    const late = u => this.relays.find(r => r.url === u)?.late > Date.now(), order = [...urls].sort((a, b) => late(a) - late(b)); // one that didn't answer goes last for a while
    const one = async r => {
      const got = []; let until, last;
      do {
        last = until; let n = 0, oldest = Infinity;
        const ok = await r.ask(until ? { ...filter, until } : filter, ev => { n++; oldest = Math.min(oldest, ev?.created_at || Infinity); if (got.length < 5 && (!want || want(ev))) got.push(ev); }, 20000); if (!ok) r.late = Date.now() + 120000;
        until = want && !got.length && n >= 50 && oldest < Infinity ? oldest - (oldest === last) : 0;
      } while (until && !(until >= last) && (r.dug = (r.dug || 0) + 1) < 200);
      for (const ev of got) if (isEvent(ev)) try { return { v: await check(ev, r.url) }; } catch {}
    };
    return new Promise(done => {
      let at = 0, busy = 0;
      const next = () => {
        const [r] = at < order.length ? this.at([order[at++]]) : []; if (!r) { if (!busy) done(null); return; }
        let moved = false; busy++; const go = () => { if (!moved) { moved = true; next(); } }, t = setTimeout(() => { r.late = Date.now() + 60000; go(); }, 3000);
        one(r).catch(() => {}).then(x => { clearTimeout(t); busy--; if (x) { moved = true; done(x.v); } else if (moved) { if (!busy && at >= order.length) done(null); } else go(); });
      };
      next();
    });
  }
  // Waits for these relays to connect, but not long for the slow ones.
  async ready(urls) { const rs = this.at(urls), up = () => rs.filter(r => r.up).length; for (let i = 0; i < 60 && up() < rs.length && !(up() && i >= 15); i++) await sleep(200); return rs; }
  // Everything these relays have for a filter, or what has come after 6 seconds.
  async gather(filter, urls) {
    const got = new Map(), sink = ev => { if (got.size < 1000 && !got.has(ev?.id) && isEvent(ev)) got.set(ev.id, ev); }, rs = await this.ready(urls);
    await Promise.race([Promise.all(rs.filter(r => r.up).map(r => r.ask(filter, sink, 6000))), sleep(6000)]); return [...got.values()];
  }
  // Passes each different event to check() and resolves with its first non-null answer.
  async find(filter, check, urls) {
    // Each relay has its own limit, and only real events count, so one bad relay can't crowd out the others.
    const seen = new Set(), jobs = [];
    return new Promise(ok => {
      const from = () => { let n = 0; return ev => { if (n++ < 300) sink(ev); }; };
      const sink = ev => { if (seen.has(ev?.id) || !isEvent(ev)) return; seen.add(ev.id); jobs.push(check(ev).then(r => r && ok(r)).catch(() => {})); };
      Promise.all(this.at(urls).map(r => r.ask(filter, from()))).then(() => Promise.all(jobs)).then(() => ok(null));
    });
  }
  close() { this.closed = true; this.relays.forEach(r => r.close()); }
}
