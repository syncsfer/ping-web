// Drop: a file for anyone who has the link. The file is locked and stored in pieces like any other (files.js). Its key, name
// and rules are in a card on the relays, locked with a secret that is only in the link, and with a password if one was set.
// The secret comes after the # sign, so it never reaches our website.
// The end is kept in three ways: relays are told when to delete, our app asks them to delete, and every SendBloc app refuses
// a drop that is over. A relay that ignores all that still holds something nobody can open without the link.
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, concatBytes, hexToBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils';
import * as C from './crypto.js';
import * as F from './files.js';
import { erasedAt, everywhere, where } from './relays.js';
const DAY = 86400000, MARK = 12, CHECK = 5 * 60000;
export const DROP_ENDS = [['1 hour', DAY / 24], ['1 day', DAY], ['1 week', 7 * DAY], ['1 month', 30 * DAY]], MOST_DROPS = 20, MAX_NOTE = 500;
const derive = (s, info) => hkdf(sha256, s, undefined, 'sendbloc/drop/v1/' + info, 32), boxOf = (s, name) => bytesToHex(derive(s, name));
const url64 = b => C.b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), from64 = t => C.unb64(t.replace(/-/g, '+').replace(/_/g, '/'));
// A short fingerprint of the key that signs the card is in the link too, so that someone who has the link can't swap the file.
const markOf = pub => sha256(hexToBytes(pub)).slice(0, MARK);
const lockOf = async (s, password) => password ? derive(concatBytes(s, await C.passwordKey(password, s)), 'card/password') : derive(s, 'card');
const text = v => utf8ToBytes(JSON.stringify(v)), parse = b => JSON.parse(new TextDecoder().decode(b));

