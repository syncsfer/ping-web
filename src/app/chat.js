import { packPay, readPay } from './pay.js';
import { isEmoji } from './emoji.js';
import * as C from './crypto.js';
import { openDb } from './db.js';
import { Pool, hears, everywhere, erasedAt } from './relays.js';
import { isExtension, shareWithBackground } from './platform.js';
import { Links, isKey, linkKey } from './links.js';
import { validAvatar } from './images.js';
import { namedBloc } from './blocs.js';
import * as F from './files.js';
import { Drops } from './drops.js';
import { readToken, wake } from './push.js';
import { Secrets, isSecret } from './secret.js';
import { Boards, readKey } from './boards.js';

export const MAX_GROUP = C.MAX_GROUP;
export const EDIT_FOR = 86400000;
const MAX_TEXT = 8000, DAY = 86400, KEEP = 30 * DAY;
const MAX_REQUESTS = 200, EACH = 3; // from strangers, waiting to be accepted: altogether, and from one person
const AHEAD = 10 * 60000; // how far ahead of ours someone's clock can be before we stop going by it
const MORE = 1000; // how many more messages from one request are left on the relays until it's accepted
// Oldest first. at is the sender's own time, when their clock is ahead of ours.
const inOrder = (x, y) => x.ts - y.ts || (x.at || x.ts) - (y.at || y.ts) || (x.id < y.id ? -1 : 1);
const now = () => Math.floor(Date.now() / 1000);

// State and protocol logic, no UI. Conversation ids are a public key, "g:<group id>" or "s:<secret chat id>".
// For looking something up before anyone is signed in.
export async function findOnce(box, check) {
  const pool = new Pool();
  try { return { found: await pool.find({ kinds: [1059], '#p': [box] }, check, everywhere(box)), online: pool.up > 0 }; } finally { pool.close(); }
}
export class Chat {
  constructor(phrase, onChange, side) { // side: an alias or temporary identity
    this.me = C.identity(phrase); this.onChange = onChange; this.side = !!side;
    this.convs = {}; this.msgs = {}; this.seen = new Set();
    this.events = {};   // relay event ids already handled -> time
    this.heard = {};    // person -> when we last received from them
    this.listening = {}; // person -> when we began watching their mailbox
    this.avatars = {};  // person -> profile { t: when it was set, d: picture, u: username, g: is a guest }
    this.reads = {};    // conversation -> person -> time of the newest message of ours they've read
    this.told = {};     // the same for what we've read of theirs
    this.wiped = {};    // sender + message id -> when it was deleted, in case the message itself turns up later
    this.kems = {};     // person -> their quantum-safe key, which never changes
    this.kemAsked = {}; // person -> when we last looked for it, and that search
    this.bare = {};     // person -> when they last wrote with the older lock alone, so they haven't found our key
    this.bareSent = {}; // person -> when we last sent it to them inside a message
    this.card = 0;      // when relays were last given ours
    this.rooms = {};    // group call id -> who we've heard is in it
    this.watching = new Set(); // mailboxes we've asked for; a relay can't send anything else
    this.outbox = [];   // group changes still to be delivered
    this.early = [];    // requests to join a group this device hasn't heard about yet
    this.invite = {};   // our short code, and when relays were last given it
    this.avSent = {};   // person -> which of our pictures they were last sent, and when
    this.synced = {};   // relay -> last complete sync
    this.parted = {};   // person -> when we stopped sharing a chat with them
    this.secrets = new Secrets(this);
    this.links = new Links(this); this.linkList = []; // named invite links and printed codes
    this.drops = new Drops(this); // files sent with a link
    this.boards = new Boards(this); // shared checklists, polls, events and expenses
    this.later = {};    // reactions and edits that arrived before their message
    this.wakes = {};    // person -> device -> how to alert it while SendBloc is closed there
    this.waker = null;   // the same for this device, if alerts are on
    this.wakeSent = {}; // person -> which one of ours they were given
    this.woke = {};     // person -> when we last alerted them
    this.doing = new Set(); // relay events being handled, or left for later
    this.moving = {};   // files on their way: sender + message id -> how much is done
    this.missed = {};   // files that couldn't be collected -> why
    this.queue = Promise.resolve(); this.lastActivity = this.opened = Date.now();
  }
  async start() {
    this.db = await openDb(this.me, this.side);
    const all = await this.db.all(), meta = all.get('meta');
    if (meta) Object.assign(this, meta); this.drafts = all.get('drafts') || {};
    // Entries that could never work, from before keys were checked properly
    for (const [id, c] of Object.entries(this.convs)) if (!(c.members || [c.peer || id]).every(C.isPub)) delete this.convs[id];
    for (const who of Object.values(this.told)) for (const p in who) who[p] = Math.min(who[p], Date.now() + AHEAD);
    this.outbox = this.outbox.filter(o => C.isPub(o.to)); this.early = this.early.filter(e => e.at > now() - 7 * DAY);
    for (const id in this.events) if (this.events[id] < now() - KEEP - 3 * DAY) delete this.events[id];
    for (const p in this.parted) if (this.parted[p] < now() - 15 * DAY) delete this.parted[p];
    for (const k in this.rooms) if (!Object.values(this.rooms[k].who).some(p => p.t > Date.now() - DAY * 1000)) delete this.rooms[k];
    for (const k in this.wiped) if (this.wiped[k] < now() - KEEP - 3 * DAY) delete this.wiped[k];
    for (const [k, v] of all) if (k.startsWith('board:')) this.boards.load(k.slice(6), v);
    for (const [k, v] of all) if (k.startsWith('drop:')) this.drops.load(v);
    for (const [k, v] of all) if (k.startsWith('sec:')) this.secrets.load(k.slice(4), v);
    for (const [k, v] of all) if (k.startsWith('kem:')) this.kems[k.slice(4)] = C.unb64(v);
    for (const [k, v] of all) if (k.startsWith('av:') && (!v.d || validAvatar(v.d))) this.avatars[k.slice(3)] = v;
    for (const [k, m] of all) if (k.startsWith('m:')) {
      if (m.status === 'sending') m.status = 'failed'; // the app closed mid-send
      if (this.convs[m.conv]) this.index(m); // otherwise it is collected again from the relays
    }
    for (const list of Object.values(this.msgs)) list.sort(inOrder);
    this.watchPeople();
    await this.secrets.expire(); await this.endRooms();
    this.pool = new Pool({
      filters: url => this.filters(url), prepare: url => this.prepare(url), onStatus: () => { this.onChange(); this.keepCard(); this.keepWake(); this.checkBoards(); this.keepInvite(); this.keepQuick(); this.flush(); },
      onSynced: (url, started) => { this.queue = this.queue.then(() => { if (this.full) return; this.synced[url] = Math.floor(started / 1000); return this.save(); }).catch(() => {}); for (const k in this.missed) if (this.missed[k] === 'No connection.') delete this.missed[k]; this.collectFiles(); },
      onEvent: ev => {
        const id = String(ev?.id).slice(0, 20);
        // An old event could be a relay replaying something that has since been deleted here.
        // Named apart, so messages an earlier version saw but couldn't open are read after it updates.
        const seen = C.isHybrid(ev) ? 'q' + id : id;
        if (this.events[seen] || this.doing.has(seen) || !(ev.created_at > now() - KEEP - 2 * DAY && ev.created_at < now() + DAY) || !this.watching.has(ev.tags?.find(t => t[0] === 'p')?.[1]) || !C.isEvent(ev)) return;
        // It counts as handled only once it has been, so that nothing is lost if the app closes, or can't store it.
        this.doing.add(seen);
        this.queue = this.queue.then(async () => {
          if (this.stopped) return;
          let r; try { r = await this.receive(ev); } catch (e) { if (this.isFull(e)) { this.synced = {}; return; } }
          if (r === 'later') return;
          this.events[seen] = now(); this.doing.delete(seen); this.saveSoon();
        }).catch(() => {});
      },
    });
    this.pool.open(this.me.pub);
    this.week = C.weekOf(now());
    this.timer = setInterval(() => { this.pool.tend(); this.boards.remind().catch(() => {}); this.links.check(); this.drops.tick(); if (this.week !== C.weekOf(now())) { this.week = C.weekOf(now()); this.pool.resubscribe(); } this.flush(); this.queue = this.queue.then(() => this.secrets.expire()).catch(() => {}); this.checkRooms(); }, 30000);
  }
  checkRooms() { return this.queue = this.queue.then(() => this.endRooms()).catch(() => {}); }
  stop() { this.stopped = true; clearInterval(this.timer); clearTimeout(this.saveTimer); clearTimeout(this.readTimer); this.pool?.close(); }
  get online() { return this.pool?.up > 0; }
  wake() { this.pool?.wake(); }
  // Whether something couldn't be stored because there's no space. The person is told, once until it works again.
  isFull(e) { const yes = /quota|space|disk/i.test(`${e?.name} ${e?.message}`); if (yes && !this.full) { this.full = true; this.onFull?.(); } return yes; }
  saveNow() { return this.savingNow ||= Promise.resolve().then(() => { this.savingNow = null; return this.save(); }).catch(() => {}); }
  async save() {
    if (this.stopped) return; // another window may be writing now
    try { await this.store(); this.full = false; } catch (e) { this.isFull(e); throw e; }
  }
  async store() {
    await this.db.put('meta', { convs: this.convs, events: this.events, heard: this.heard, listening: this.listening, synced: this.synced, avSent: this.avSent, invite: this.invite, parted: this.parted, outbox: this.outbox, early: this.early, reads: this.reads, told: this.told, wiped: this.wiped, rooms: this.rooms, card: this.card, bare: this.bare, later: this.later, wakes: this.wakes, waker: this.waker, wakeSent: this.wakeSent, linkList: this.linkList, linksAt: this.linksAt });
    if (this.side || !isExtension) return; // working out labels is slow, and nothing else uses these
    // The extension's background worker gets mailbox labels to count, and nothing that decrypts.
    const w = C.weekOf(now()), boxes = [];
    for (let i = w - 1; i < w + 4; i++) { boxes.push(C.introBox(this.me.pub, i)); for (const p of this.watched()) boxes.push(C.pairBox(this.me, p, this.me.pub, i)); }
    await shareWithBackground({ relays: hears(this.me.pub), boxes, seen: Object.keys(this.events).filter(e => this.events[e] > now() - 3 * DAY).map(e => e.replace('q', '')), since: now() - DAY, silent: localStorage.alerts === 'off' });
  }
  index(m) { this.seen.add(m.from + m.id); (this.msgs[m.conv] ||= []).push(m); }

