import * as C from './crypto.js';
import { openDb } from './db.js';
import { Pool, allRelays } from './relays.js';
import { shareWithBackground } from './platform.js';
import { validAvatar } from './images.js';

export const MAX_GROUP = 20;
const MAX_TEXT = 8000, DAY = 86400, KEEP = 30 * DAY;
const now = () => Math.floor(Date.now() / 1000);

// State and protocol logic, no UI. Conversation ids are a public key or "g:<group id>".
export class Chat {
  constructor(phrase, onChange) {
    this.me = C.identity(phrase); this.onChange = onChange;
    this.convs = {}; this.msgs = {}; this.seen = new Set();
    this.events = {};   // relay event ids already handled -> time
    this.heard = {};    // person -> when we last received from them
    this.listening = {}; // person -> when we began watching their mailbox
    this.avatars = {};  // person -> profile { t: when it was set, d: picture, u: username, g: is a guest }
    this.invite = {};   // our short code, and when relays were last given it
    this.avSent = {};   // person -> which of our pictures they were last sent, and when
    this.synced = {};   // relay -> last complete sync
    this.queue = Promise.resolve(); this.lastActivity = Date.now();
  }
  async start() {
    this.db = await openDb(this.me);
    const all = await this.db.all(), meta = all.get('meta');
    if (meta) Object.assign(this, meta);
    for (const id in this.events) if (this.events[id] < now() - KEEP - 3 * DAY) delete this.events[id];
    for (const [k, v] of all) if (k.startsWith('av:')) this.avatars[k.slice(3)] = v;
    for (const [k, m] of all) if (k.startsWith('m:')) {
      if (m.status === 'sending') m.status = 'failed'; // the app closed mid-send
      if (this.convs[m.conv]) this.index(m); // otherwise it is collected again from the relays
    }
    for (const list of Object.values(this.msgs)) list.sort((a, b) => a.ts - b.ts);
    this.watchPeople();
    this.pool = new Pool({
      filters: url => this.filters(url), onStatus: () => { this.onChange(); this.keepInvite(); },
      onSynced: (url, started) => { this.queue = this.queue.then(() => { this.synced[url] = Math.floor(started / 1000); return this.save(); }).catch(() => {}); },
      onEvent: ev => {
        const id = String(ev?.id).slice(0, 20);
        if (this.events[id]) return;
        this.events[id] = now();
        this.queue = this.queue.then(() => this.receive(ev)).catch(() => {}).then(() => this.saveSoon());
      },
    });
    this.pool.open(allRelays());
    this.week = C.weekOf(now());
    this.timer = setInterval(() => { if (this.week !== C.weekOf(now())) { this.week = C.weekOf(now()); this.pool.resubscribe(); } }, 60000);
  }
  stop() { clearInterval(this.timer); clearTimeout(this.saveTimer); this.pool?.close(); }
  get online() { return this.pool?.up > 0; }
  wake() { this.pool?.wake(); }
  async save() {
    await this.db.put('meta', { convs: this.convs, events: this.events, heard: this.heard, listening: this.listening, synced: this.synced, avSent: this.avSent, invite: this.invite });
    // The extension's background worker gets mailbox labels to count, and nothing that decrypts.
    const w = C.weekOf(now()), boxes = [];
    for (let i = w - 1; i < w + 4; i++) { boxes.push(C.introBox(this.me.pub, i)); for (const p of this.people()) boxes.push(C.pairBox(this.me, p, this.me.pub, i)); }
    await shareWithBackground({ relays: allRelays(), boxes, seen: Object.keys(this.events).filter(e => this.events[e] > now() - 3 * DAY), since: now() - DAY });
  }
  index(m) { this.seen.add(m.from + m.id); (this.msgs[m.conv] ||= []).push(m); }

