// Replays the attacks found in the security review against the running app.
const { chromium } = require('playwright'); const { spawn } = require('node:child_process'); const assert = require('node:assert'); const { pathToFileURL } = require('node:url');
const PORT = 4260, SITE = 'http://localhost:' + PORT, step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true }), wait = ms => new Promise(r => setTimeout(r, ms));
const sees = (p, t) => p.locator('.msg p', { hasText: t }).waitFor(), say = async (p, t) => { await p.getByLabel('Message', { exact: true }).fill(t); await btn(p, 'Send').click(); await p.locator('.msg.mine', { hasText: t }).locator('.meta', { hasText: /Sent|Read/ }).waitFor(); };
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); const b = await chromium.launch(), errors = [];
  const C = await import(pathToFileURL(process.cwd() + '/src/app/crypto.js'));
  const page = async ctx => { const p = await (ctx || await b.newContext()).newPage(); p.setDefaultTimeout(12000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(SITE + '/app/'); return p; };
  const guest = async () => { const p = await page(); await btn(p, 'Try it as a guest').click(); await btn(p, 'Share my code').click(); p.code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close').click(); return p; };
  const add = async (p, code, n) => { await btn(p, 'New conversation').click(); await p.getByLabel('Contact code or invite link').fill(code); await p.getByLabel(/^Name/).first().fill(n); await btn(p, 'Start chat').click(); await p.getByLabel('Message', { exact: true }).waitFor(); };
  try {
    const [v, f] = await Promise.all([guest(), guest()]), V = C.fromCode(v.code), week = C.weekOf(Date.now() / 1000), x = C.identity(C.newPhrase()), box = C.introBox(V, week);
    const ws = await Promise.all([1, 2, 3].map(async n => { const w = new WebSocket(`ws://localhost:${PORT + n}`); await new Promise(r => { w.onopen = r; }); return w; }));
    const send = async (body, from = x) => { const e = await C.seal(from, V, box, { id: C.newId(), ts: Date.now(), body }); ws.forEach(w => w.send(JSON.stringify(['EVENT', e]))); await wait(500); return e; };
    await add(f, v.code, 'Vic'); await say(f, 'Hello Vic'); await v.locator('.conv', { hasText: 'Message request' }).click(); await btn(v, 'Accept').click(); await sees(v, 'Hello Vic');
    const log = async () => (await (await fetch(SITE + '/relay-log')).json()).filter(m => m[0] === 'EVENT').map(m => m[1]);
    assert((await log()).every(e => C.isHybrid(e) && e.content.length === 4220)); step('from the first message on, everything on the relays is quantum-safe and the same size');

    // A group with a key that isn't on the curve used to stop all delivery for good.
    const bad = '02' + '0'.repeat(63) + '5'; assert(!C.isPub(bad));
    await send({ g: { id: C.newId(), name: 'Bad', members: [x.pub, V, bad] }, text: 'hi' });
    // A link counter this high used to freeze the app.
    const g = C.packGroup(C.signGroup(x, { ...C.newGroup(x, 'Freeze', [V]), j: 900000 }));
    await send({ g, text: 'hi' }); await send({ join: { id: g.id, k: 'a'.repeat(16) } });
    await say(f, 'Still there?'); await sees(v, 'Still there?'); await v.reload(); await v.locator('.conv', { hasText: /0x/ }).first().click(); await say(f, 'After reload'); await sees(v, 'After reload'); step('malformed groups can’t stop or freeze the app');

    // One relay sends junk under the id of a message the others deliver.
    const late = await C.seal(x, V, box, { id: C.newId(), ts: Date.now(), body: { text: 'Real message', peer: V } });
    const v2ctx = await b.newContext(); await v2ctx.addInitScript(([port, ev]) => {
      const W = WebSocket; window.WebSocket = class extends W { constructor(u) { super(u); if (!String(u).includes(':' + port)) return; const send = this.send.bind(this); this.send = m => { const q = JSON.parse(m); if (q[0] === 'REQ') this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(['EVENT', q[1], { ...ev, content: 'AA==' }]) })); send(m); }; } };
    }, [PORT + 1, late]);
    await btn(v, 'Settings').click(); await btn(v, 'Sign-in and 12 words').click(); await btn(v, 'Show my 12 words').click(); await v.locator('.sheet .phrase li').nth(11).waitFor(); const words = (await v.locator('.sheet .phrase li').allTextContents()).join(' ');
    await btn(v, 'Close').click(); await v.locator('.phrase').waitFor({ state: 'detached', timeout: 2000 });
    const v2 = await page(v2ctx); await btn(v2, 'I already have a wallet').click(); await v2.getByLabel('Recovery phrase').fill(words); await btn(v2, 'Log in').click(); await v2.locator('.conv').first().waitFor(); await wait(500);
    ws.slice(1).forEach(w => w.send(JSON.stringify(['EVENT', late]))); await v2.locator('.conv', { hasText: C.address(x.pub).slice(0, 6) }).click(); await sees(v2, 'Real message'); step('one bad relay can’t suppress what the others deliver');
    await v2ctx.close();

    // Names and pictures
    await send({ text: 'Hi', peer: V, av: { t: Date.now(), d: '', u: 'sendbloc' } }); assert.equal(await v.getByText('@sendbloc').count(), 0);
    assert.equal(C.parseJoin(`#join=${C.toCode(x.pub)}.${'a'.repeat(32)}.${'a'.repeat(16)}&n=${encodeURIComponent('\u202Eabc\u200f')}`).name, 'abc'); step('nobody can pose as SendBloc or hide a name’s real order');

    // What is left on the device
    const names = await v.evaluate(async () => { const out = []; for (const d of await indexedDB.databases()) { const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); }); out.push(d.name); for (const s of db.objectStoreNames) out.push(...await new Promise(r => { const q = db.transaction(s).objectStore(s).getAllKeys(); q.onsuccess = () => r(q.result); })); db.close(); } return JSON.stringify([out, { ...sessionStorage }]); });
    for (const t of [V, C.fromCode(f.code), C.address(V), words.split(' ').slice(0, 3).join(' ')]) assert(!names.toLowerCase().includes(t.toLowerCase())); step('nothing on the device shows who you talk to');

    // Erasing while a second window is still open
    const other = await page(v.context()); await v.getByText('open in another window').waitFor(); await other.locator('.conv').first().waitFor(); await btn(other, 'Settings').click(); await btn(other, 'End guest session and erase chats').click(); await btn(other, 'Create a new wallet').waitFor();
    assert.equal(await other.evaluate(async () => localStorage.length + (await indexedDB.databases()).length), 0); step('erasing works while another window is open');

    // Every public page runs under a policy that refuses injected scripts
    const web = await (await b.newContext()).newPage(), outside = []; web.on('console', m => /Content Security|Refused/.test(m.text()) && errors.push(m.text())); web.on('pageerror', e => errors.push(e.message)); web.on('request', r => { if (!r.url().startsWith(SITE) && !r.url().startsWith('data:')) outside.push(r.url()); });
    for (const p of ['', 'blog.html', 'blog-decentralized-messaging.html', 'privacy.html', 'terms.html', 'protocol.html']) { const r = await web.goto(`${SITE}/${p || 'index.html'}`); assert(/script-src 'self';/.test(r.headers()['content-security-policy']), p); await wait(200); assert(await web.evaluate(async () => (await document.fonts.load('16px Outfit')).length > 0)); }
    await web.goto(SITE + '/index.html'); await web.locator('.card-tab', { hasText: 'Group' }).click(); await web.locator('.card-tab.active', { hasText: 'Group' }).waitFor(); await web.locator('.card-tab', { hasText: 'Send' }).click(); await web.locator('.trending-card').first().click(); await wait(200); assert(await web.locator('#toField').inputValue());
    assert.deepEqual(errors, []); await web.evaluate(() => { window.hacked = 0; document.body.insertAdjacentHTML('beforeend', '<img src=x onerror="window.hacked=1">'); }); await wait(300); assert.equal(await web.evaluate(() => window.hacked), 0); assert.deepEqual(outside, []); if (process.env.SHOTS) await web.screenshot({ path: process.env.SHOTS + '/home.png' }); step('public pages load nothing from other companies and refuse injected scripts');
    ws.forEach(w => w.close()); console.log('ATTACKS PASSED');
  } catch (e) { console.log('ATTACKS FAILED', e.stack.slice(0, 900), errors); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();