  // Whose private mailboxes we watch. Requests count too, as we may have accepted them on another device, but only from the
  // 30 most recent senders, so that strangers can't make this grow.
  people() {
    const s = new Set(this.mates());
    const last = id => this.msgs[id]?.at(-1)?.ts || 0;
    for (const [id, c] of Object.entries(this.convs).filter(([id, c]) => c.state === 'request' && !isSecret(id)).sort((a, b) => last(b[0]) - last(a[0])).slice(0, 30)) if (C.isPub(c.by || id)) s.add(c.by || id);
    return [...s];
  }
  // Everyone we share an accepted chat with.
  mates() {
    const s = new Set();
    for (const [id, c] of Object.entries(this.convs)) if (!isSecret(id) && c.state !== 'blocked' && c.state !== 'request') for (const p of c.members || [id]) if (p !== this.me.pub && this.convs[p]?.state !== 'blocked') s.add(p);
    return [...s];
  }
  // Someone who heard from us writes to our private mailbox for 14 days after that (see boxFor), also when the group or room we
  // shared is over by then. So we go on looking there for a little longer.
  watched() {
    const late = Object.keys(this.parted).filter(p => this.parted[p] > now() - 15 * DAY && this.convs[p]?.state !== 'blocked').sort((a, b) => this.parted[b] - this.parted[a]).slice(0, 100);
    return [...new Set([...this.people(), ...late])];
  }
  watchPeople() { queueMicrotask(() => { this.keepWake(); this.checkBoards(); });
    const near = this.mates(); for (const p of this.near || []) if (!near.includes(p)) this.parted[p] = now(); this.near = near;
    let added = false;
    for (const p of [this.me.pub, ...this.people()]) if (!this.listening[p]) { this.listening[p] = now(); added = true; }
    if (added && this.pool) this.pool.resubscribe();
  }
  // Relay events carry a time up to a day old, hence the two day overlap.
  *boxes(url) { // [the mailbox, whether its person is new to this relay]
    const t = now(), last = this.synced[url] || 0, { oldest, resume } = this.since(url);
    const weeks = function* (fresh, box) { for (let w = C.weekOf(fresh ? oldest : resume); w <= C.weekOf(t) + 1; w++) yield [box(w), fresh]; };
    yield* weeks(false, w => C.introBox(this.me.pub, w));
    for (const p of [this.me.pub, ...this.watched()]) {
      const isNew = (this.listening[p] || t) >= last;
      yield* weeks(isNew, w => C.pairBox(this.me, p, this.me.pub, w));
      yield* weeks(isNew, w => C.quietBox(this.me, p, this.me.pub, w));
    }
  }
  since(url) { const oldest = now() - KEEP - DAY; return { oldest, resume: Math.max(oldest, (this.synced[url] || 0) - 2 * DAY) }; }
  // Each label takes a moment to work out the first time, and someone with many chats needs hundreds. So that's done a little at
  // a time, or the screen would freeze just after opening. Returns a promise, or nothing if they're all known.
  prepare(url) {
    const it = this.boxes(url), some = () => { for (const end = performance.now() + 8; performance.now() < end;) if (it.next().done) return true; return false; };
    if (!some()) return (async () => { do await new Promise(r => setTimeout(r)); while (!this.stopped && !some()); })();
  }
  filters(url) {
    const { oldest, resume } = this.since(url), old = [], fresh = [], out = [];
    for (const [b, isNew] of this.boxes(url)) { (isNew ? fresh : old).push(b); this.watching.add(b); }
    for (const [list, since] of [[old, resume], [fresh, oldest]]) for (let i = 0; i < list.length; i += 100) out.push({ kinds: [1059], '#p': list.slice(i, i + 100), since });
    return out;
  }

