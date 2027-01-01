// What happens to a payment when things go wrong at each step, with the real payment code against the stand-in network.
// Run one step alone with its number: node test/pay-trouble.mjs 3
import assert from 'node:assert'; import { createRequire } from 'node:module';
const PORT = +process.env.PORT || 5598, only = +process.argv[2] || 0;
Object.assign(globalThis, { window: globalThis, location: { protocol: 'https:', origin: 'https://www.sendbloc.com', search: '' }, matchMedia: () => ({ matches: false }), sessionStorage: { removeItem() {} }, localStorage: {}, document: {}, __REAL__: true, __ARC_REAL__: 'ws://localhost:' + PORT });
const net = await createRequire(import.meta.url)('./arc.cjs')(PORT, 5042), P = await import('../src/app/pay.js'), C = await import('../src/app/crypto.js'), B = await import('../src/app/boards.js'), { makePlans } = await import('../src/app/plans.js');
const E18 = 10n ** 18n, me = C.identity('test test test test test test test test test test test junk'), bob = C.identity('legal winner thank year wave sausage worth useful legal winner thank yellow'), shop = '0x' + '11'.repeat(20), copy = x => JSON.parse(JSON.stringify(x));
// A device: what it stored stays when the app is reopened with the same store
function device(who = me, store = new Map(), msgs = {}) {
  const chat = { me: who, store, msgs, convs: { [bob.pub]: { state: 'ok' }, [me.pub]: { state: 'ok' } }, said: [], onChange() {}, audience: c => [c], post: async () => {},
    db: { async get(k) { return store.has(k) ? copy(store.get(k)) : null; }, async put(k, v) { store.set(k, copy(v)); }, async del(k) { store.delete(k); } },
    async send(conv, text, more) { const m = { id: C.newId(), conv, from: who.pub, text, ts: Date.now(), status: 'sent', ...more }; chat.said.push(m); (chat.msgs[conv] ||= []).push(m); return m; } };
  chat.boards = new B.Boards(chat); return Object.assign(new P.Pay(chat, P.ARC), { chat });
}
const reset = () => { net.answer = null; net.mode = ''; net.hide = 0; net.money[me.pay.address] = 100n * E18; net.sent.length = 0; }, until = async f => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 30)); } throw new Error('It never happened'); };
const no = message => ({ error: { code: -32005, message } }), slot = d => d.chat.store.get('paying-real'), got = (pay, over) => ({ id: C.newId(), conv: me.pub, from: me.pub, ts: Date.now(), text: '', pay: { ...pay }, ...over });
const steps = {
  async 'a busy or broken network never turns a payment that was made into an error, or blocks the next one'() {
    for (const answer of [no('rate limit exceeded'), { result: {} }, { result: 'x' }]) {
      const d = device(), q = await d.quote(shop, 1e6); net.sent.length = 0; net.answer = m => net.sent.length && m === 'eth_getTransactionReceipt' ? answer : null;
      assert.equal(await d.pay(null, q), 'waiting'); clearTimeout(d.timer); assert.ok(slot(d)); assert.equal(net.sent.length, 1); net.answer = null; assert.equal(await d.finish(), 'paid'); assert.equal(net.sent.length, 1); assert.ok(!slot(d));
    }
  },
  async 'a payment the network keeps refusing for a reason we don’t know doesn’t block others for good'() {
    for (const why of ['not today', 'unknown error', 'nonce already used']) {
      const d = device(), q = await d.quote(shop, 1e6); let says = 'not today'; net.answer = m => m === 'eth_sendRawTransaction' ? no(says) : null; d.later = () => {};
      assert.equal(await d.pay(null, q), 'waiting'); assert.equal(await d.finish(), 'waiting'); d.chat.store.set('paying-real', { ...slot(d), at: Date.now() - 3600000 }); says = why;
      await assert.rejects(d.finish(), /Nothing was sent/); assert.ok(!slot(d)); net.answer = null; const q2 = await d.quote(shop, 1e6); assert.equal(q2.nonce, q.nonce);
    }
  },
  async 'a window that was closed by another one leaves the payment to that one'() {
    const d = device(), q = await d.quote(bob.pay.address, 1e6); net.answer = m => { if (m === 'eth_getTransactionReceipt' && net.sent.length) d.chat.stopped = true; };
    assert.equal(await d.pay(bob.pub, q), 'waiting'); assert.equal(d.chat.said.length, 0); assert.ok(slot(d)); net.answer = null;
    const e = device(me, d.chat.store); assert.equal(await e.finish(), 'paid'); assert.equal(e.chat.said.length, 1); assert.equal(net.sent.length, 1);
    const q2 = await e.quote(bob.pay.address, 1e6); e.chat.stopped = true; await assert.rejects(e.pay(bob.pub, q2)); assert.equal(net.sent.length, 1); assert.ok(!slot(e));
  },
  async 'one payment can’t be shown as received twice, even after the first message about it is removed'() {
    const d = device(); await d.pay(bob.pub, await d.quote(bob.pay.address, 1e6)); const pay = d.chat.said[0].pay, b = device(bob), first = got(pay), list = b.chat.msgs[me.pub] = [first];
    b.check(first); await until(() => first.pay.ok); assert.equal(first.pay.ok, 1); list.length = 0; const again = got({ ...pay, id: 'ab'.repeat(8) }); list.push(again); b.check(again); await until(() => again.pay.ok); assert.equal(again.pay.ok, -1);
    const c = device(bob, b.chat.store), third = got(pay, { id: first.id }); c.chat.msgs[me.pub] = [third]; c.check(third); await until(() => third.pay.ok); assert.equal(third.pay.ok, 1); // the same message is still fine
  },
  async 'a payment the network couldn’t find at first is looked up again'() {
    const d = device(); await d.pay(bob.pub, await d.quote(bob.pay.address, 1e6)); const b = device(bob), m = got(d.chat.said[0].pay, { ts: Date.now() - 3600000 }); b.chat.msgs[me.pub] = [m];
    net.hide = 1; b.check(m); await until(() => m.pay.ok); assert.notEqual(m.pay.ok, 1); await until(() => b.looked[m.from + m.id] !== 'now'); b.looked = {}; b.check(m); await until(() => m.pay.ok === 1);
  },
  async 'messages cleared while a payment is being checked don’t come back'() {
    const d = device(); await d.pay(bob.pub, await d.quote(bob.pay.address, 1e6)); const b = device(bob), m = got(d.chat.said[0].pay); b.chat.msgs[me.pub] = [m]; b.check(m); delete b.chat.msgs[me.pub]; await until(() => m.pay.ok); await new Promise(r => setTimeout(r, 50)); assert.ok(!b.chat.store.has('m:' + me.pub + m.id));
  },
  async 'a request is paid once: not again after our message about it is removed, or after another device of ours paid it'() {
    const d = device(), id = 'cd'.repeat(8), q = await d.quote(bob.pay.address, 1e6); await d.pay(bob.pub, q, { id }); d.chat.msgs = {}; const q2 = await d.quote(bob.pay.address, 1e6); await assert.rejects(d.pay(bob.pub, q2, { id }), /already paid/);
    const e = device(), q3 = await e.quote(bob.pay.address, 1e6); await e.chat.send(bob.pub, '', { pay: { k: 'sent', a: 1e6, tx: '0x' + 'ab'.repeat(32), sig: '', id, real: 1 } }); await assert.rejects(e.pay(bob.pub, q3, { id }), /already paid/); assert.equal(net.sent.length, 1); assert.ok(!slot(e));
  },
  async 'a payment to someone who was blocked or removed meanwhile is kept in the history, and they aren’t written to'() {
    for (const gone of [d => { d.chat.convs[bob.pub].state = 'blocked'; }, d => { delete d.chat.convs[bob.pub]; }]) { const d = device(), q = await d.quote(bob.pay.address, 1e6); gone(d); assert.equal(await d.pay(bob.pub, q), 'paid'); assert.equal(d.chat.said.length, 0); assert.equal(d.history().length, 1); assert.equal(d.history()[0].to, bob.pay.address); }
  },
  async 'a payment for an expense: trouble marking it isn’t reported as trouble paying, and closing the app midway can’t skip it'() {
    const d = device(); let held; d.onDebt = async () => { held = !!slot(d); throw new Error('You can’t change plans in this conversation.'); }; assert.equal(await d.pay(bob.pub, await d.quote(bob.pay.address, 1e6), { debt: { conv: bob.pub } }), 'paid'); assert.equal(held, true); assert.ok(!slot(d));
  },
  async 'an expense that was paid is marked once, also when it changed while the payment was on its way'() {
    const plans = makePlans({ ICONS: {}, h: () => ({}) }), d = device(), { boards } = d.chat, conv = bob.pub, bill = a => boards.set(conv, [[B.newKey(me.pub, 'b'), 'i', { t: 'x', a, c: 'USD', p: bob.pub, s: [me.pub] }]]), owed = () => B.debts(boards.view(conv))[0]?.a;
    await bill(400); const debt = plans.owed(d.chat, { conv, d: B.debts(boards.view(conv))[0] }), paid = n => plans.settled(d.chat, debt, { tx: '0x' + String(n).repeat(64), at: Date.now() }); assert.ok(debt);
    await bill(300); assert.equal(plans.owed(d.chat, debt), null); await paid(1); assert.equal(owed(), 300); await paid(1); assert.equal(owed(), 300); // closed midway and finished again
    await boards.merge(conv, bob.pub, [[B.newKey(bob.pub, 's'), 'i', { ...debt.d }, Date.now()]]); assert.equal(B.debts(boards.view(conv))[0].f, bob.pub);
    const f = device(); const k = B.newKey(me.pub, 'b'); await f.chat.boards.set(conv, [[k, 'i', { t: 'x', a: 400, c: 'USD', p: bob.pub, s: [me.pub] }]]); const owe = plans.owed(f.chat, { conv, d: B.debts(f.chat.boards.view(conv))[0] }); f.chat.boards.merge(conv, bob.pub, [[B.newKey(bob.pub, 's'), 'i', { ...owe.d }, Date.now()]]); await plans.settled(f.chat, owe, { tx: '0x' + '3'.repeat(64), at: Date.now() }); assert.deepEqual(B.debts(f.chat.boards.view(conv)), []); // they pressed “I got it” first
  },
};
let failed = 0, n = 0; for (const [name, run] of Object.entries(steps)) { if (++n !== only && only) continue; reset(); try { await run(); console.log('ok  ' + name); } catch (e) { failed++; console.log(`FAILED ${n} ${name}\n   `, e.stack.split('\n').slice(0, 4).join('\n    ')); } }
console.log(failed ? 'PAY TROUBLE FAILED' : 'PAY TROUBLE PASSED'); process.exit(failed ? 1 : 0);
