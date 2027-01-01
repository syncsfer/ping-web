// People and relays that misbehave. The real Chat, without a browser or a network.
import assert from 'node:assert';
Object.assign(globalThis, { window: globalThis, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, localStorage: { wakeOthers: 'off' }, document: { hidden: false, createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 1 }) }) }) }, location: { hash: '', pathname: '/app/', origin: 'http://localhost', protocol: 'http:', hostname: 'localhost' }, matchMedia: () => ({ matches: false }) });
globalThis.__RELAYS__ = ['ws://127.0.0.1:1']; globalThis.__SITE__ = 'http://localhost';
const load = n => import(`../src/app/${n}.js`), C = await load('crypto'), { Chat } = await load('chat'), B = await load('boards'), { findLinks } = await load('weblinks'), { Pool } = await load('relays');
const DAY = 86400000, step = s => console.log('ok ', s), hex = () => C.newId();
const mk = () => {
  const c = new Chat(C.newPhrase(), () => {}), m = new Map(), f = new Map(); c.out = [];
  c.db = { put: async (k, v) => { m.set(k, structuredClone(v)); }, del: async k => { m.delete(k); }, all: async () => m, putFile: async (k, v) => { f.set(k, v); }, getFile: async k => f.get(k) || null, delFile: async k => { f.delete(k); } };
  c.post = (to, body) => to.forEach(t => c.out.push({ to: t, body })); c.saveSoon = () => {}; return c;
};
const give = async (from, to, body, ts = Date.now()) => { await to.receive(await C.seal(from.me, to.me.pub, C.introBox(to.me.pub, C.weekOf(Date.now() / 1000)), { id: hex(), ts, body }, to.me.kem.publicKey)).catch(() => {}); await to.checking; };
const requests = c => Object.values(c.convs).filter(x => x.state === 'request').length, old = (a, b, id = hex()) => ({ text: 'x', g: { id, name: 'Loud', members: [a.me.pub, b.me.pub] } });

const v = mk(), x = mk(), real = mk();
await give(x, v, { text: 'hi' }); await v.block(x.me.pub); for (let i = 0; i < 5; i++) { await give(x, v, old(x, v)); await give(x, v, { text: 'x', g: C.packGroup(C.newGroup(x.me, 'Loud', [v.me.pub])) }); } assert.equal(requests(v), 0); step('someone who is blocked can’t start anything new');
const y = mk(); for (let i = 0; i < 12; i++) await give(y, v, { text: 'x', g: C.packGroup(C.newGroup(y.me, 'Loud' + i, [v.me.pub])) }); assert.equal(requests(v), 3); await give(real, v, { text: 'hello' }); assert.equal(v.convs[real.me.pub].state, 'request'); step('one stranger can leave three requests at most');
const full = mk(); for (let i = 0; i < 200; i++) { const p = C.identity(C.newPhrase()).pub; full.convs[p] = { name: '', unread: 1, state: 'request' }; full.msgs[p] = [{ id: 'a', conv: p, from: p, ts: Date.now() - (i === 7 ? 3 : 0) * DAY }]; } const aged = Object.keys(full.convs)[7];
await give(real, full, { text: 'hello' }); assert(full.convs[real.me.pub] && !full.convs[aged] && requests(full) === 200); await give(y, full, { text: 'hello' }); assert(!full.convs[y.me.pub]); step('a full list makes room for new people without dropping today’s');

const admin = mk(), g = C.newGroup(admin.me, 'Team', []), joiner = mk(); await joiner.addContact(x.me.pub, 'X'); await give(x, joiner, old(x, joiner, g.id)); assert(!joiner.convs['g:' + g.id]);
joiner.convs['g:' + g.id] = { name: 'Team', members: [x.me.pub, joiner.me.pub], unread: 0, state: 'request' }; await joiner.joinGroup({ admin: admin.me.pub, id: g.id, k: C.joinKey(admin.me, g), name: 'Team' }); assert(joiner.out.some(o => o.to === admin.me.pub && o.body.join) && !joiner.convs['g:' + g.id].members.includes(x.me.pub)); step('nobody can stand in for a group you have a link to');

