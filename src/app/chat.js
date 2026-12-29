import { identity, verifyKey, seal, open, newId } from './crypto.js';
import { openDb } from './db.js';
import { api, shareWithBackground } from './platform.js';

export const MAX_GROUP = 20;
const MAX_TEXT = 8000;

// State and protocol logic, no UI. Conversation ids are a wallet address or "g:<group id>".
export class Chat {
  constructor(phrase, onChange) {
    this.me = identity(phrase); this.onChange = onChange;
    this.convs = {}; this.msgs = {}; this.seen = new Set(); this.keys = {};
    this.cursor = ''; this.online = null; this.error = ''; this.timer = 0; this.lastActivity = Date.now();
  }
  async start() {
    this.db = await openDb(this.me);
    const all = await this.db.all();
    const meta = all.get('meta');
    if (meta) { this.convs = meta.convs; this.cursor = meta.cursor; }
    for (const [k, m] of all) if (k.startsWith('m:')) {
      if (m.status === 'sending') m.status = 'failed'; // the app closed mid-send
      this.index(m);
    }
    for (const list of Object.values(this.msgs)) list.sort((a, b) => a.ts - b.ts);
    this.running = true;
    this.poll();
  }
  stop() { this.running = false; clearTimeout(this.timer); }
  save() { return this.db.put('meta', { convs: this.convs, cursor: this.cursor }); }
  index(m) { this.seen.add(m.from + m.id); (this.msgs[m.conv] ||= []).push(m); }
  async signIn() {
    await api('register', { address: this.me.address, pub: this.me.pub, sig: this.me.keySig });
    this.token = (await api('login', this.me.proof('login'))).token;
  }

  // Polls quickly during a conversation and slows down when idle or hidden.
  delay() {
    if (this.error) return 15000;
    if (document.hidden) return 60000;
    const idle = Date.now() - this.lastActivity;
    return idle < 60e3 ? 2500 : idle < 600e3 ? 8000 : 25000;
  }
  wake() { this.lastActivity = Date.now(); if (this.running) this.poll(); }
  async poll() {
    clearTimeout(this.timer);
    if (this.polling) return;
    this.polling = true;
    const before = this.online + this.error;
    try {
      if (!this.token) await this.signIn();
      let more = true;
      while (more && this.running) {
        const r = await api('inbox', { token: this.token, after: this.cursor });
        for (const it of r.items) { await this.receive(it); this.cursor = it.id; }
        if (r.items.length) { await this.save(); this.lastActivity = Date.now(); this.onChange(); }
        more = r.more;
      }
      await shareWithBackground({ token: this.token, after: this.cursor });
      this.online = true; this.error = '';
    } catch (e) {
      if (e.status === 401) this.token = null;
      this.online = false; this.error = e.message;
    }
    this.polling = false;
    if (before !== this.online + this.error) this.onChange();
    if (this.running) this.timer = setTimeout(() => this.poll(), this.delay());
  }

  async receive({ id: sid, env }) {
    let m; try { m = await open(this.me, env); } catch { return; } // junk or forged
    const b = m.body, mine = m.from === this.me.address;
    if (typeof m.id !== 'string' || !b || typeof b.text !== 'string' || b.text.length > MAX_TEXT || this.seen.has(m.from + m.id)) return;
    let conv;
    if (b.g) {
      if (!validGroup(b.g) || !b.g.members.includes(this.me.address)) return;
      conv = 'g:' + b.g.id;
      const known = this.convs[conv];
      if (!(known ? known.members : b.g.members).includes(m.from)) return;
      if (!known) this.convs[conv] = { name: b.g.name.slice(0, 60), members: b.g.members, unread: 0, state: mine || this.convs[m.from]?.state === 'ok' ? 'ok' : 'request' };
    } else {
      conv = mine ? b.peer : m.from;
      if (!/^0x[0-9a-f]{40}$/.test(conv)) return;
      this.convs[conv] ||= { name: '', unread: 0, state: 'request' };
    }
    const c = this.convs[conv];
    if (c.state === 'blocked' || (!mine && this.convs[m.from]?.state === 'blocked')) return;
    if (mine) c.state = 'ok';
    const msg = { id: m.id, conv, from: m.from, text: b.text, ts: Number(sid.split('-')[0]), status: 'sent' };
    this.index(msg);
    if (!mine && !(this.active === conv && !document.hidden)) c.unread++;
    await this.db.put('m:' + m.from + m.id, msg);
  }

  async keyFor(address) {
    if (this.keys[address]) return this.keys[address];
    const k = await api('key', { address });
    if (!verifyKey(address, k)) throw new Error("This contact's key failed verification, so nothing was sent.");
    return (this.keys[address] = k.pub);
  }
  async addContact(address, name) {
    if (address === this.me.address) throw new Error("That's your own address.");
    await this.keyFor(address);
    const old = this.convs[address];
    this.convs[address] = { unread: 0, ...old, name: name || old?.name || '', state: 'ok' };
    await this.save();
    return address;
  }
  async addGroup(name, others) {
    const conv = 'g:' + newId();
    this.convs[conv] = { name, members: [this.me.address, ...others], unread: 0, state: 'ok' };
    await this.save();
    await this.send(conv, `Created the group "${name}"`);
    return conv;
  }
  async send(conv, text) {
    if (text.length > MAX_TEXT) throw new Error(`Messages can be up to ${MAX_TEXT} characters.`);
    const m = { id: newId(), conv, from: this.me.address, text, ts: Date.now(), status: 'sending', done: [] };
    this.index(m);
    await this.deliver(m);
  }
  async deliver(m) {
    m.status = 'sending'; delete m.error; this.onChange();
    const key = 'm:' + m.from + m.id;
    await this.db.put(key, m);
    const c = this.convs[m.conv], group = m.conv.startsWith('g:');
    const body = group ? { text: m.text, g: { id: m.conv.slice(2), name: c.name, members: c.members } } : { text: m.text, peer: m.conv };
    const others = group ? c.members.filter(a => a !== this.me.address) : [m.conv];
    try {
      this.keys[this.me.address] = this.me.pub;
      // The last copy goes to our own mailbox so our other devices show the message too.
      for (const to of [...others, this.me.address]) {
        if (m.done.includes(to)) continue;
        await api('send', { to, env: await seal(this.me, to, await this.keyFor(to), m.id, body), quiet: to === this.me.address });
        m.done.push(to);
      }
      m.status = 'sent'; delete m.done;
    } catch (e) { m.status = 'failed'; m.error = e.message; }
    await this.db.put(key, m);
    this.lastActivity = Date.now();
    this.onChange();
  }
  async openConv(conv) {
    this.active = conv;
    if (conv && this.convs[conv].unread) { this.convs[conv].unread = 0; await this.save(); }
  }
  async update(conv, patch) { Object.assign(this.convs[conv], patch); await this.save(); this.onChange(); }
  async clear(conv) {
    for (const m of this.msgs[conv] || []) await this.db.del('m:' + m.from + m.id);
    delete this.msgs[conv];
  }
  async block(conv) { await this.clear(conv); await this.update(conv, { state: 'blocked', unread: 0 }); }
  async deleteAccount() { await api('delete', this.me.proof('delete')); this.stop(); await this.db.destroy(); }
}
function validGroup(g) {
  return typeof g.id === 'string' && /^[0-9a-f]{32}$/.test(g.id) && typeof g.name === 'string' && Array.isArray(g.members)
    && g.members.length <= MAX_GROUP && g.members.every(a => typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a));
}