export const linkOf = d => `#drop=${d.s}${d.p ? '&p' : ''}`;
export function parseDrop(t) {
  const m = String(t).match(/#drop=([A-Za-z0-9_-]{59})(&p)?$/); if (!m) return null;
  let b; try { b = from64(m[1]); } catch { return null; }
  return b.length === 32 + MARK ? { s: b.slice(0, 32), mark: b.slice(32), p: !!m[2] } : null;
}
export async function sealCard(s, k, card, password) { return C.wrapDrop(k, boxOf(s, 'card'), await lockOf(s, password), text(card), card.x); }
export function readCard(v) {
  const f = F.readFile(v?.f); if (!f || !Number.isSafeInteger(v.x) || typeof v.w !== 'string' || v.w.length > MAX_NOTE) return null;
  return { f, x: v.x, w: v.w, one: v.one && /^[0-9a-f]{64}$/.test(v.one) ? v.one : '' };
}
// Notes about a drop: "got" from someone who downloaded it, "over" from the person who made it.
export const sealNote = async (s, k, kind, x) => C.wrapDrop(k, boxOf(s, 'notes'), derive(s, 'note'), text({ kind, t: Date.now(), id: C.newId() }), x);
// The card and the notes are at the same relays.
const homeOf = s => boxOf(s, 'card');
async function notes(pool, s, by) {
  const all = await pool.gather({ kinds: [1059], '#p': [boxOf(s, 'notes')], ...(by && { authors: [by] }) }, everywhere(homeOf(s))), out = []; out.many = all.length >= 50;
  for (const ev of all) try { const v = parse(await C.unwrapDrop(derive(s, 'note'), ev)); if (['got', 'over'].includes(v.kind) && Number.isSafeInteger(v.t)) out.push({ ...v, id: ev.id, by: ev.pubkey }); } catch {}
  return out;
}

// The other side: opens a link. No account is needed.
export class Opening {
  constructor(pool, link) { this.pool = pool; this.link = link; }
  // Resolves with what's inside, or null if the password is missing or wrong.
  async look(password = '') {
    const { s, mark, p } = this.link, theirs = ev => { try { return bytesToHex(markOf(ev.pubkey)) === bytesToHex(mark); } catch { return false; } };
    if (!this.ev) {
      await this.pool.ready(everywhere(homeOf(s)));
      const find = () => this.pool.collect({ kinds: [1059], '#p': [boxOf(s, 'card')] }, everywhere(homeOf(s)), async ev => { if (!theirs(ev)) throw new Error('Not theirs'); return ev; }, theirs);
      const [ev, said] = await Promise.all([find(), notes(this.pool, s)]); this.ev = ev || await find();
      if (this.ev && said.many) said.push(...await notes(this.pool, s, this.ev.pubkey)); // anyone with the link can leave notes, so theirs could be buried
      if (!this.pool.up) { this.ev = null; throw new Error('No connection. Check your internet and try again.'); }
      if (!this.ev) throw new Error('This file is no longer available. The link may have ended, or the sender may have deleted the file.');
      if (said.some(n => n.kind === 'over' && n.by === this.ev.pubkey)) { this.dead = 'The sender has turned off this link.'; } this.got = said.some(n => n.kind === 'got');
    }
    if (this.dead) throw new Error(this.dead);
    if (p && !password) return null;
    let card; try { card = readCard(parse(await C.unwrapDrop(await lockOf(s, password), this.ev))); } catch { if (p) return null; }
    if (!card) throw new Error('This link is damaged. Ask the sender for a new one.');
    if (card.x <= Date.now()) throw new Error('This link has ended.');
    if (card.one && this.got) throw new Error('This link was for one download, and the file has already been downloaded.');
    return this.card = card;
  }
  async download(moved) {
    const { f, x, one } = this.card; if (x <= Date.now()) throw new Error('This link has ended.');
    if (one && (await notes(this.pool, this.link.s)).some(n => n.kind === 'got')) throw new Error('This link was for one download, and the file has already been downloaded.');
    const ids = one && C.signerPub(one) === this.ev.pubkey ? [this.ev.id] : [], bytes = await F.download(this.pool, f, moved, ids);
    await this.pool.publish(await sealNote(this.link.s, C.newSigner(), 'got', x), homeOf(this.link.s)).catch(() => {});
    if (one) for (let i = 0; i < ids.length; i += 100) await this.pool.publish(C.eraseEvent(one, ids.slice(i, i + 100)), [...new Set([...where(homeOf(this.link.s)), ...F.pieceRelays(f)])]).catch(() => {});
    return bytes;
  }
}

// The sender's side. Kept only on the device that made them.
// s: what's in the link, n and size: the file, x: when it ends, one: for one download, p: has a password, k: signs its events,
// kp: signs the pieces of one for a single download. It's in the card, so that whoever downloads it can have them deleted, and
// k isn't, or they could put another file in its place. ids: those events, card: the card's, on: the relays that hold the pieces, state: sending, ready, failed or over, why: what ended it, got: when it was downloaded.
export class Drops {
  constructor(chat) { this.chat = chat; this.list = []; this.waiting = {}; this.moving = {}; }
  load(v) { if (v.state === 'sending') { v.state = 'failed'; v.error = 'SendBloc was closed before it was ready.'; v.erase = 1; } this.list.push(v); }
  get live() { return [...this.list].sort((a, b) => b.at - a.at); }
  find(id) { return this.list.find(d => d.id === id); }
  keep(d) { return this.list.includes(d) ? this.chat.db.put('drop:' + d.id, d) : null; }
  changed(d) { this.onChange?.(d); return this.keep(d); }
  async add({ bytes, name, note = '', x, one, password }) {
    if (!bytes.length) throw new Error('That file is empty.');
    if (bytes.length > F.MAX_FILE) throw new Error('Files can be up to 20 MB.');
    if (note.length > MAX_NOTE) throw new Error(`Messages can be up to ${MAX_NOTE} characters.`);
    if (this.list.filter(d => ['sending', 'ready'].includes(d.state)).length >= MOST_DROPS) throw new Error(`You can have up to ${MOST_DROPS} at a time. Delete one first.`);
    if (!(x > Date.now())) throw new Error('Choose when it ends.');
    const k = C.newSigner(), s = randomBytes(32), d = { id: C.newId(), s: url64(concatBytes(s, markOf(C.signerPub(k)))), n: F.fileName(name), size: bytes.length, at: Date.now(), x: Math.floor(x), one: one ? 1 : 0, p: password ? 1 : 0, k, ...(one && { kp: C.newSigner() }), ids: [], on: [], got: [], state: 'sending' };
    this.list.push(d); this.waiting[d.id] = { bytes, sent: { k: d.kp || k, ids: d.ids, at: d.on, until: d.x }, f: F.describe('file', bytes, { n: d.n }), note: note.trim(), password };
    await this.changed(d); this.send(d); return d;
  }
  async send(d) {
    const w = this.waiting[d.id]; if (!w) return;
    d.state = 'sending'; delete d.error; this.moving[d.id] = 0; this.changed(d); let kept = Date.now();
    try {
      await F.upload(this.chat.pool, w.f, w.bytes, w.sent, n => { this.moving[d.id] = n; this.onMoved?.(d, n); if (Date.now() - kept > 3000) { kept = Date.now(); this.keep(d); } }, () => d.state !== 'sending' || this.chat.stopped);
      if (this.chat.stopped) return;
      if (d.state !== 'sending') { await this.erase(d); return; } // cancelled while pieces were still going out
      const card = await sealCard(parseDrop(linkOf(d)).s, d.k, { f: F.wire(w.f), x: d.x, w: w.note, ...(d.one && { one: d.kp }) }, w.password);
      if (d.kp) d.card = card.id; else d.ids.push(card.id); await this.chat.pool.publish(card, homeOf(parseDrop(linkOf(d)).s));
      if (d.state !== 'sending') { await this.erase(d); return; } // deleted at the last moment
      d.state = 'ready'; delete this.waiting[d.id];
    } catch (e) { if (d.state === 'sending') { d.state = 'failed'; d.error = e.message; } }
    finally { delete this.moving[d.id]; if (!this.chat.stopped) await this.changed(d); }
  }
  // Turns the link off everywhere we can: tells apps that open it, and asks the relays to drop the pieces.
  async end(d, why) {
    const was = d.state; d.state = 'over'; d.why = why; d.erase = 1; delete this.waiting[d.id]; await this.changed(d);
    if (was !== 'failed' || d.ids.length) await this.erase(d);
  }
  async erase(d) {
    try {
      if (d.x > Date.now()) await this.chat.pool.publish(await sealNote(parseDrop(linkOf(d)).s, d.k, 'over', d.x), homeOf(parseDrop(linkOf(d)).s));
      const jobs = d.card ? [[d.k, [d.card]]] : []; for (let i = 0; i < d.ids.length; i += 100) jobs.push([d.kp || d.k, d.ids.slice(i, i + 100)]);
      for (const [k, ids] of jobs) { await this.chat.pool.publish(C.eraseEvent(k, ids), [...new Set([...where(homeOf(parseDrop(linkOf(d)).s)), ...erasedAt(d.on)])]); await new Promise(r => setTimeout(r, 200)); }
      delete d.erase; delete d.card; d.ids.length = 0; await this.keep(d);
    } catch {} // tried again later
  }
  async remove(d) { if (d.state === 'ready' || d.state === 'sending') return; if (d.erase || d.ids.length) await this.erase(d); if (d.ids.length && d.x > Date.now()) throw new Error('The relays haven’t been asked to delete it yet. Try again when you’re connected.'); this.list.splice(this.list.indexOf(d), 1); await this.chat.db.del('drop:' + d.id); this.onChange?.(d); }
  // Ends what's due, and asks now and then whether anything was downloaded.
  tick(now) { return this.busy ||= this.look(now).catch(() => {}).finally(() => { this.busy = null; }); }
  async look(now) {
    if (!this.list.length || !this.chat.pool?.up) return;
    for (const d of this.live) {
      if (d.x <= Date.now() && ['ready', 'sending', 'failed'].includes(d.state)) await this.end(d, 'time');
      else if (d.erase) await this.erase(d);
      if (d.state === 'over' && d.x < Date.now() - 7 * DAY) await this.remove(d);
    }
    if (!now && this.checked > Date.now() - CHECK) return; this.checked = Date.now();
    await Promise.all(this.live.filter(d => d.state === 'ready').map(async d => {
      const got = (await notes(this.chat.pool, parseDrop(linkOf(d)).s)).filter(n => n.kind === 'got').map(n => ({ id: n.id, t: n.t })), fresh = got.filter(n => !d.got.some(g => g.id === n.id));
      if (!fresh.length || d.state !== 'ready') return;
      d.got = [...d.got, ...fresh].sort((a, b) => a.t - b.t).slice(0, 1000); this.onGot?.(d);
      if (d.one) await this.end(d, 'got'); else await this.changed(d);
    }));
  }
  // The identity is leaving this device, so nobody could turn these off later.
  async endAll() { const live = this.list.filter(d => d.state !== 'over' || d.erase); if (live.length && this.chat.pool?.up) await Promise.race([Promise.all(live.map(d => this.end(d, 'gone'))), new Promise(r => setTimeout(r, 6000))]); }
}