const host = mk(), late = mk(), prompt = mk(); await host.links.add({ name: 'Party', in: 1, x: Date.now() + 60000 }); const [l] = host.linkList; await give(prompt, host, { text: 'hi', via: l.k }); assert.equal(host.convs[prompt.me.pub].state, 'ok');
l.x = Date.now() - 1000; await give(late, host, { text: 'hi', via: l.k }, Date.now() - 60000); assert.equal(host.convs[late.me.pub].state, 'request'); step('a link that has ended lets nobody straight in, whatever time they claim');

const a = mk(), b = mk(); await a.addContact(b.me.pub, 'B'); const chat = a.convs[b.me.pub]; let rang = 0; a.onNew = () => rang++; await give(b, a, { text: 'from next year' }, Date.now() + 365 * DAY); a.active = b.me.pub; chat.unread = 0; await a.markRead(b.me.pub); await a.markRead(b.me.pub); a.active = null; rang = 0;
for (let i = 0; i < 3; i++) await give(b, a, { text: 'later ' + i }); assert.equal(chat.unread, 3); assert.equal(rang, 3); assert.equal(a.out.filter(o => o.to === b.me.pub && o.body.read).length, 1); step('a wrong clock doesn’t silence someone');

for (let i = 0; i < 80; i++) { const s = mk(); for (let j = 0; j < 5; j++) await give(s, admin, { join: { id: j ? hex() : 'z'.repeat(9000), k: 'a' } }); } await give(joiner, admin, { join: { id: g.id, k: C.joinKey(admin.me, g), left: 0 } }); assert(admin.early.some(e => e.from === joiner.me.pub) && JSON.stringify(admin.early).length < 90000); step('a flood of joins can’t crowd out a real one');
const m = mk(), n = mk(), team = C.newGroup(real.me, 'T', [m.me.pub, n.me.pub]); await give(n, m, { board: { g: team.id, o: [[B.newKey(n.me.pub, 'l'), 't', 'Rude list', Date.now()]] } }); assert.equal(m.boards.late.length, 1); await m.addContact(n.me.pub, 'N'); await m.block(n.me.pub); await m.addContact(real.me.pub, 'R'); await give(real, m, { text: 'hi', g: C.packGroup(team) }); await m.boards.check(); assert.equal(m.boards.view('g:' + team.id).lists.length, 0); step('plans from someone who is blocked never appear');

const time = f => { const t = performance.now(); f(); return performance.now() - t; };
assert(time(() => { for (let i = 0; i < 15; i++) findLinks('https://a.co/' + ')'.repeat(7980 - i)); }) < 400); assert.equal(findLinks('(see https://a.co/x_(y)).')[1].text, 'https://a.co/x_(y)'); assert.equal(findLinks('[https://a.co/a]?!')[1].text, 'https://a.co/a'); step('a message full of brackets is read quickly');
const pubs = Array.from({ length: 4000 }, () => '02' + hex() + hex()), bills = Array.from({ length: 480 }, (_, i) => ({ a: 100003 + i, c: 'EUR', p: pubs[i * 7 % 4000], s: pubs.slice(i * 8, i * 8 + 20) })); let owed; assert(time(() => { owed = B.debts({ bills, pays: [] }); }) < 1500); const left = B.balances({ bills, pays: owed.map(o => ({ ...o })) }).EUR; assert(Object.values(left).every(z => !z)); step('thousands of debts are settled quickly, and add up');
assert.equal(C.cleanName('\u3164\u115f'), ''); assert.equal(C.cleanName('Zoe\u0301'), 'Zoe\u0301'); assert(C.cleanName('Z' + '\u0301'.repeat(50)).length < 6); step('names can’t be invisible or spill over');