  async receive(ev) {
    const m = await C.open(this.me, ev); // throws on junk or forged events
    const b = m.body, mine = m.from === this.me.pub;
    if (typeof m.id !== 'string' || m.id.length > 64 || !Number.isFinite(m.ts) || !b) return;
    if (b.shut) { const c = this.convs[m.from]; if (!mine && c?.via && c.via === b.shut) { c.closed = 1; delete c.via; this.onChange(); } return; } // the link we came through is over
    if (!mine && this.convs[m.from]?.via) delete this.convs[m.from].via; // they've let us in
    if (mine || this.convs[m.from]?.state !== 'blocked') await this.takeAvatar(m.from, b.av);
    if (!mine) await this.takeKem(m, C.isHybrid(ev));
    if (!mine && this.listening[m.from] && this.people().includes(m.from)) { const first = !this.heard[m.from]; this.heard[m.from] = Math.max(this.heard[m.from] || 0, Math.min(m.ts, Date.now())); if (first) this.onChange(); } // they can be called now
    if (b.sec) return this.secrets.take(m, mine);
    if (b.read) return this.takeRead(m, mine);
    if (b.del) return this.takeDelete(m, mine);
    if (b.react || b.edit) return this.takeChange(m.from, m.ts, b);
    if (b.wake) return this.takeWake(m, mine);
    if (b.links) return mine ? this.links.take(b.links) : undefined;
    if (b.ids) return mine && !this.side ? this.onIds?.(b.ids) : undefined;
    if (b.board) return this.boards.take(m, mine);
    if (b.call) return this.onCall?.(m, mine);
    if (b.party) return this.onParty?.(m, mine);
    if (b.join || b.nojoin) return this.takeJoin(m, mine);
    const g = b.g && !b.g.members && C.readGroup(b.g);
    if (g && b.end) return this.takeEnd(g, m);
    if (g) { if (!await this.takeGroup(g, m, mine)) return; }
    if (typeof b.text !== 'string' || b.text.length > MAX_TEXT || this.seen.has(m.from + m.id) || this.wiped[m.from + m.id]) return;
    // Someone new, through one of our links. Decided before anything about them is kept.
    const via = !mine && !b.g && isKey(b.via) && !['ok', 'blocked'].includes(this.convs[m.from]?.state) ? b.via : null, how = via && this.links.arrive(m.from, via, m.ts);
    if (how === 'shut' && !this.convs[m.from]) return this.post([m.from], { shut: via });
    if (!mine) this.heard[m.from] = Math.max(this.heard[m.from] || 0, Math.min(m.ts, Date.now()));
    let conv;
    if (g) conv = 'g:' + g.id;
    else if (b.g) {
      // Groups made before admins existed. Their members are fixed, and nothing in them is signed, so ones we don't have yet
      // are accepted only from our own other devices.
      if (!validGroup(b.g) || !b.g.members.includes(this.me.pub)) return;
      conv = 'g:' + b.g.id;
      const known = this.convs[conv];
      if (known ? known.g || ['left', 'joining'].includes(known.state) || !known.members.includes(m.from) : !mine) return;
      if (!known) this.convs[conv] = { name: C.cleanName(b.g.name) || 'Group', members: b.g.members, unread: 0, by: m.from, state: 'ok' };
    } else {
      conv = mine ? b.peer : m.from;
      if (!C.isPub(conv)) return;
      if (!this.convs[conv] && !mine && how !== 'in' && await this.crowded(m.from)) return;
      const c = this.convs[conv] ||= { name: '', unread: 0, state: 'request' };
      if (via && !c.came) { c.came = via; c.cameAt = m.ts; } if (how === 'in') { c.state = 'ok'; c.accepted = 1; }
    }
    const c = this.convs[conv];
    if (c.state === 'blocked' || (!mine && this.convs[m.from]?.state === 'blocked')) return;
    if (mine) c.state = 'ok';
    if (c.state === 'request' && this.msgs[conv]?.length >= 100) { c.more = (c.more || 0) + 1; return c.more > MORE ? undefined : 'later'; }
    const msg = { id: m.id, conv, from: m.from, text: b.text, ts: Math.min(m.ts, Date.now()), status: 'sent' };
    const file = F.readFile(b.file), re = this.readReply(b.re); if (file) msg.file = file; else if (readKey(b.card)?.by === m.from) msg.card = b.card; else if (!b.g) { const pay = readPay(b.pay); if (pay) msg.pay = pay; } if (re) msg.re = re;
    if (m.ts > msg.ts) msg.at = m.ts; // their clock is ahead of ours; receipts use their time
    await this.keep(msg, m.ts);
    this.watchPeople();
  }
  // Shows and stores a message that has arrived. sent: when, by the sender's clock.
  async keep(msg, sent) {
    const { conv, from } = msg, c = this.convs[conv];
    // Several that came at once from someone whose clock is ahead stay in the order they were written
    if (msg.at) for (const m of this.msgs[conv] || []) if (m.from === from && m.at > msg.at && m.ts < msg.ts) msg.ts = m.ts;
    this.index(msg);
    this.msgs[conv].sort(inOrder);
    const looking = this.active === conv && this.visible;
    if (from !== this.me.pub && !looking && !(this.told[conv]?.[from] >= sent)) { c.unread++; if (sent > this.opened - 5 * 60000) this.onNew?.(conv); }
    if (looking) this.readSoon();
    const waiting = this.later[from + msg.id]; if (waiting) { delete this.later[from + msg.id]; for (const w of waiting) this.applyChange(msg, w.from, w.ts, w.b); this.saveSoon(); }
    await this.db.put('m:' + from + msg.id, msg);
    this.onChange();
    if (msg.file) this.collectFiles();
  }
  // Photos and voice messages from people we've accepted are collected straight away, because relays drop them after a
  // month. Other files wait until they're asked for.
  collectFiles() {
    return this.collecting ||= (async () => {
      const next = () => Object.entries(this.msgs).filter(([id]) => this.convs[id]?.state === 'ok').flatMap(x => x[1]).filter(m => m.file && !m.file.have && m.file.kind !== 'file' && m.file.s <= F.SMALL && !this.missed[m.from + m.id] && m.ts > Date.now() - KEEP * 1000).sort((a, b) => b.ts - a.ts)[0];
      for (let m; !this.stopped && (m = next());) await this.getFile(m).catch(() => {});
    })().finally(() => { this.collecting = null; });
  }
  // The contents of a file, from this device or else from the relays.
  getFile(m) {
    const key = m.from + m.id;
    return (this.getting ||= {})[key] ||= (async () => {
      const kept = await this.db.getFile(key).catch(() => null); if (kept) { m.file.have = 1; return kept; }
      try {
        delete this.missed[key]; this.moved(m, 0);
        const bytes = await F.download(this.pool, m.file, n => this.moved(m, n));
        if (m.deleted) throw new Error('It was deleted.');
        await this.db.putFile(key, bytes); if (m.deleted) { await this.db.delFile(key); throw new Error('It was deleted.'); } m.file.have = 1; await this.db.put('m:' + key, m);
        return bytes;
      } catch (e) { this.missed[key] = e.message; throw e; }
      finally { delete this.moving[key]; if (!this.stopped) this.onChange(); }
    })().finally(() => { delete this.getting[key]; });
  }
  moved(m, n) { this.moving[m.from + m.id] = n; this.onMoved?.(m, n); }
  // Asks the relays to drop the pieces of a file we sent. Most do, but none has to.
  async eraseFile(m) {
    const s = m.sent; if (!s) return; delete m.sent;
    if (!s.ids.length && m.id) { const kept = await this.db.getFile('ids:' + m.id).catch(() => null); if (kept) { s.ids = JSON.parse(new TextDecoder().decode(kept)); await this.db.delFile('ids:' + m.id); } }
    for (let i = 0; i < s.ids.length; i += 100) { await this.pool?.publish(C.eraseEvent(s.k, s.ids.slice(i, i + 100)), erasedAt(s.at)).catch(() => {}); await new Promise(r => setTimeout(r, 200)); }
  }
  // Whether there's no room for another request from this person. When the list is full, the oldest makes way if it has
  // been there for a day, so that a flood of strangers can't shut out everyone who comes later.
  async crowded(from) {
    if (this.convs[from]?.state === 'ok') return false;
    const all = Object.entries(this.convs).filter(([, c]) => c.state === 'request'), last = id => this.msgs[id]?.at(-1)?.ts || 0;
    if (all.filter(([id, c]) => (c.by || c.peer || id) === from).length >= EACH) return true;
    if (all.length < MAX_REQUESTS) return false;
    const old = all.map(([id]) => id).filter(id => !isSecret(id) && id !== this.active && last(id) < Date.now() - DAY * 1000).sort((a, b) => last(a) - last(b))[0]; if (!old) return true;
    await this.clear(old); delete this.convs[old]; return false;
  }
  // Duplicates and junk are recorded too, so they aren't counted as new later.
  saveSoon() { this.saveTimer ||= setTimeout(() => { this.saveTimer = 0; this.save().catch(() => {}); }, 300); }

