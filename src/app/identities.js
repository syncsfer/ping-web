// More than one identity in the same app.
// alias      its keys are worked out from the main account's 12 words and a random tag, so the words bring it back. Only the
//            tag, the name you gave it and whether it still exists are sent, encrypted, to your own other devices.
// temporary  its keys are random and exist only on this device. When its time is up they are erased, and with them any way
//            to read what was sent to it.
// Each one has its own keys, contacts, history and relay connections. Nothing sent by one mentions another.
import * as C from './crypto.js';
import { openDb } from './db.js';
const DAY = 86400000;
export const MOST = 5, LASTS = [['1 hour', DAY / 24], ['1 day', DAY], ['1 week', 7 * DAY], ['1 month', 30 * DAY]];
export const validLabel = n => typeof n === 'string' && !!n.trim() && n.length <= 30;
const validAlias = a => a && typeof a === 'object' && /^[0-9a-f]{16}$/.test(a.id) && validLabel(a.name) && Number.isSafeInteger(a.at) && a.at > 0 && a.at < Date.now() + DAY;

export class Identities {
  // run(item, phrase) starts one and returns its Chat. ended(item, chat) is called before one is erased.
  constructor(main, phrase, { run, ended, change }) {
    this.main = main; this.phrase = phrase; this.run = run; this.ended = ended; this.change = change;
    this.list = []; this.chats = {}; this.sentAt = 0; this.work = Promise.resolve(); this.begun = new Promise(ok => { this.open = ok; });
    main.onIds = v => this.take(v); main.aliases = () => this.aliases();
  }
  get live() { return this.list.filter(i => !i.gone); }
  aliases() { return this.list.filter(i => i.kind === 'alias').map(({ id, name, at, gone }) => ({ id, name, at, ...(gone && { gone: 1 }) })); }
  phraseOf(i) { return i.kind === 'alias' ? C.aliasPhrase(this.phrase, i.id) : i.phrase; }
  // One change at a time, so that two can't overwrite each other or start the same identity twice.
  do(job) { const p = this.work.then(job); this.work = p.catch(() => {}); return p; }
  save() { return this.main.db.put('ids', { list: this.list, sentAt: this.sentAt }); }
  start() {
    const p = this.do(async () => {
      const kept = await this.main.db.get('ids'); if (kept) { this.list = kept.list; this.sentAt = kept.sentAt; }
      await this.settle(); this.tell();
      if (!this.stopped) this.timer = setInterval(() => this.tick(), 15000);
    });
    this.open(); return p; // what our other devices said waits until our own list has been read
  }
  tick() { return this.do(async () => { if (this.list.some(i => !i.gone && i.until <= Date.now())) await this.settle(); this.tell(); }).catch(() => {}); }
  stop() { this.stopped = true; clearInterval(this.timer); for (const c of Object.values(this.chats)) c.stop(); }

  // Makes what's running match the list: erases what has ended and starts what hasn't been.
  async settle() {
    for (const i of [...this.list]) {
      if (this.stopped) return;
      // Marked first and forgotten last, so that closing the app halfway only means finishing next time.
      if (!i.gone && i.until <= Date.now()) { i.gone = 1; await this.save(); }
      if (i.gone && !i.erased) {
        const chat = this.chats[i.id]; delete this.chats[i.id];
        if (chat) { await this.ended(i, chat); await chat.erase(); } else await (await openDb(C.identity(this.phraseOf(i)), true)).destroy();
        if (i.kind === 'alias') i.erased = 1; else this.list.splice(this.list.indexOf(i), 1);
        await this.save(); this.change();
      } else if (!i.gone && !this.chats[i.id]) { this.chats[i.id] = await this.run(i, this.phraseOf(i)); if (this.stopped) this.chats[i.id].stop(); this.change(); }
    }
  }
  add(name, lasts) {
    return this.do(async () => {
      if (!validLabel(name)) throw new Error('Give it a name of up to 30 characters.');
      if (this.live.length >= MOST) throw new Error(`You can have up to ${MOST} besides your main one. Delete one first.`);
      const at = Date.now(), i = { id: C.newId().slice(0, 16), name: name.trim(), at, ...(lasts ? { kind: 'temporary', phrase: C.newPhrase(), until: at + lasts } : { kind: 'alias' }) };
      this.list.push(i); await this.save(); await this.settle();
      if (!lasts) this.tell(true);
      return i;
    });
  }
  rename(i, name) { return this.do(async () => { if (!validLabel(name)) throw new Error('Give it a name of up to 30 characters.'); i.name = name.trim(); i.at = Math.max(Date.now(), i.at + 1); await this.save(); if (i.kind === 'alias') this.tell(true); this.change(); }); }
  remove(i) { return this.do(async () => { i.gone = 1; i.at = Math.max(Date.now(), i.at + 1); await this.save(); if (i.kind === 'alias') this.tell(true); await this.settle(); }); }

  // To our own other devices, again every week because relays drop messages after 30 days.
  tell(now) {
    const ids = this.aliases(); if (!ids.length || this.stopped || !now && this.sentAt > Date.now() - 7 * DAY) return;
    this.sentAt = Date.now(); this.main.post([this.main.me.pub], { ids }); this.save().catch(() => {});
  }
  // From our other devices, or from a backup. The newest change to each one wins, and a deleted one stays deleted.
  take(ids) {
    if (!Array.isArray(ids)) return;
    return this.begun.then(() => this.do(async () => {
      let news = false;
      for (const a of ids.slice(0, 200)) {
        if (!validAlias(a)) continue;
        const i = this.list.find(x => x.id === a.id);
        if (!i) { this.list.push({ id: a.id, kind: 'alias', name: a.name, at: a.at, ...(a.gone && { gone: 1, erased: 1 }) }); news = true; }
        else if (i.kind === 'alias' && !i.gone && (a.gone || a.at > i.at)) { i.name = a.name; i.at = a.at; if (a.gone) i.gone = 1; news = true; }
      }
      if (news) { await this.save(); await this.settle(); this.change(); }
    }));
  }
  // The whole account is leaving this device.
  async eraseAll() {
    this.stop(); await this.work;
    for (const i of this.list.filter(i => !i.erased)) { const c = this.chats[i.id]; if (c) await c.erase(); else await (await openDb(C.identity(this.phraseOf(i)), true)).destroy(); }
  }
}
