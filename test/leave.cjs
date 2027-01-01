// Leaving a group, or ending a room, reaches your other devices even if the app closes or loses its connection right after.
const assert = require('node:assert'), { lab, wait } = require('./bench.cjs'), step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true });
(async () => {
  const L = await lab(Number(process.env.PORT) || 5420, { relays: 3 });
  try {
    const [a, b] = await Promise.all([L.guest(), L.guest()]); await Promise.all([L.boot(a), L.boot(b)]); await L.pair(a, b);
    const make = (p, name, others, end) => p.evaluate(([n, o, e]) => __sb.chat.addGroup(n, o, e), [name, others, end]), row = (p, t) => p.locator('.conv', { hasText: t }), has = (p, id) => p.waitForFunction(i => __sb.chat.convs[i]?.state === 'ok', id);
    // Only the first message gets out, and then the app is gone for good.
    const cut = p => p.evaluate(() => { const pool = __sb.chat.pool, real = pool.publish.bind(pool); let n = 0; globalThis.__sent = 0; pool.publish = async (...x) => { if (n++) return new Promise(() => {}); await real(...x); globalThis.__sent = 1; }; });
    const twin = async p => { const n = await L.page(); await btn(n, 'I already have a wallet').click(); await n.getByLabel('Recovery phrase').fill(p.words); await btn(n, 'Log in').click(); await L.boot(n); return n; };
    const g = await make(a, 'Book club', [b.pub]), r = await make(b, 'Short room', [a.pub], Date.now() + 864e5); await Promise.all([has(b, g), has(a, r)]); await a.evaluate(i => __sb.chat.send(i, 'Welcome'), g); await wait(800);
    await b.evaluate(() => document.querySelector('[aria-label=Back]')?.click()); await btn(b, 'Settings').click(); await btn(b, 'Sign-in and 12 words').click(); await btn(b, 'Show my 12 words').click(); await b.locator('.sheet .phrase li').nth(11).waitFor(); b.words = (await b.locator('.sheet .phrase li').allTextContents()).join(' '); await btn(b, 'Close').click(); await btn(b, 'Chats').click();
    const b1 = await twin(b); await row(b1, 'Book club').waitFor(); await row(b1, 'Short room').waitFor(); step('a second device shows the group and the room');
    await cut(b); await b.evaluate(i => { __sb.chat.leaveGroup(i); }, g); await b.waitForFunction(() => globalThis.__sent); await row(b1, 'Book club').waitFor({ state: 'detached', timeout: 8000 }); const b2 = await twin(b); await row(b2, 'Short room').waitFor(); await wait(1200); assert.equal(await row(b2, 'Book club').count(), 0); step('leaving reaches devices already signed in, and new ones, at once');
    await b.reload(); await L.boot(b); await a.waitForFunction(i => __sb.chat.convs[i].members.length === 1, g); await wait(800); for (const p of [b, b1, b2]) assert.equal(await row(p, 'Book club').count(), 0); step('the others hear about it when the app opens again, and it stays gone');
    await cut(b); await b.evaluate(i => { __sb.chat.endRoom(i); }, r); await b.waitForFunction(() => globalThis.__sent); await row(b1, 'Short room').waitFor({ state: 'detached', timeout: 8000 }); step('so does ending a room');
    // The admin takes us off their list while our own chat is still being cleared
    const g2 = await make(a, 'Chess', [b1.pub = b.pub]); await has(b1, g2); await b1.evaluate(async i => { const c = __sb.chat, del = c.db.del.bind(c.db); await c.send(i, 'One'); c.db.del = async k => { await new Promise(r => setTimeout(r, 1500)); return del(k); }; c.leaveGroup(i); }, g2); await a.waitForFunction(i => __sb.chat.convs[i].members.length === 1, g2); await wait(4000); assert.equal(await row(b1, 'Chess').count(), 0); step('a reply from the admin doesn’t bring it back');
    assert.deepEqual(L.errors, []); console.log('LEAVE PASSED');
  } catch (e) { console.log('LEAVE FAILED', e.stack.slice(0, 700), L.errors); process.exitCode = 1; } finally { await L.b.close(); process.exit(); }
})();
