// Secret chats. An ordinary message can be opened with the 12 words for as long as a relay keeps it. A secret chat can't:
// two devices agree on keys that are made fresh, never come from the words and never leave the device. Every message has
// its own key, which is deleted once used, so nothing kept anywhere can open an earlier one.
//
// ask   a new secp256k1 key and a new ML-KEM-768 key
// yes   the other side's new secp256k1 key and a secret locked to that ML-KEM key. Only one device answers.
// go    tells the devices that answered which of them it is
// msg   number and content, locked with the key for that number. It travels inside an ordinary signed, encrypted message.
// no, end, taken   declined, closed, or answered on another of our own devices
import { secp256k1 } from '@noble/curves/secp256k1';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import * as C from './crypto.js';
import { readFile, wire } from './files.js';

const ASK = 33 + 1184, YES = 33 + 1088, PART = 1300, MAX_SKIP = 2000, KEEP = 33 * 86400000, MAX_TEXT = 8000;
export const TIMERS = [[0, 'Off'], [3600, '1 hour'], [86400, '1 day'], [604800, '1 week']];
const derive = (key, info, n = 32, salt) => hkdf(sha256, key, salt, 'sendbloc/secret/v1/' + info, n);
const isId = id => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id);

export function makeAsk() {
  const dh = secp256k1.utils.randomPrivateKey(), kem = C.callOffer(), pay = concatBytes(secp256k1.getPublicKey(dh, true), kem.publicKey);
  return { keep: { dh: bytesToHex(dh), kem: C.b64(kem.secretKey), ask: C.b64(pay) }, pay: C.b64(pay) };
}
// Both sides mix the two shared secrets with everything that was said, so a changed setup gives keys that don't match.
function session(dh, shared, { id, asker, answerer, ask, yes }, first) {
  const root = derive(concatBytes(dh, shared), 'root', 32, sha256(concatBytes(hexToBytes(id + asker + answerer), ask, yes)));
  const a = { k: C.b64(derive(root, 'from-asker')), n: 0 }, b = { k: C.b64(derive(root, 'from-answerer')), n: 0 };
  return { out: first ? a : b, into: first ? b : a, skipped: {}, code: C.digits(derive(root, 'code', 64)), tag: tagOf(yes) };
}
const tagOf = yes => bytesToHex(sha256(yes)).slice(0, 16);
export function answerAsk(who, ask) {
  ask = C.unb64(ask); if (ask.length !== ASK) throw new Error('Bad setup');
  const theirs = bytesToHex(ask.slice(0, 33)); if (!C.isPub(theirs)) throw new Error('Bad setup');
  const dh = secp256k1.utils.randomPrivateKey(), { cipherText, sharedSecret } = C.callAnswer(ask.slice(33));
  const yes = concatBytes(secp256k1.getPublicKey(dh, true), cipherText);
  return { pay: C.b64(yes), keys: session(secp256k1.getSharedSecret(dh, theirs).slice(1), sharedSecret, { ...who, ask, yes }, false) };
}
export function finishAsk(who, keep, yes) {
  yes = C.unb64(yes); if (yes.length !== YES) throw new Error('Bad setup');
  const theirs = bytesToHex(yes.slice(0, 33)); if (!C.isPub(theirs)) throw new Error('Bad setup');
  return session(secp256k1.getSharedSecret(keep.dh, theirs).slice(1), C.callOpen(yes.slice(33), { secretKey: C.unb64(keep.kem) }), { ...who, ask: C.unb64(keep.ask), yes }, true);
}
// One step: a key for this message, and a chain key that can't be turned back into the one before.
const step = chain => { const k = C.unb64(chain.k); return { key: derive(k, 'message'), next: { k: C.b64(derive(k, 'next')), n: chain.n + 1 } }; };
const label = (id, n) => utf8ToBytes(id + '/' + n);
const room = b => { const out = new Uint8Array(Math.ceil((b.length + 4) / 128) * 128); new DataView(out.buffer).setUint32(0, b.length); out.set(b, 4); return out; }; // hides the exact length
export async function lock(keys, id, body) {
  const n = keys.out.n, { key, next } = step(keys.out);
  keys.out = next; // moved on before anything is sent, so a key is never used twice
  return { n, c: C.b64(await C.encrypt(key, room(utf8ToBytes(JSON.stringify(body))), label(id, n))) };
}
// Messages can arrive in any order. Keys for ones still on their way are kept until they come, for up to 33 days.
export async function unlock(keys, id, { n, c }) {
  if (!Number.isSafeInteger(n) || n < 0 || typeof c !== 'string' || c.length > 60000 || n > keys.into.n + MAX_SKIP) throw new Error('Bad message');
  let chain = keys.into, key; const passed = {};
  if (n < chain.n) { if (!keys.skipped[n]) throw new Error('Already read'); key = C.unb64(keys.skipped[n].k); }
  else for (;;) { const s = step(chain), at = chain.n; chain = s.next; if (at === n) { key = s.key; break; } passed[at] = { k: C.b64(s.key), at: Date.now() }; }
  const b = await C.decrypt(key, C.unb64(c), label(id, n)); // nothing changes if this fails
  delete keys.skipped[n]; keys.into = chain; Object.assign(keys.skipped, passed);
  const old = Object.keys(keys.skipped); for (const x of old) if (keys.skipped[x].at < Date.now() - KEEP) delete keys.skipped[x];
  if (old.length > MAX_SKIP) for (const x of old.slice(0, old.length - MAX_SKIP)) delete keys.skipped[x];
  return JSON.parse(new TextDecoder().decode(b.slice(4, 4 + new DataView(b.buffer, b.byteOffset).getUint32(0))));
}