  // Read receipts. Each author learns only how far their own messages have been read, and only from people
  // who accepted the conversation. Our other devices are told too, so their unread counts clear.
  get receipts() { return localStorage.receipts !== 'off'; }
  get visible() { return !document.hidden && !this.covered; } // covered: a full screen video call hides the chat
  readSoon() { clearTimeout(this.readTimer); this.readTimer = setTimeout(() => this.markRead(this.active).catch(() => {}), 800); }
  async markRead(conv) {
    const c = this.convs[conv];
    if (!c || c.state !== 'ok' || !this.visible) return;
    const told = this.told[conv] ||= {}, news = {};
    for (const m of this.msgs[conv] || []) if (C.isPub(m.from) && m.from !== this.me.pub) {
      const t = m.at || m.ts, far = t > Date.now() + AHEAD; if (far ? m.rd : !(t > (told[m.from] || 0))) continue;
      news[m.from] = Math.max(news[m.from] || 0, t); if (far) { m.rd = 1; await this.db.put('m:' + m.from + m.id, m); } else told[m.from] = t; // a clock that's far ahead says nothing about later messages
    }
    if (!Object.keys(news).length) return;
    const group = conv.startsWith('g:');
    if (this.receipts) for (const [p, t] of Object.entries(news)) if (this.convs[p]?.state !== 'blocked') this.post([p], { read: { c: group || isSecret(conv) ? conv : '', t } });
    if (!isSecret(conv)) this.post([this.me.pub], { read: { c: conv, all: news } });
    await this.save();
  }
  async takeRead(m, mine) {
    const r = m.body.read;
    if (typeof r.c !== 'string' || (r.c && !C.isPub(r.c) && !/^[gs]:[0-9a-f]{32}$/.test(r.c))) return;
    const group = r.c.startsWith('g:');
    if (mine) {
      if (typeof r.c !== 'string' || r.c.length > 70 || !r.all) return;
      const told = this.told[r.c] ||= {};
      for (const [p, t] of Object.entries(r.all)) if (C.isPub(p) && Number.isFinite(t)) { if (t > Date.now() + AHEAD) { for (const m of this.msgs[r.c] || []) if (m.from === p && m.at <= t) m.rd = 1; } else told[p] = Math.max(told[p] || 0, t); }
      this.recount(r.c);
    } else {
      const conv = group || isSecret(r.c) ? r.c : m.from;
      if (isSecret(conv) && this.convs[conv]?.peer !== m.from) return;
      if (!Number.isFinite(r.t) || !this.people().includes(m.from) || conv.length > 70) return;
      const known = this.convs[conv];
      if (group && known && !known.members.includes(m.from)) return;
      // When it's full, one for a chat we don't have makes way, so that nobody can use up the room.
      if (!this.reads[conv]) { const all = Object.keys(this.reads); if (all.length > 2000) { const old = all.find(k => !this.convs[k]); if (!old) return; delete this.reads[old]; } }
      const reads = this.reads[conv] ||= {};
      reads[m.from] = Math.max(reads[m.from] || 0, r.t);
    }
    this.onChange();
  }
  // Deleting. Only the person who sent a message can delete it for others: the sender comes from the signature,
  // never from the request. Anyone can remove any message from their own devices.
  readReply(re) { return re && typeof re.id === 'string' && re.id.length <= 64 && C.isPub(re.of) ? { id: re.id, of: re.of } : null; }
  find(from, id) { for (const l of Object.values(this.msgs)) { const m = l.find(x => x.id === id && x.from === from); if (m) return m; } return null; }
  // Everyone else who has the messages of a conversation
  audience(conv) { if (conv === this.me.pub) return []; const c = this.convs[conv]; return conv.startsWith('g:') ? c.members.filter(p => p !== this.me.pub && !c.gone?.includes(p)) : [c.peer || conv]; }
  // Reactions and edits. Each is a small message of its own that names the message it changes.
  canChange(m) { return !m.deleted && !m.notice && m.status === 'sent' && this.convs[m.conv]?.state === 'ok'; }
  canEdit(m) { return this.canChange(m) && m.from === this.me.pub && !m.file && !m.card && !m.pay && m.ts > Date.now() - EDIT_FOR; }
  async change(m, b) {
    this.applyChange(m, this.me.pub, Date.now(), b);
    await Promise.all([isSecret(m.conv) ? this.secrets.change(m.conv, b) : this.post([...this.audience(m.conv), this.me.pub], b), this.db.put('m:' + m.from + m.id, m)]); this.onChange();
  }
  async react(m, e) { if (this.canChange(m)) await this.change(m, { react: { id: m.id, of: m.from, e: m.rx?.[this.me.pub]?.e === e ? '' : e } }); }
  async edit(m, text) {
    if (!text || text === m.text) return;
    if (!this.canEdit(m)) throw new Error('This message can no longer be edited.');
    if (text.length > MAX_TEXT) throw new Error(`Messages can be up to ${MAX_TEXT} characters.`);
    await this.change(m, { edit: { id: m.id, text } });
  }
  applyChange(m, from, ts, b) {
    if (m.deleted || m.notice) return false;
    if (b.react) {
      if (b.react.e !== '' && !isEmoji(b.react.e) || m.rx?.[from]?.t >= ts) return false;
      (m.rx ||= {})[from] = { e: b.react.e, t: ts }; return true;
    }
    if (from !== m.from || m.file || m.pay || typeof b.edit.text !== 'string' || !b.edit.text || b.edit.text.length > MAX_TEXT || m.ed >= ts || ts - (m.at || m.ts) > EDIT_FOR + 3600000) return false;
    m.text = b.edit.text; m.ed = ts; return true;
  }
  // secret: the secret chat it came through. It can only change messages of that chat, and others can't.
  async takeChange(from, ts, b, secret) {
    const r = b.react || b.edit, of = b.react ? r.of : from, mine = from === this.me.pub, state = this.convs[from]?.state;
    if (typeof r.id !== 'string' || r.id.length > 64 || !C.isPub(of) || state === 'blocked' || this.wiped[of + r.id]) return;
    const m = this.find(of, r.id);
    if (!m) {
      if (secret || !mine && !this.people().includes(from)) return;
      // Only what we'd use is kept, and of each person's only the newest. Strangers can have a few waiting.
      const e = b.react ? { react: { id: r.id, of, e: r.e } } : { edit: { id: r.id, text: r.text } }; if (b.react ? r.e !== '' && !isEmoji(r.e) : typeof r.text !== 'string' || r.text.length > MAX_TEXT) return;
      if (!mine && !this.mates().includes(from) && Object.values(this.later).flat().filter(w => w.from === from).length >= 20) return;
      const list = this.later[of + r.id] ||= [], i = list.findIndex(w => w.from === from && !w.b.react === !b.react);
      if (i < 0 ? list.length < 40 : list[i].ts < ts) list.splice(i < 0 ? list.length : i, 1, { from, ts, b: e });
      const all = Object.keys(this.later); if (all.length > 500) delete this.later[all[0]];
      return this.saveSoon();
    }
    if (secret ? m.conv !== secret : isSecret(m.conv) || !mine && !this.audience(m.conv).includes(from)) return;
    if (this.applyChange(m, from, ts, b)) { await this.db.put('m:' + m.from + m.id, m); this.onChange(); }
  }

  // Alerts for when SendBloc is closed. Our wake token goes to everyone we've accepted, everyone in our groups, and our own other devices.
  wakers() { const s = new Set([this.me.pub]); for (const [id, c] of Object.entries(this.convs)) if (!isSecret(id) && c.state === 'ok') for (const p of this.audience(id)) if (this.convs[p]?.state !== 'blocked') s.add(p); return [...s]; }
  async setWake(token) {
    const old = this.waker, had = Object.keys(this.wakeSent); this.waker = token; this.wakeSent = {};
    if (old) this.post(had.filter(p => this.convs[p]?.state !== 'blocked'), { wake: { id: old.id, off: 1 } });
    await this.save(); this.keepWake();
  }
  keepWake() {
    if (!this.waker || !this.online) return;
    // Again every 20 days, because relays drop messages after 30 and people get new devices.
    const to = this.wakers().filter(p => this.wakeSent[p]?.id !== this.waker.id || this.wakeSent[p].at < now() - 20 * DAY); if (!to.length) return;
    for (const p of to) this.wakeSent[p] = { id: this.waker.id, at: now() };
    this.post(to, { wake: this.waker }); this.saveSoon();
  }
  takeWake(m, mine) {
    if (this.convs[m.from]?.state === 'blocked') return;
    // It can arrive before the first message from someone new, so it's kept, but only for 50 people we don't know.
    const known = this.people(), others = Object.keys(this.wakes).filter(p => !known.includes(p) && p !== this.me.pub);
    if (!mine && !known.includes(m.from) && !this.wakes[m.from] && others.length >= 50) delete this.wakes[others[0]];
    const w = m.body.wake, all = this.wakes[m.from] ||= {}, id = String(w.id);
    if (id.length > 100 || all[id]?.t >= m.ts) return;
    if (w.off) all[id] = { t: m.ts }; else { const token = readToken(w); if (token) all[id] = { ...token, t: m.ts }; }
    const ids = Object.keys(all).sort((a, b) => all[b].t - all[a].t); for (const x of ids.slice(8)) delete all[x];
    this.saveSoon();
  }
  // Alerts people who asked for it. Several messages in a row become one alert now and one after 4 seconds. Calls don't wait.
  // kind: m for a message, c for a call, r for a reminder, which has an id so that it's shown once
  wakeUp(people, kind = 'm', id) {
    if (localStorage.wakeOthers === 'off') return;
    for (const p of people) {
      const all = this.wakes[p]; if (!all) continue;
      if (kind === 'm') {
        const gap = (this.woke[p] || 0) + 4000 - Date.now(); if (gap > 4000) continue; // one is already waiting
        this.woke[p] = Date.now() + Math.max(gap, 0);
        if (gap > 0) { setTimeout(() => { if (!this.stopped) { this.woke[p] = 0; this.wakeUp([p]); } }, gap); continue; }
      }
      for (const w of Object.values(all).filter(w => w.e && w.id !== this.waker?.id).slice(-5)) wake(w, kind, id).then(r => { if (r === 'gone') { all[w.id] = { t: w.t }; this.saveSoon(); } }).catch(() => {});
    }
  }

