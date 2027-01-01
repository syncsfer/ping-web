// Relays that keep quiet about someone's quantum-safe key, so that messages to them get only the older lock. The real Chat.
import assert from 'node:assert';
Object.assign(globalThis, { window: globalThis, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, localStorage: { wakeOthers: 'off' }, document: { hidden: false, createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 1 }) }) }) }, location: { hash: '', pathname: '/app/', origin: 'http://localhost', protocol: 'http:', hostname: 'localhost' }, matchMedia: () => ({ matches: false }) });
globalThis.__RELAYS__ = ['ws://127.0.0.1:1']; globalThis.__SITE__ = 'http://localhost';
const C = await import('../src/app/crypto.js'), { Chat } = await import('../src/app/chat.js'), step = s => console.log('ok ', s);
const net = []; let searches = 0;
const mk = cards => {
  const c = new Chat(C.newPhrase(), () => {}), m = new Map();
  c.db = { put: async (k, v) => { m.set(k, structuredClone(v)); }, del: async k => { m.delete(k); }, all: async () => m }; c.saveSoon = () => {}; c.save = async () => {};
  c.pool = { up: 1, warm() {}, resubscribe() {}, publish: async ev => { net.push(ev); }, find: async (f, check) => { searches++; for (const ev of cards) try { return await check(ev); } catch {} return null; } }; c.mem = m; return c;
};
const arrive = async to => { const evs = net.splice(0); for (const ev of evs) await to.receive(ev).catch(() => {}); return evs.map(C.isHybrid); };
const pair = async (a, b) => { for (const [x, y] of [[a, b], [b, a]]) await x.addContact(y.me.pub, ''); }, say = (x, y, t = 'hi') => x.send(y.me.pub, t), got = (x, y) => (x.msgs[y.me.pub] || []).filter(m => m.from === y.me.pub).map(m => m.text);

{ const a = mk([]), b = mk([]); await pair(a, b); // neither can find the other's key
  await say(a, b, '1'); assert((await arrive(b)).includes(false));
  await say(b, a, '2'); await arrive(a); await say(a, b, '3'); const third = await arrive(b); await say(b, a, '4'); const fourth = await arrive(a);
  assert.deepEqual([got(b, a), got(a, b)], [['1', '3'], ['2', '4']]); assert(third.every(Boolean), 'still on the older lock after an answer'); assert(fourth.every(Boolean));
  assert.deepEqual(a.kems[b.me.pub], b.me.kem.publicKey); assert(a.mem.has('kem:' + b.me.pub)); step('hiding the key cards works only until the first answer'); }
{ const a = mk([]), b = mk([]), x = C.identity(C.newPhrase()); await pair(a, b); // what can't be a key, and a key that's already known
  const give = body => C.seal(b.me, a.me.pub, 'ab'.repeat(32), { id: C.newId(), ts: Date.now(), body }, a.me.kem.publicKey).then(ev => a.receive(ev));
  for (const kem of ['x', 5, {}, C.b64(new Uint8Array(1184).fill(255)), C.b64(x.kem.publicKey) + 'AAAA']) await give({ text: 't', kem }); assert.equal(a.kems[b.me.pub], undefined);
  await give({ text: 't', kem: C.b64(b.me.kem.publicKey) }); await give({ text: 't', kem: C.b64(x.kem.publicKey) }); assert.deepEqual(a.kems[b.me.pub], b.me.kem.publicKey);
  await C.seal(x, a.me.pub, 'ab'.repeat(32), { id: C.newId(), ts: Date.now(), body: { text: 't', kem: C.b64(x.kem.publicKey) } }, a.me.kem.publicKey).then(ev => a.receive(ev)); assert.equal(a.kems[x.pub], undefined); step('a bad key is ignored, a known one never changes, and strangers can’t leave one'); }
{ const cards = [], a = mk(cards), b = mk([]); await pair(a, b); b.kems[a.me.pub] = a.me.kem.publicKey; await say(a, b); assert((await arrive(b)).includes(false)); // their card came a moment later
  cards.push(await C.sealCard(b.me)); a.kemAsked[b.me.pub].at -= 30; await say(b, a); await arrive(a); await say(a, b); assert((await arrive(b)).every(Boolean)); step('hearing from someone with a current version makes us look for their key again'); }
{ const a = mk([]), b = mk([]); await pair(a, b); b.kems[a.me.pub] = a.me.kem.publicKey; a.kems[b.me.pub] = b.me.kem.publicKey; await say(a, b); await arrive(b); await say(b, a); const [ev] = net; assert.equal(C.unb64(ev.content).length, 1 + 1088 + 12 + 2048 + 16); assert(!(await C.open(a.me, ev)).body.kem); step('nothing is added once both have the keys'); }
console.log('DOWNGRADE PASSED'); process.exit(0);