export const isSecret = conv => conv.startsWith('s:');
export class Secrets {
  constructor(chat) { this.chat = chat; this.all = {}; this.saving = Promise.resolve(); }
  load(id, v) { if (this.chat.convs['s:' + id]) this.all[id] = v; }
  save(id) { return this.saving = this.saving.catch(() => {}).then(() => this.all[id] ? this.chat.db.put('sec:' + id, this.all[id]) : this.chat.db.del('sec:' + id)); }
  tell(to, id, k, more) { return this.chat.post([to], { sec: { id, k, ...more } }); }
  tellParts(to, id, k, d, t) { const of = Math.ceil(d.length / PART); for (let i = 0; i < of; i++) this.tell(to, id, k, { i, of, d: d.slice(i * PART, (i + 1) * PART), ...(t && { t }) }); }
  with(peer) { return Object.entries(this.chat.convs).filter(([id, c]) => isSecret(id) && c.peer === peer); }
  who(id) { const c = this.chat.convs['s:' + id], me = this.chat.me.pub; return { id, asker: c.mine ? me : c.peer, answerer: c.mine ? c.peer : me }; }

  async start(peer) {
    const chat = this.chat, id = C.newId(), conv = 's:' + id, { keep, pay } = makeAsk();
    if (chat.convs[peer]?.state !== 'ok') throw new Error('Add them as a contact first.');
    chat.convs[conv] = { name: '', peer, mine: 1, unread: 0, state: 'asking', at: Date.now() };
    this.all[id] = { ...keep, early: [] };
    await this.save(id); this.tellParts(peer, id, 'ask', pay); chat.wakeUp([peer]); await chat.save(); // the chat and the request are stored together
    chat.onChange(); return conv;
  }
  async accept(conv) {
    const id = conv.slice(2), c = this.chat.convs[conv], s = this.all[id];
    if (c?.state !== 'request' || !s?.ask) return;
    let answer; try { answer = answerAsk(this.who(id), s.ask); } catch { await this.drop(conv); throw new Error('That request was damaged, so it’s gone. Ask them to start again.'); }
    const { pay, keys } = answer;
    this.all[id] = keys; c.state = 'ok'; c.unread = 0; await this.save(id);
    this.tellParts(c.peer, id, 'yes', pay, keys.tag); this.tell(this.chat.me.pub, id, 'taken', { t: keys.tag }); await this.chat.save();
    this.chat.onChange();
  }
  // Removes the chat, its keys and its messages here, and tells the other side.
  async remove(conv) {
    const id = conv.slice(2), c = this.chat.convs[conv]; if (!c) return;
    if (c.state !== 'ended') this.tell(c.peer, id, c.state === 'request' ? 'no' : 'end');
    if (c.state === 'request') this.tell(this.chat.me.pub, id, 'taken');
    await this.drop(conv);
  }
  async drop(conv) {
    const id = conv.slice(2), chat = this.chat;
    chat.wiped['sec' + id] = Math.floor(Date.now() / 1000); // the request may still arrive again
    await chat.clear(conv); delete chat.convs[conv]; delete this.all[id]; delete chat.reads[conv]; delete chat.told[conv];
    if (chat.active === conv) chat.active = null;
    await this.save(id); await chat.save(); chat.onChange();
  }
  async close(conv, why) { const id = conv.slice(2), c = this.chat.convs[conv]; c.state = 'ended'; c.why = why; delete this.all[id]; await this.save(id); await this.chat.save(); this.chat.onChange(); }