  canDeleteForAll(m) { const c = this.convs[m.conv]; return m.from === this.me.pub && !m.deleted && !m.notice && c?.state === 'ok'; }
  async deleteForAll(m) {
    if (!this.canDeleteForAll(m)) return;
    const others = this.audience(m.conv);
    this.post(isSecret(m.conv) ? others : [...others, this.me.pub], { del: { id: m.id } });
    this.eraseFile(m);
    if (m.card && this.boards.has(m.card, m.conv)) await this.boards.set(m.conv, [[m.card, 'x', 1]]);
    await this.wipe(m.from, m.id, true);
  }
  async deleteForMe(m) {
    if (!isSecret(m.conv)) this.post([this.me.pub], { del: { id: m.id, of: m.from } }); // secret chats exist on this device only
    await this.wipe(m.from, m.id, false);
  }
  async takeDelete(m, mine) {
    const { id, of } = m.body.del;
    if (typeof id !== 'string' || id.length > 64) return;
    if (!mine) {
      // Limits, so that one person, or many strangers, can't fill the list and stop others from deleting.
      const known = this.convs[m.from]?.state === 'ok', all = Object.keys(this.wiped);
      if (all.filter(k => k.startsWith(m.from)).length >= (known ? 5000 : 200) || (!known && all.filter(k => this.convs[k.slice(0, 66)]?.state !== 'ok').length >= 5000)) return;
    }
    if (of === undefined) await this.wipe(m.from, id, true);
    else if (mine && (C.isPub(of) || of === 'notice')) await this.wipe(of, id, false);
  }
  // mark: leave "message deleted" in its place instead of nothing
  async wipe(from, id, mark) {
    this.wiped[from + id] = now();
    const key = 'm:' + from + id, list = Object.values(this.msgs).find(l => l.some(x => x.from === from && x.id === id)), m = list?.find(x => x.from === from && x.id === id);
    if (m) {
      if (m.file) { delete m.file; delete m.sent; await this.db.delFile(from + id); }
      delete m.rx; delete m.re; delete m.ed; m.text = ''; m.deleted = true; delete m.error; if (m.status === 'failed') m.status = 'sent';
      if (mark) await this.db.put(key, m); else { list.splice(list.indexOf(m), 1); m.dropped = true; await this.db.del(key); }
      this.recount(m.conv);
    }
    await this.save(); this.onChange();
  }
  recount(conv) {
    const c = this.convs[conv], told = this.told[conv] || {};
    if (c?.unread) c.unread = Math.min(c.unread, (this.msgs[conv] || []).filter(x => !x.deleted && C.isPub(x.from) && x.from !== this.me.pub && !x.rd && !(told[x.from] >= (x.at || x.ts))).length);
  }
  // How many people have read one of our messages, and how many could.
  readBy(m) {
    const c = this.convs[m.conv], who = m.conv.startsWith('g:') ? c.members.filter(p => p !== this.me.pub && !c.gone?.includes(p)) : [c.peer || m.conv];
    return { n: who.filter(p => this.reads[m.conv]?.[p] >= (m.at || m.ts)).length, of: who.length };
  }

  // Pictures travel inside encrypted messages, so relays never see them.
  async takeAvatar(from, av) {
    if (!av || !Number.isFinite(av.t) || !validAvatar(av.d) || (av.u && !C.validName(av.u)) || this.avatars[from]?.t >= av.t) return;
    if (!this.avatars[from] && this.convs[from]?.state !== 'ok' && Object.keys(this.avatars).length > 1000) return; // strangers can't fill the disk
    const was = this.avatars[from]?.u;
    this.avatars[from] = { t: av.t, d: av.d, u: av.u || '', g: !!av.g, b: namedBloc(av.b) ? av.b : '', ...(Number.isSafeInteger(av.x) && av.x > 0 && { x: av.x }) }; // x: when a temporary identity ends
    await this.db.put('av:' + from, this.avatars[from]);
    if (was && av.u !== was && this.convs[from]?.state === 'ok') await this.notice(from, 'handle', [from], was);
    this.onChange();
    if (from === this.me.pub) this.keepInvite();
  }
  async setProfile(patch) {
    const me = this.me.pub, av = this.avatars[me] = { d: '', u: '', ...this.avatars[me], ...patch, t: Date.now() };
    await this.db.put('av:' + me, av);
    this.onChange(); this.keepInvite();
    // Our other devices get it now. If that fails, it goes along with the next message.
    this.seal(me, this.boxFor(me), { id: C.newId(), ts: Date.now(), body: { av } }).then(ev => this.pool.publish(ev, me)).catch(() => {});
  }
  get username() { return this.avatars[this.me.pub]?.u || ''; }
  // Works out our short code and renews it on the relays every 5 days, since they drop it after 30.
  async keepInvite() {
    const u = this.username;
    if (!u || this.inviting) return;
    this.inviting = true;
    try {
      if (this.invite.u !== u) { this.invite = { ...await C.inviteFor(this.me.pub, u), at: 0 }; await this.save(); this.onChange(); }
      if (this.online && this.invite.at < now() - 5 * DAY) {
        const code = this.invite, keys = await C.inviteKeys(code);
        await this.pool.publish(await C.sealInvite(keys, this.me.pub), keys.box);
        code.at = now(); await this.save(); this.onChange();
      }
    } catch {} // tried again when a relay next connects
    this.inviting = false;
    if (this.username !== u) this.keepInvite();
  }
  // Asks relays to delete the login backups. Those that ignore it still can't read them.
  async dropQuick(q) {
    if (!q?.k) return;
    const ids = new Set();
    await this.pool.find({ kinds: [1059], '#p': [q.box], authors: [C.signerPub(q.k)] }, async ev => { ids.add(ev.id); }, everywhere(q.box)).catch(() => {});
    if (ids.size) await this.pool.publish(C.eraseEvent(q.k, [...ids].slice(0, 100)), everywhere(q.box)).catch(() => {});
  }
  async keepCard() {
    if (this.carding || !this.online || this.card > now() - 5 * DAY) return;
    this.carding = true;
    try { await this.pool.publish(await C.sealCard(this.me), this.me.pub); this.card = now(); await this.save(); } catch {} // tried again when a relay next connects
    this.carding = false;
  }
  // Someone's quantum-safe key. Once found it is kept, so nobody can later make us stop using it.
  async kemFor(p) {
    if (p === this.me.pub) return this.me.kem.publicKey;
    if (this.kems[p]) return this.kems[p];
    let ask = this.kemAsked[p];
    if (!ask || ask.at < now() - 60) {
      ask = this.kemAsked[p] = { at: now() };
      ask.search = this.pool.find({ kinds: [1059], '#p': [C.cardBox(p)] }, ev => C.openCard(p, ev), everywhere(p)).then(async k => { if (k) { this.kems[p] = k; await this.db.put('kem:' + p, C.b64(k)); this.onChange(); } else if (!this.online) delete this.kemAsked[p]; }).catch(() => {});
    }
    await Promise.race([ask.search, new Promise(r => setTimeout(r, 5000))]);
    return this.kems[p];
  }
  // Relays could hide key cards, or someone could bury one under junk, and messages would quietly stay on the older lock. So
  // whoever writes to us with that lock alone gets our key inside our next message to them, where relays can't see it.
  // Versions that don't know about this ignore it.
  async takeKem({ from, ts, body }, hybrid) {
    const known = this.people().includes(from);
    if (known && !this.kems[from]) {
      let k; try { k = C.unb64(body.kem); } catch {}
      if (k && C.isKem(k)) { this.kems[from] = k; await this.db.put('kem:' + from, body.kem).catch(() => {}); this.onChange(); }
      else if (hybrid && this.kemAsked[from]?.at < now() - 20) delete this.kemAsked[from]; // they do have a card, so look again
    }
    if (hybrid) delete this.bare[from]; else if (known || Object.keys(this.bare).length < 500) this.bare[from] = ts;
  }
  async seal(to, box, m) {
    const kem = await this.kemFor(to), due = this.bare[to] && !(this.bareSent[to] > now() - 600) && JSON.stringify(m.body).length < 6000; // a longer one could get too big for some relays
    if (due) { this.bareSent[to] = now(); m = { ...m, body: { ...m.body, kem: C.b64(this.me.kem.publicKey) } }; }
    return C.seal(this.me, to, box, m, kem);
  }
  // Stores the quick login copy again every 5 days, since relays may drop it. True once a relay has it.
  async keepQuick() {
    const q = this.side ? null : JSON.parse(localStorage.quick || 'null');
    if (!q || !this.online) return false;
    if (q.at > now() - 5 * DAY) return true;
    try { await this.pool.publish(C.sealQuick(q), q.box); } catch { return false; }
    if (localStorage.quick) localStorage.quick = JSON.stringify({ ...q, at: now() });
    return true;
  }
  // Turns whatever someone pasted into a public key.
  async resolve(text) { const pub = await this.lookUp(text); this.vias = { [pub]: linkKey(text) }; return pub; }
  async lookUp(text) {
    if (+text.match(/&x=(\d{1,15})/)?.[1] <= Date.now()) throw new Error('This link has ended. Ask them for a new one.');
    const direct = C.fromCode(text);
    if (direct) { const u = text.match(/&u=([a-z0-9_]+)/)?.[1]; if (u) await this.learnName(direct, u); return direct; }
    const invite = C.parseInvite(text);
    if (!invite) throw new Error('That code isn’t valid. It looks like maya.7k3f9-q2xma, or a long code that starts with sb1.');
    const { box, key } = await C.inviteKeys(invite);
    const pub = await this.pool.find({ kinds: [1059], '#p': [box] }, ev => C.openInvite(invite, key, ev), everywhere(box));
    if (!pub && !this.online) throw new Error('No connection. Try again in a moment.');
    if (!pub) throw new Error('Nobody was found for that code. Check each character, or ask them to open SendBloc and send you a new link.');
    await this.learnName(pub, invite.u);
    return pub;
  }
  // A name from a code is a placeholder until the person's own profile arrives.
  async learnName(pub, u) {
    if (this.avatars[pub] || !C.validName(u) || pub === this.me.pub) return;
    await this.db.put('av:' + pub, this.avatars[pub] = { t: 0, d: '', u });
  }
  // Sent again every 20 days because relays drop messages after 30.
  avatarFor(to) {
    const av = this.avatars[this.me.pub], sent = this.avSent[to];
    return av && (sent?.t !== av.t || sent.at < now() - 20 * DAY) ? av : null;
  }