  people() {
    const s = new Set();
    for (const [id, c] of Object.entries(this.convs)) if (c.state !== 'blocked') for (const p of c.members || [id]) if (p !== this.me.pub && this.convs[p]?.state !== 'blocked') s.add(p);
    return [...s];
  }
  watchPeople() {
    let added = false;
    for (const p of [this.me.pub, ...this.people()]) if (!this.listening[p]) { this.listening[p] = now(); added = true; }
    if (added && this.pool) this.pool.resubscribe();
  }
  // Relay events carry a time up to a day old, hence the two day overlap.
  filters(url) {
    const t = now(), oldest = t - KEEP - DAY, last = this.synced[url] || 0, resume = Math.max(oldest, last - 2 * DAY);
    const old = [], fresh = [];
    const add = (list, since, box) => { for (let w = C.weekOf(since); w <= C.weekOf(t) + 1; w++) list.push(box(w)); };
    add(old, resume, w => C.introBox(this.me.pub, w));
    for (const p of [this.me.pub, ...this.people()]) {
      const isNew = (this.listening[p] || t) >= last;
      add(isNew ? fresh : old, isNew ? oldest : resume, w => C.pairBox(this.me, p, this.me.pub, w));
    }
    const out = [];
    for (const [list, since] of [[old, resume], [fresh, oldest]]) for (let i = 0; i < list.length; i += 100) out.push({ kinds: [1059], '#p': list.slice(i, i + 100), since });
    return out;
  }

  async receive(ev) {
    const m = await C.open(this.me, ev); // throws on junk or forged events
    const b = m.body, mine = m.from === this.me.pub;
    if (typeof m.id !== 'string' || !Number.isFinite(m.ts) || !b) return;
    if (mine || this.convs[m.from]?.state !== 'blocked') await this.takeAvatar(m.from, b.av);
    if (typeof b.text !== 'string' || b.text.length > MAX_TEXT || this.seen.has(m.from + m.id)) return;
    if (!mine) this.heard[m.from] = Math.max(this.heard[m.from] || 0, Math.min(m.ts, Date.now()));
    let conv;
    if (b.g) {
      if (!validGroup(b.g) || !b.g.members.includes(this.me.pub)) return;
      conv = 'g:' + b.g.id;
      const known = this.convs[conv];
      if (!(known ? known.members : b.g.members).includes(m.from)) return;
      if (!known) this.convs[conv] = { name: b.g.name.slice(0, 60), members: b.g.members, unread: 0, state: mine || this.convs[m.from]?.state === 'ok' ? 'ok' : 'request' };
    } else {
      conv = mine ? b.peer : m.from;
      if (!C.isPub(conv)) return;
      this.convs[conv] ||= { name: '', unread: 0, state: 'request' };
    }
    const c = this.convs[conv];
    if (c.state === 'blocked' || (!mine && this.convs[m.from]?.state === 'blocked')) return;
    if (mine) c.state = 'ok';
    const msg = { id: m.id, conv, from: m.from, text: b.text, ts: Math.min(m.ts, Date.now()), status: 'sent' };
    this.index(msg);
    this.msgs[conv].sort((x, y) => x.ts - y.ts);
    if (!mine && !(this.active === conv && !document.hidden)) c.unread++;
    await this.db.put('m:' + m.from + m.id, msg);
    this.watchPeople();
    this.onChange();
  }
  // Duplicates and junk are recorded too, so they aren't counted as new later.
  saveSoon() { this.saveTimer ||= setTimeout(() => { this.saveTimer = 0; this.save().catch(() => {}); }, 300); }

