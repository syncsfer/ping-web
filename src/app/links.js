// Named invite links and printed codes. No server knows about them: a link is the ordinary contact code with a random key
// added, and the newcomer's app sends that key back inside its first encrypted messages. Our own app then decides.
// k: the key, name: only we see it, one: for one person, in: let people in without asking, x: when it ends,
// at: when it was last changed, who: who used it, for links that work once.
import * as C from './crypto.js';
const DAY = 86400000, MOST = 50;
export const LINK_ENDS = [['Never', 0], ['1 day', DAY], ['1 week', 7 * DAY], ['1 month', 30 * DAY]];
export const isKey = k => typeof k === 'string' && /^[0-9a-f]{16}$/.test(k);
export const linkKey = text => String(text).match(/&k=([0-9a-f]{16})(?![\w])/)?.[1];
const validName = n => typeof n === 'string' && !!n.trim() && n.length <= 40, when = t => Number.isSafeInteger(t) && t >= 0;
const read = l => l && typeof l === 'object' && isKey(l.k) && when(l.at) && l.at < Date.now() + DAY && (l.gone ? { k: l.k, at: l.at, name: validName(l.name) ? l.name : 'Old link', gone: 1 }
  : validName(l.name) && when(l.x || 0) ? { k: l.k, at: l.at, name: l.name, one: l.one ? 1 : 0, in: l.in ? 1 : 0, x: l.x || 0, ...(l.one && { who: (Array.isArray(l.who) ? l.who : []).filter(C.isPub).slice(0, 5) }) } : null);

export class Links {
  constructor(chat) { this.chat = chat; }
  get list() { return this.chat.linkList; }
  get live() { return this.list.filter(l => !l.gone).sort((a, b) => b.at - a.at); }
  find(k) { return this.list.find(l => l.k === k); }
  people(k) { return Object.values(this.chat.convs).filter(c => c.came === k).length; }
  ended(l) { return !!(l.gone || l.x && l.x <= Date.now() || l.one && l.who.length); }

  // Someone we don't know has written with this key. in: let them in, ask: an ordinary request, shut: tell them it's over.
  arrive(from, k, ts) {
    const l = this.find(k); if (!l) return 'ask'; // made on another device that we haven't heard from yet
    if (l.gone || l.x && ts > l.x || l.one && l.who.length && !l.who.includes(from)) return 'shut';
    if (l.x && Date.now() > l.x) return 'ask'; // sent in time, they say, but only their own clock says so
    if (l.one && !l.who.length) { l.who.push(from); this.tell([l]); }
    return l.in ? 'in' : 'ask';
  }
  async add({ name, one, in: open, x }) {
    if (!validName(name)) throw new Error('Give it a name of up to 40 characters.');
    if (this.live.length >= MOST) throw new Error(`You can have up to ${MOST} at a time. Turn one off first.`);
    const l = read({ k: C.newId().slice(0, 16), at: Date.now(), name: name.trim(), one, in: open, x, who: [] });
    this.list.push(l); await this.changed(l); return l;
  }
  async change(k, patch) { const l = this.find(k); if (patch.name !== undefined && !validName(patch.name)) throw new Error('Give it a name of up to 40 characters.'); Object.assign(l, patch, { at: Math.max(Date.now(), l.at + 1) }); await this.changed(l); }
  // Kept as a name and a key, so that a code that's still on a wall somewhere is known to be over.
  async end(k) { const i = this.list.findIndex(l => l.k === k), { name, at } = this.list[i]; await this.changed(this.list[i] = { k, name, at: Math.max(Date.now(), at + 1), gone: 1 }); }
  async changed(l) { this.tell([l]); await this.chat.save(); this.chat.onChange(); }

  // Our own other devices get each change, and everything once a week because relays drop messages after 30 days.
  tell(list) { for (let i = 0; i < list.length; i += 50) this.chat.post([this.chat.me.pub], { links: list.slice(i, i + 50).map(l => ({ ...l })) }); }
  check() { if (this.list.length && !(this.chat.linksAt > Date.now() - 7 * DAY)) { this.chat.linksAt = Date.now(); this.tell(this.list); this.chat.saveSoon(); } }
  async take(v) {
    if (!Array.isArray(v)) return;
    for (const l of v.slice(0, 1000).map(read).filter(Boolean)) {
      const i = this.list.findIndex(x => x.k === l.k), was = this.list[i];
      if (!was) this.list.push(l);
      else if (!was.gone) { const who = [...new Set([...(was.who || []), ...(l.who || [])])].slice(0, 5); if (l.gone || l.at > was.at) this.list[i] = l; if (this.list[i].one) this.list[i].who = who; }
      // Someone may have arrived before this device knew the link
      if (l.in && !l.gone) for (const [id, c] of Object.entries(this.chat.convs)) if (c.came === l.k && c.state === 'request' && this.arrive(id, l.k, c.cameAt) === 'in') await this.chat.update(id, { state: 'ok' });
    }
    await this.chat.save(); this.chat.onChange();
  }
}