  async addContact(pub, name) {
    if (pub === this.me.pub) throw new Error("That's your own code.");
    const old = this.convs[pub];
    const via = (!old || old.closed) && this.vias?.[pub]; // which of their links we came through
    this.convs[pub] = { unread: 0, ...old, name: name || old?.name || '', state: 'ok', ...(via && { via }) }; delete this.convs[pub].closed;
    this.watchPeople(); await this.save();
  }
  async addGroup(name, others, ends) { // ends: when it's a room, the time it's erased
    const g = C.newGroup(this.me, name, others, ends), conv = 'g:' + g.id;
    this.convs[conv] = { name, members: g.members, g, gone: [], unread: 0, state: 'ok', accepted: 1 };
    this.watchPeople(); await this.save();
    this.send(conv, `${ends ? 'Started the room' : 'Created the group'} "${name}"`);
    return conv;
  }
  // When a room ends, or 0 for other chats. c.x comes from the link, until we're let in and get the signed one.
  roomEnd(conv) { const c = this.convs[conv]; return conv?.startsWith('g:') && c ? C.roomEnd(c.g) || c.state === 'joining' && c.x || 0 : 0; }
  async endRooms() { for (const conv of Object.keys(this.convs)) { const t = this.roomEnd(conv); if (t && t <= Date.now()) await this.eraseRoom(conv); } }
  async endRoom(conv) { // for everyone, before its time
    const c = this.convs[conv]; if (!this.isAdmin(conv) || !this.roomEnd(conv)) return;
    this.post([this.me.pub, ...this.audience(conv)], { g: C.packGroup(c.g), end: 1 }); await this.eraseRoom(conv);
  }
  async takeEnd(g, m) {
    const conv = 'g:' + g.id, c = this.convs[conv]; if (!C.roomEnd(g) || C.adminOf(c?.g && !C.newerGroup(c.g, g) ? c.g : g) !== m.from) return; // one that doesn't follow from ours proves nothing
    if (c) await this.eraseRoom(conv); else { this.wiped['room' + g.id] = now(); this.saveSoon(); }
  }
  async eraseRoom(conv) {
    const c = this.convs[conv]; if (!c) return;
    this.wiped['room' + conv.slice(2)] = now(); // its messages may still arrive again
    for (const m of this.msgs[conv] || []) { if (m.sent) this.eraseFile({ id: m.id, sent: m.sent }).catch(() => {}); m.dropped = m.deleted = true; }
    delete this.convs[conv]; if (this.active === conv) this.active = null; this.watchPeople();
    await this.clear(conv); await this.boards.drop(conv); delete this.reads[conv]; delete this.told[conv]; this.early = this.early.filter(e => e.body.join.id !== conv.slice(2));
    await this.save(); if (c.state !== 'left' && c.state !== 'blocked') this.onRoomEnd?.(c.name, conv); this.onChange();
  }
  isAdmin(conv) { const g = this.convs[conv]?.g; return !!g && C.adminOf(g) === this.me.pub; }
  // Brings our copy of a group up to date. Returns true if the message that came with it should be shown.
  async takeGroup(g, m, mine) {
    const conv = 'g:' + g.id, inside = g.members.includes(this.me.pub);
    let c = this.convs[conv];
    if (c?.state === 'blocked' || this.wiped['room' + g.id] || C.roomEnd(g) && C.roomEnd(g) <= Date.now()) return false;
    if (!c) {
      if (!inside || this.convs[m.from]?.state === 'blocked' || (!mine && await this.crowded(m.from))) return false;
      c = this.convs[conv] = { name: C.cleanName(g.name) || 'Group', members: g.members, g, gone: [], unread: 0, by: m.from, state: mine || this.convs[m.from]?.state === 'ok' ? 'ok' : 'request' };
      this.watchPeople();
      if (!m.body.text && !mine && !m.body.leave) { await this.notice(conv, 'add', [this.me.pub]); if (this.active !== conv) c.unread++; }
    } else if (!c.g || C.newerGroup(c.g, g)) await this.applyGroup(conv, g);
    else if (c.state === 'joining' && c.g.z === g.z) await this.applyGroup(conv, g);
    this.onChange();
    const waiting = this.early.filter(e => e.body.join.id === g.id);
    if (waiting.length) { this.early = this.early.filter(e => !waiting.includes(e)); for (const e of waiting) await this.takeJoin(e, false); }
    const joined = c.g.w[c.members.indexOf(m.from)];
    if (m.body.leave && (mine ? !(joined > g.v) : g.v >= joined)) { await this.someoneLeft(conv, m, mine); this.onChange(); return false; }
    if (c.gone.includes(m.from) && m.ts > (c.goneAt?.[m.from] || Infinity)) return false; // written after leaving
    return !!joined && c.state !== 'left' && c.state !== 'joining'; // removed people can't write any more
  }
  async applyGroup(conv, g) {
    const c = this.convs[conv], old = c.g, before = c.members, went = c.gone || [], me = this.me.pub, was = c.state, out0 = was === 'left' || was === 'joining';
    const since = (x, p) => x?.w[x.members.indexOf(p)] || 0;
    Object.assign(c, { g, name: C.cleanName(g.name) || 'Group', members: g.members, gone: went.filter(p => since(g, p) && since(g, p) === since(old, p)) });
    if (!since(g, me)) { if (!out0) { c.state = 'left'; await this.notice(conv, 'remove', [me]); } return; }
    if (out0) {
      if (since(g, me) <= (c.leftAt || 0)) return; // signed before they knew we had left
      c.state = was === 'left' ? 'request' : 'ok'; await this.notice(conv, 'add', [me]);
      if (was === 'left') c.unread++;
    } else if (old) {
      const out = before.filter(p => !g.members.includes(p) && !went.includes(p)), added = g.members.filter(p => !before.includes(p));
      if (added.length) await this.notice(conv, 'add', added);
      if (out.length) await this.notice(conv, 'remove', out);
      if (old.name !== g.name) await this.notice(conv, 'name', [], C.cleanName(g.name));
      if (C.adminOf(old) !== C.adminOf(g)) await this.notice(conv, 'admin', [C.adminOf(g)]);
    }
    this.watchPeople();
  }
  async notice(conv, kind, who, name) {
    const last = this.msgs[conv]?.at(-1)?.ts || 0, n = { id: C.newId(), conv, from: 'notice', text: '', notice: { kind, who, name }, ts: Math.max(Date.now(), last + 1), status: 'sent' };
    this.index(n); await this.db.put('m:' + n.from + n.id, n);
  }
  // They can only be rung once we know they've accepted us: they wrote back, or told us they've read something.
  canCall(p) { return this.convs[p]?.state === 'ok' && !!(this.heard[p] || this.reads[p]?.[p]); }
  async addReminder(conv, id, { t, d, h, key }) {
    const n = { id, conv, from: 'notice', text: '', notice: { kind: 'remind', who: [], name: t, d, h, key }, ts: Date.now(), status: 'sent' };
    if (conv === this.me.pub) { this.wiped['notice' + id] = now(); await this.save(); return this.onRemind?.(conv, n); } // our own plans have no chat to note it in
    this.index(n); if (this.active !== conv || !this.visible) this.convs[conv].unread++;
    await this.db.put('m:notice' + id, n); await this.save(); this.onRemind?.(conv, n); this.onChange();
  }
  async logCall(conv, id, r, ts, sec = 0, video = false) {
    const c = this.convs[conv];
    if (c?.state !== 'ok' || this.wiped['notice' + id] || this.seen.has('notice' + id)) return false;
    const n = { id, conv, from: 'notice', text: '', notice: { kind: 'call', who: [], r, sec, v: !!video }, ts: Math.min(ts, Date.now()), status: 'sent' };
    this.index(n); this.msgs[conv].sort(inOrder);
    // Calls from before this device was set up are old news.
    if (r === 'missed' && ts / 1000 > (this.listening[conv] || 0) && (this.active !== conv || !this.visible)) c.unread++;
    await this.db.put('m:notice' + id, n); await this.save(); this.onChange();
    return true;
  }
  // Admin only: sign the next version and send it to everyone it concerns, including people just removed.
  async changeGroup(conv, { name, members, h, reset, renew }) {
    const c = this.convs[conv], old = c.g, list = members || old.members, v = old.v + 1, everyone = new Set([...old.members, ...list]);
    const fewer = old.members.some(p => !list.includes(p)); // people who are out shouldn't get back in with an old link
    const g = C.signGroup(this.me, { ...old, h: h || old.h, name: name || old.name, members: list, w: list.map(p => p !== renew && old.members.includes(p) ? old.w[old.members.indexOf(p)] : v), v, j: old.j + (fewer || reset ? 1 : 0) });
    try { if (!C.readGroup(C.packGroup(g))) return; } catch { return; } // a forged handover
    await this.applyGroup(conv, g);
    this.post([...everyone], { g: C.packGroup(g) });
    await this.save(); this.onChange();
  }
  async someoneLeft(conv, m, mine) {
    const c = this.convs[conv], who = m.from;
    // A new device can get our own requests and departures in any order.
    if (mine && c.state === 'joining' && c.asked >= m.body.g.v) { c.leftAt = Math.max(c.leftAt || 0, m.body.g.v); return; }
    if (mine) { c.leftAt = Math.max(c.leftAt || 0, m.body.g.v); c.state = 'left'; c.unread = 0; await this.clear(conv); await this.boards.drop(conv); return; }
    if (c.state === 'left' || c.state === 'joining') return;
    if (!c.gone.includes(who)) { c.gone.push(who); (c.goneAt ||= {})[who] = m.ts; await this.notice(conv, 'leave', [who]); }
    const pass = m.body.hand, was = C.adminOf(c.g);
    const stay = c.members.filter(p => !c.gone.includes(p));
    // Until we accept the group nothing is sent, because an answer would show a stranger that we're here.
    if (c.state !== 'ok') { if (who === was && pass?.to === this.me.pub) c.pass = { to: pass.to, z: String(pass.z) }; return; }
    if (this.isAdmin(conv)) await this.changeGroup(conv, { members: stay });
    else if (who === was && pass?.to === this.me.pub) await this.changeGroup(conv, { members: stay, h: [...c.g.h, { to: pass.to, z: String(pass.z) }] });
  }
  async leaveGroup(conv, quiet) { // quiet: only our own devices hear about it
    const c = this.convs[conv], me = this.me.pub, others = quiet ? [] : c.members.filter(p => p !== me && !c.gone?.includes(p));
    if (c.g && c.state !== 'left' && c.state !== 'joining') {
      const body = { g: C.packGroup(c.g), leave: 1 };
      if (this.isAdmin(conv) && others.length) body.hand = C.handOver(this.me, c.g, others[0]);
      this.post([me, ...others], body); // our own devices first: if the app closes now, they'd go on showing it
      c.leftAt = c.g.v;
    }
    c.state = 'left'; c.unread = 0; // before clearing, so that nothing arriving meanwhile puts a line back
    await this.clear(conv); await this.boards.drop(conv);
    await this.save(); this.onChange();
  }