  async box(m) {
    if (m.box) return m.box; // trying again sends the same thing
    const id = m.conv.slice(2), keys = this.all[id]; if (!keys?.out) throw new Error('This secret chat has ended.');
    m.box = await lock(keys, id, { text: m.text, ...(m.x && { x: m.x }), ...(m.file && { file: wire(m.file) }), ...(m.re && { re: m.re }) });
    await this.save(id); return m.box;
  }
  // Reactions and edits, locked like any other secret message.
  async change(conv, body) { const id = conv.slice(2), keys = this.all[id]; if (!keys?.out) return; const box = await lock(keys, id, body); await this.save(id); await this.tell(this.chat.convs[conv].peer, id, 'msg', box); }
  join(s, k, { i, of, d }) {
    if (!(Number.isInteger(i) && Number.isInteger(of) && i >= 0 && i < of && of <= 3) || typeof d !== 'string' || d.length > PART) return null;
    const p = (s.parts ||= {})[k] ||= {}; p[i] = d;
    return Object.keys(p).length === of ? Array.from({ length: of }, (_, n) => p[n]).join('') : null;
  }
  async take(m, mine) {
    const chat = this.chat, b = m.body.sec, { id, k } = b, conv = 's:' + id;
    if (!isId(id)) return;
    if (mine) {
      if (k !== 'taken') return;
      if (!chat.convs[conv]) chat.wiped['sec' + id] = Math.floor(Date.now() / 1000);
      else if (chat.convs[conv].state === 'request') await this.drop(conv);
      return;
    }
    if (chat.convs[m.from]?.state !== 'ok') return; // only people we've accepted
    let c = chat.convs[conv], s = this.all[id];
    if (k === 'ask') {
      if (chat.wiped['sec' + id] || (c && !(c.state === 'opening' && c.peer === m.from))) return;
      if (!c) {
        if (this.with(m.from).filter(([, x]) => ['request', 'opening'].includes(x.state)).length >= 5) return;
        c = chat.convs[conv] = { name: '', peer: m.from, unread: 0, state: 'opening', at: Math.min(m.ts, Date.now()) }; s = this.all[id] = {};
      }
      const ask = this.join(s, 'ask', b);
      if (ask) { this.all[id] = { ask }; c.state = 'request'; if (chat.active !== conv) { c.unread = 1; if (m.ts > chat.opened - 300000) chat.onNew?.(conv); } }
      await this.save(id); return chat.onChange();
    }
    if (!c && k === 'end') chat.wiped['sec' + id] = Math.floor(Date.now() / 1000); // cancelled before we saw the request
    if (!c || c.peer !== m.from) return;
    if (k === 'yes' && c.state === 'asking' && s) {
      // Two of their devices can answer at once. The first complete answer counts.
      if (typeof b.t !== 'string' || b.t.length !== 16 || Object.keys(s.parts || {}).length > 10) return;
      const yes = this.join(s, 'yes' + b.t, b);
      if (!yes) return this.save(id);
      let keys; try { keys = finishAsk(this.who(id), s, yes); } catch { delete s.parts; return this.save(id); }
      const early = s.early || []; this.all[id] = keys; c.state = 'ok';
      this.tell(c.peer, id, 'go', { t: keys.tag });
      await this.save(id); await chat.save(); chat.onChange();
      for (const e of early) await this.read(conv, e).catch(() => {});
    } else if (k === 'go' && !c.mine && s?.tag && b.t !== s.tag) await this.close(conv, 'device');
    else if (k === 'no' && c.state === 'asking') await this.close(conv, 'no');
    else if (k === 'end') { if (['request', 'opening'].includes(c.state)) await this.drop(conv); else if (c.state !== 'ended') await this.close(conv, 'them'); }
    else if (k === 'msg') {
      const e = { id: m.id, from: m.from, ts: m.ts, n: b.n, c: b.c };
      if (c.state === 'asking' && s) { if ((s.early ||= []).length < 200 && String(b.c).length < 30000) s.early.push(e); return this.save(id); } // it overtook their answer
      if (c.state === 'ok') await this.read(conv, e);
    }
  }
  async read(conv, e) {
    const chat = this.chat, id = conv.slice(2), keys = this.all[id];
    if (!keys?.into || chat.seen.has(e.from + e.id)) return;
    const b = await unlock(keys, id, e);
    if (b.react || b.edit) await chat.takeChange(e.from, e.ts, b, conv);
    else if (typeof b.text === 'string' && b.text.length <= MAX_TEXT && !chat.wiped[e.from + e.id]) {
      const msg = { id: e.id, conv, from: e.from, text: b.text, ts: Math.min(e.ts, Date.now()), status: 'sent' };
      const file = readFile(b.file); if (file) msg.file = file;
      const re = chat.readReply(b.re); if (re) msg.re = re;
      if (e.ts > msg.ts) msg.at = e.ts;
      if (TIMERS.some(t => t[0] && t[0] === b.x)) msg.x = b.x;
      if (!(msg.x && msg.ts + msg.x * 1000 < Date.now())) await chat.keep(msg, e.ts);
    }
    await this.save(id); // the used key goes only once the message is stored
  }
  // Disappearing messages: removed on both devices, counted from when they were sent.
  async expire() {
    for (const [conv, list] of Object.entries(this.chat.msgs)) if (isSecret(conv)) for (const m of [...list]) if (m.x && m.ts + m.x * 1000 < Date.now()) { this.chat.eraseFile(m); await this.chat.wipe(m.from, m.id, false); }
  }
}