// A relay that gives at most 60 at a time, with the real event buried under later junk
const junk = Array.from({ length: 200 }, (_, i) => ({ id: 'j' + i, pubkey: 'junk', created_at: 5000 - i })), good = await C.wrapDrop(C.newSigner(), hex() + hex(), new Uint8Array(32), new Uint8Array(4), Date.now() + DAY); let asked = 0;
const pool = new Pool({}); pool.relays = [{ up: true, url: 'x', ask: async (f, sink) => { asked++; [...junk, { ...good }].filter(e => e === junk[0] || (e.pubkey === 'junk' ? e.created_at : 10) <= (f.until || 1e12)).slice(0, 60).forEach(sink); } }]; const found = await pool.collect({}, ['x'], async e => e.id, e => e.pubkey === good.pubkey); assert.equal(found, good.id); assert(asked < 8); step('a file link still opens when others have flooded it');
// b has heard from a in a group or room, so b writes to the mailbox only the two of them know, also after it's over
for (const ends of [0, Date.now() + DAY]) {
  const a = mk(), b = mk(), g = C.newGroup(a.me, 'T', [b.me.pub], ends), id = 'g:' + g.id, looks = () => a.filters('x').flatMap(f => f['#p']).includes(b.boxFor(a.me.pub)); a.convs[id] = { name: 'T', members: g.members, g, gone: [], unread: 0, state: 'ok' }; a.watchPeople();
  await b.addContact(a.me.pub, 'A'); await give(a, b, { text: 'x', g: C.packGroup(g) }); assert(looks()); await (ends ? a.eraseRoom(id) : a.changeGroup(id, { members: [a.me.pub] })); assert(!a.people().includes(b.me.pub) && looks()); await a.addContact(b.me.pub, 'B'); await a.block(b.me.pub); assert(!looks());
} step('someone you no longer share a group with can still reach you');
const far = C.identity(C.newPhrase()).pub, near = C.identity(C.newPhrase()).pub, post = mk(), went = []; delete post.post; post.kemFor = async () => null; post.saveNow = async () => {}; let down = 1;
post.pool = { up: 1, publish: async (e, to) => { if (to === far && down) throw new Error('No connection.'); went.push(to); } }; post.post([far, near, far], { wake: {} }); await new Promise(r => setTimeout(r, 300)); assert.deepEqual(went, [near]); assert.equal(post.outbox.length, 2); down = 0; await post.flush(); assert.deepEqual(went, [near, far, far]); assert(!post.outbox.length); step('someone who can’t be reached doesn’t hold up everyone else');
{ const pile = [...Array.from({ length: 200 }, (_, i) => ({ id: 's' + i, pubkey: 'junk', created_at: 5000 })), { ...good, created_at: 4000 }], page = f => pile.filter(e => e.created_at <= (f.until ?? 1e12)).slice(0, 60), seen = new Set(), p = new Pool({ filters: () => [{}], onEvent: e => seen.add(e.id) }); let synced = 0; p.onSynced = () => synced++;
  const [r] = p.at(['ws://127.0.0.1:1']); r.up = true; r.tell = m => { if (m[0] === 'REQ') queueMicrotask(() => { page(m[2]).forEach(e => r.handle(['EVENT', m[1], e])); r.handle(['EOSE', m[1]]); }); }; r.subscribe(); await new Promise(r => setTimeout(r, 50)); assert(seen.has(good.id)); assert.equal(synced, 1); p.close();
  pile[200] = good; for (const e of pile) if (e !== good) e.created_at = good.created_at + 9; const q = new Pool({}); q.relays = [{ up: true, url: 'x', ask: async (f, sink) => page(f).forEach(sink) }]; assert.equal(await q.collect({}, ['x'], async e => e.id, e => e.pubkey === good.pubkey), good.id); step('messages behind a pile of junk from one second are found'); }
console.log('HOSTILE UNIT PASSED'); process.exit();