  // Joining by link: we ask the admin, and their app lets us in when it next opens.
  async joinGroup({ admin, id, k, name, x }) {
    const conv = 'g:' + id; let c = this.convs[conv];
    if (x <= Date.now() || this.wiped['room' + id]) throw new Error('This room has ended.');
    // Without the admin's signature it only claims to be this group, because those from before admins had no links.
    if (c && !c.g && !['left', 'joining', 'blocked'].includes(c.state)) { await this.clear(conv); await this.boards.drop(conv); c = undefined; }
    if (c && !['left', 'joining', 'blocked'].includes(c.state)) return conv;
    this.convs[conv] = { gone: [], unread: 0, ...c, name: c?.name || name || 'Group', members: c?.members || [this.me.pub, admin], state: 'joining', accepted: 1, refused: '', asked: c?.leftAt || 0, ...(x && { x }) };
    if (!this.convs[conv].members.includes(admin)) this.convs[conv].members = [...this.convs[conv].members, admin];
    this.watchPeople();
    this.post([admin, this.me.pub], { join: { id, k, n: name, left: c?.leftAt || 0, ...(x && { x }) } });
    await this.save(); this.onChange();
    return conv;
  }
  async takeJoin(m, mine) {
    const { join, nojoin } = m.body, id = String((join || nojoin).id), conv = 'g:' + id, c = this.convs[conv]; if (!/^[0-9a-f]{32}$/.test(id)) return;
    if (nojoin) { if (c?.state === 'joining' && c.members.includes(m.from)) { c.refused = ['full', 'over'].includes(nojoin.why) ? nojoin.why : 'old'; this.onChange(); } return; }
    if (mine) { if (c?.state === 'left' && c.leftAt && join.left >= c.leftAt) { c.state = 'joining'; c.asked = join.left; this.onChange(); } else if (!c && !(join.x <= Date.now()) && !this.wiped['room' + id]) { this.convs[conv] = { asked: +join.left || 0, name: String(join.n || 'Group').slice(0, 60), members: [this.me.pub], gone: [], unread: 0, state: 'joining', ...(Number.isSafeInteger(join.x) && { x: join.x }) }; this.onChange(); } return; }
    if (this.convs[m.from]?.state === 'blocked') return;
    if (this.wiped['room' + id]) { if (!(this.refusals ||= new Set()).has(m.from + id)) { this.refusals.add(m.from + id); this.post([m.from], { nojoin: { id, why: 'over' } }); } return; }
    if (!c?.g) { this.early = this.early.filter(e => e.at > now() - 7 * DAY); if (this.early.filter(e => e.from === m.from).length < 5) this.early.push({ at: now(), from: m.from, body: { join: { id, k: String(join.k).slice(0, 16), left: +join.left || 0 } } }); if (this.early.length > 300) this.early.shift(); return; }
    // Only people holding a link we really made get any answer, so nobody can probe whether we're online.
    if (c.g.c !== this.me.pub && !c.g.h.some(p => p.to === this.me.pub)) return; // we never made any
    const first = Math.max(0, c.g.j - 50);
    let j = c.g.j; while (j > first && join.k !== C.joinKey(this.me, { ...c.g, j })) j--;
    if (j === first) return;
    // One refusal each, so an old link can't be used to check again and again whether we're online.
    const no = why => { if ((this.refusals ||= new Set()).has(m.from + id)) return; this.refusals.add(m.from + id); this.post([m.from], { nojoin: { id, why } }); };
    if (!this.isAdmin(conv) || c.state !== 'ok' || j !== c.g.j) return no('old');
    const at = c.g.w[c.members.indexOf(m.from)];
    if (at > join.left) return this.post([m.from], { g: C.packGroup(c.g) });
    if (at) return this.changeGroup(conv, { renew: m.from }); // their return reached us before their leaving
    if (c.members.length >= MAX_GROUP) return no('full');
    await this.changeGroup(conv, { members: [...c.members, m.from] });
  }
  // Group changes wait here until a relay has them, even if the app is closed in between. Resolves once they're stored here.
  post(people, body) {
    const id = C.newId(), ts = Date.now();
    for (const to of people) this.outbox.push({ to, id, ts, body });
    this.flush(); return this.saveNow();
  }
  // For group calls: to everyone at once, and not kept for later, because it would be out of date.
  async signal(people, body) {
    const id = C.newId(), ts = Date.now();
    await Promise.all(people.map(async to => { try { await this.pool.publish(await this.seal(to, this.boxFor(to, true), { id, ts, body }), to); } catch {} }));
  }
  async flush() {
    if (this.flushing || !this.online) return;
    this.flushing = true;
    const failed = new Set(); // people whose relays can't be reached now. What's for them stays in order, and doesn't hold up the rest.
    for (let o; (o = this.outbox.find(o => !failed.has(o.to)));) {
      const { to, id, ts, body } = o, av = body.join && to !== this.me.pub ? this.avatarFor(to) : null, done = () => { const i = this.outbox.indexOf(o); if (i >= 0) this.outbox.splice(i, 1); };
      try {
        await this.pool.publish(await this.seal(to, this.boxFor(to, !body.join, !!body.read), { id, ts, body: av ? { ...body, av } : body }), to);
        if (av) this.avSent[to] = { t: av.t, at: now() };
        done(); this.saveSoon();
      } catch (e) { // continues when a relay next connects
        if (e.message !== 'No connection.' && (o.tries = (o.tries || 0) + 1) > 20) done();
        if (!this.online) break; failed.add(to);
      }
    }
    this.flushing = false;
  }