  // Pictures travel inside encrypted messages, so relays never see them.
  async takeAvatar(from, av) {
    if (!av || !Number.isFinite(av.t) || !validAvatar(av.d) || (av.u && !C.validName(av.u)) || this.avatars[from]?.t >= av.t) return;
    if (!this.avatars[from] && Object.keys(this.avatars).length > 1000) return; // strangers can't fill the disk
    this.avatars[from] = { t: av.t, d: av.d, u: av.u || '', g: !!av.g };
    await this.db.put('av:' + from, this.avatars[from]);
    this.onChange();
    if (from === this.me.pub) this.keepInvite();
  }
  async setProfile(patch) {
    const me = this.me.pub, av = this.avatars[me] = { d: '', u: '', ...this.avatars[me], ...patch, t: Date.now() };
    await this.db.put('av:' + me, av);
    this.onChange(); this.keepInvite();
    // Our other devices get it now. If that fails, it goes along with the next message.
    C.seal(this.me, me, this.boxFor(me), { id: C.newId(), ts: Date.now(), body: { av } }).then(ev => this.pool.publish(ev)).catch(() => {});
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
        const code = this.invite;
        await this.pool.publish(await C.sealInvite(await C.inviteKeys(code), this.me.pub));
        code.at = now(); await this.save(); this.onChange();
      }
    } catch {} // tried again when a relay next connects
    this.inviting = false;
    if (this.username !== u) this.keepInvite();
  }
  // Turns whatever someone pasted into a public key.
  async resolve(text) {
    const direct = C.fromCode(text);
    if (direct) { const u = text.match(/&u=([a-z0-9_]+)/)?.[1]; if (u) await this.learnName(direct, u); return direct; }
    const invite = C.parseInvite(text);
    if (!invite) throw new Error('That code isn’t valid. It looks like maya.7k3f9-q2xma, or a long code that starts with sb1.');
    const { box, key } = await C.inviteKeys(invite);
    const pub = await this.pool.find({ kinds: [1059], '#p': [box] }, ev => C.openInvite(invite, key, ev));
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
    this.convs[pub] = { unread: 0, ...old, name: name || old?.name || '', state: 'ok' };
    this.watchPeople(); await this.save();
  }
  async addGroup(name, others) {
    const conv = 'g:' + C.newId();
    this.convs[conv] = { name, members: [this.me.pub, ...others], unread: 0, state: 'ok' };
    this.watchPeople(); await this.save();
    this.send(conv, `Created the group "${name}"`);
    return conv;
  }
  async send(conv, text) {
    if (text.length > MAX_TEXT) throw new Error(`Messages can be up to ${MAX_TEXT} characters.`);
    const m = { id: C.newId(), conv, from: this.me.pub, text, ts: Date.now(), status: 'sending', done: [] };
    this.index(m);
    await this.deliver(m);
  }
  // The private pair mailbox is used only while we know the other side is watching it.
  boxFor(to) {
    const w = C.weekOf(now());
    return to === this.me.pub || this.heard[to] > Date.now() - 14 * DAY * 1000 ? C.pairBox(this.me, this.me.pub, to, w) : C.introBox(to, w);
  }
  async deliver(m) {
    m.status = 'sending'; delete m.error; this.onChange();
    const key = 'm:' + m.from + m.id;
    await this.db.put(key, m);
    const c = this.convs[m.conv], group = m.conv.startsWith('g:');
    const body = group ? { text: m.text, g: { id: m.conv.slice(2), name: c.name, members: c.members } } : { text: m.text, peer: m.conv };
    const others = group ? c.members.filter(a => a !== this.me.pub) : [m.conv];
    try {
      // The last copy goes to our own mailbox so our other devices show the message too.
      for (const to of [...others, this.me.pub]) {
        if (m.done.includes(to)) continue;
        const av = this.avatarFor(to);
        await this.pool.publish(await C.seal(this.me, to, this.boxFor(to), { id: m.id, ts: m.ts, body: av ? { ...body, av } : body }));
        if (av) { this.avSent[to] = { t: av.t, at: now() }; this.saveSoon(); }
        m.done.push(to);
      }
      m.status = 'sent'; delete m.done;
    } catch (e) { m.status = 'failed'; m.error = e.message; }
    await this.db.put(key, m);
    this.onChange();
  }
  async openConv(conv) {
    this.active = conv;
    if (conv && this.convs[conv].unread) { this.convs[conv].unread = 0; await this.save(); }
  }
  async update(conv, patch) { Object.assign(this.convs[conv], patch); this.watchPeople(); await this.save(); this.onChange(); }
  async clear(conv) {
    for (const m of this.msgs[conv] || []) await this.db.del('m:' + m.from + m.id);
    delete this.msgs[conv];
  }
  async block(conv) { await this.clear(conv); await this.update(conv, { state: 'blocked', unread: 0 }); }
  async erase() { this.stop(); await this.queue; await this.db.destroy(); }
}
function validGroup(g) {
  return typeof g.id === 'string' && /^[0-9a-f]{32}$/.test(g.id) && typeof g.name === 'string' && Array.isArray(g.members) && g.members.length <= MAX_GROUP && g.members.every(C.isPub);
}