  async sendFile(conv, kind, bytes, more, re) {
    if (!bytes.length) throw new Error('That file is empty.');
    if (bytes.length > F.MAX_FILE) throw new Error('Files can be up to 20 MB.');
    const file = F.describe(kind, bytes, more), id = C.newId();
    try { await this.db.putFile(this.me.pub + id, bytes); } catch { throw new Error('There isn’t enough space on this device.'); }
    file.have = 1; await this.send(conv, F.oldText(file), { id, file, sent: { k: C.newSigner(), ids: [] }, ...(re && { re }) });
  }
  async send(conv, text, more) {
    if (text.length > MAX_TEXT) throw new Error(`Messages can be up to ${MAX_TEXT} characters.`);
    const m = { id: C.newId(), conv, from: this.me.pub, text, ts: this.lastSent = Math.max(Date.now(), (this.lastSent || 0) + 1), status: 'sending', done: [], ...more };
    if (isSecret(conv)) { if (this.convs[conv].state !== 'ok') return; if (this.convs[conv].x) m.x = this.convs[conv].x; }
    if (!this.convs[conv]) return; // a room that ended meanwhile
    this.convs[conv].accepted = 1;
    this.index(m); this.msgs[conv].sort(inOrder);
    await this.deliver(m);
  }
  // The private pair mailbox is used only while we know the other side is watching it.
  boxFor(to, quiet = false, always = false) {
    const w = C.weekOf(now()), box = quiet ? C.quietBox : C.pairBox;
    return always || to === this.me.pub || this.heard[to] > Date.now() - 14 * DAY * 1000 ? box(this.me, this.me.pub, to, w) : C.introBox(to, w);
  }
  async deliver(m) {
    m.status = 'sending'; delete m.error; this.onChange();
    const key = 'm:' + m.from + m.id;
    try { await this.db.put(key, m); } catch (e) { m.status = 'failed'; m.error = this.isFull(e) ? 'This device is out of space.' : e.message; return this.onChange(); }
    const c = this.convs[m.conv], group = m.conv.startsWith('g:'), secret = isSecret(m.conv); if (!c) { await this.db.del(key); return; }
    if (m.file && !m.file.up) {
      const sent = m.sent; let kept = Date.now();
      try {
        const bytes = await this.db.getFile(m.from + m.id); if (!bytes) throw new Error('The file is gone from this device.');
        this.moved(m, 0);
        await F.upload(this.pool, m.file, bytes, sent, n => { this.moved(m, n); if (Date.now() - kept > 200 && !m.deleted) { kept = Date.now(); this.db.put(key, m).catch(() => {}); } }, () => m.deleted || this.stopped);
        if (!m.deleted && !this.stopped) m.file.up = 1;
      } catch (e) { if (!m.deleted) { m.status = 'failed'; m.error = e.message; } }
      delete this.moving[m.from + m.id];
      if (m.deleted) return this.eraseFile({ sent }); // deleted while it was still going out
      if (this.stopped) return;
      await this.db.put(key, m);
      if (!m.file.up) return this.onChange();
      // Kept apart from the message, because a large file has hundreds of pieces.
      await this.db.putFile('ids:' + m.id, new TextEncoder().encode(JSON.stringify(sent.ids))); m.sent = { k: sent.k, ids: [], at: sent.at }; await this.db.put(key, m);
    }
    const extra = secret ? {} : { ...(m.file && { file: F.wire(m.file) }), ...(m.re && { re: m.re }), ...(m.card && { card: m.card }), ...(m.pay && { pay: packPay(m.pay) }) };
    let body; try { if (secret) body = { sec: { id: m.conv.slice(2), k: 'msg', ...await this.secrets.box(m) } }; } catch (e) { m.status = 'failed'; m.error = e.message; return this.onChange(); }
    body ||= c.g ? { text: m.text, ...extra, g: C.packGroup(c.g) } : group ? { text: m.text, ...extra, g: { id: m.conv.slice(2), name: c.name, members: c.members } } : { text: m.text, ...extra, peer: m.conv, ...(c.via && { via: c.via }) };
    const others = group ? c.members.filter(a => a !== this.me.pub && !c.gone?.includes(a)) : [c.peer || m.conv];
    try {
      this.pool.warm(others); await Promise.all(others.map(p => this.kemFor(p)));
      // The last copy goes to our own mailbox so our other devices show the message too.
      // In a different order each time, so relays can't recognise a group by its sequence of mailboxes.
      for (const to of [...others.map(p => [Math.random(), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]), ...(secret ? [] : [this.me.pub])]) {
        if (m.deleted) break; // deleted while it was still going out
        if (m.done.includes(to)) continue;
        const av = this.avatarFor(to);
        await this.pool.publish(await this.seal(to, this.boxFor(to), { id: m.id, ts: m.ts, body: av ? { ...body, av } : body }), to);
        if (av) { this.avSent[to] = { t: av.t, at: now() }; this.saveSoon(); }
        m.done.push(to); if (to !== this.me.pub) this.wakeUp([to]);
      }
      m.status = 'sent'; delete m.done; delete m.box;
    } catch (e) { m.status = 'failed'; m.error = e.message; }
    if (m.deleted) m.status = 'sent';
    if (!m.dropped) await this.db.put(key, m).catch(e => this.isFull(e));
    this.onChange();
  }
  async openConv(conv) {
    this.active = conv; this.readSoon();
    if (conv && this.convs[conv].unread) { this.convs[conv].unread = 0; await this.save(); }
  }
  async update(conv, patch) {
    const c = Object.assign(this.convs[conv], patch), pass = c.pass;
    if (patch.state === 'ok' && c.more) { delete c.more; this.doing.clear(); this.synced = {}; this.pool?.resubscribe(); } // now for the ones that were left on the relays
    if (patch.state === 'ok') { c.accepted = 1; delete c.pass; if (pass && c.g) await this.changeGroup(conv, { members: c.members.filter(p => !c.gone.includes(p)), h: [...c.g.h, pass] }); }
    if (conv === this.active) this.readSoon(); this.watchPeople(); await this.save(); this.onChange(); if (patch.state === 'ok') { this.collectFiles(); this.keepWake(); } }
  // One at a time, because it runs often.
  checkBoards() { return this.checking ||= Promise.resolve().then(() => this.boards.check()).catch(() => {}).finally(() => { this.checking = null; }); }
  async clear(conv) {
    if (this.convs[conv]?.state === 'left') await this.boards.drop(conv);
    for (const m of this.msgs[conv] || []) m.dropped = true; // one that's still going out isn't stored again
    for (const m of this.msgs[conv] || []) { await this.db.del('m:' + m.from + m.id); if (m.file) { m.deleted = true; await this.db.delFile(m.from + m.id); } }
    delete this.msgs[conv];
  }
  async block(conv) {
    // Strangers who added us to a group aren't told anything. For a person it's set first, so nothing they send meanwhile gets through.
    if (conv.startsWith('g:')) await this.leaveGroup(conv, this.convs[conv].state === 'request'); else this.convs[conv].state = 'blocked';
    for (const [id] of this.secrets.with(conv)) await this.secrets.remove(id);
    await this.clear(conv); await this.boards.drop(conv); await this.boards.forget(conv); this.early = this.early.filter(e => e.from !== conv); await this.update(conv, { state: 'blocked', unread: 0 }); if (this.wakeSent[conv]) this.onWakeLeak?.();
  }
  async erase() { this.stop(); await this.queue; await this.db.destroy(); }
}
function validGroup(g) {
  return typeof g.id === 'string' && /^[0-9a-f]{32}$/.test(g.id) && typeof g.name === 'string' && Array.isArray(g.members) && g.members.length <= MAX_GROUP && g.members.every(C.isPub);
}
