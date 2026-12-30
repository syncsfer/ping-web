// Voice calls between two browsers, with a simulated microphone that beeps.
const { chromium, devices } = require('playwright'); const { spawn } = require('node:child_process'); const assert = require('node:assert'); const { pathToFileURL } = require('node:url');
const PORT = 4240, SITE = 'http://localhost:' + PORT, step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true }), wait = ms => new Promise(r => setTimeout(r, ms));
const chat = (p, t) => p.locator('.conv', { hasText: t }).click(), shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errors = [];
  const watch = () => { window.pcs = []; const R = RTCPeerConnection; window.RTCPeerConnection = class extends R { constructor(o) { super(o); pcs.push(this); } }; };
  const page = async (o = {}) => { const p = await (await b.newContext(o)).newPage(); await p.addInitScript(watch); p.setDefaultTimeout(12000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(SITE + '/app/'); return p; };
  const guest = async o => { const p = await page(o); await btn(p, 'Try it as a guest').click(); await btn(p, 'Share my code').click(); p.code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close').click(); return p; };
  const pcs = p => p.evaluate(() => pcs.length), bar = (p, t) => p.locator('#call', { hasText: t }).waitFor(), quiet = p => p.locator('#call').waitFor({ state: 'hidden' }), log = (p, t, n = 1) => p.locator('.messages .notice', { hasText: t }).nth(n - 1).waitFor(), on = p => bar(p, /0:0[1-9]/);
  const heard = p => p.evaluate(async () => { let e = 0; (await pcs.at(-1).getStats()).forEach(s => { if (s.type === 'inbound-rtp') e = s.totalAudioEnergy; }); return e; });
  const hears = async p => { const a = await heard(p); await wait(1500); return await heard(p) - a > 1e-6; };
  const live = p => p.evaluate(() => pcs.at(-1).getSenders().some(s => s.track?.readyState === 'live'));
  try {
    const [a, c] = await Promise.all([guest(devices['iPhone 14']), guest()]);
    await btn(a, 'New conversation').click(); await a.getByLabel('Contact code or invite link').fill(c.code); await a.getByLabel(/^Name/).first().fill('Cat'); await btn(a, 'Start chat').click(); await a.getByLabel('Message', { exact: true }).fill('Hi'); await btn(a, 'Send').click();
    await chat(c, 'Guest'); await btn(a, 'Call').click(); await a.getByText('once they’ve replied').waitFor(); assert.equal(await btn(c, 'Call').count(), 0); step('you can’t call someone who hasn’t accepted your chat');
    await btn(c, 'Accept').click(); await c.getByLabel('Message', { exact: true }).fill('Hello'); await btn(c, 'Send').click(); await a.locator('.msg p', { hasText: 'Hello' }).waitFor();

    await btn(a, 'Call').click(); await a.getByText('Before your first call').waitFor(); await wait(300); await shot(a, 'c1'); await btn(a, 'Call Cat').click(); await bar(a, 'Calling…'); await bar(c, 'Incoming call'); await c.getByText('see each other’s IP address').waitFor(); await wait(1500); await shot(c, 'c2');
    assert.equal(await pcs(a) + await pcs(c), 0); step('it rings, and no connection is opened before answering');
    await btn(c, 'Answer').click(); await Promise.all([on(a), on(c)]); assert.deepEqual(await Promise.all([hears(a), hears(c)]), [true, true]); step('after answering, both people hear each other'); await shot(a, 'c3');
    await btn(a, 'Mute').click(); await btn(a, 'Unmute').waitFor(); await wait(800); assert.deepEqual(await Promise.all([hears(c), hears(a)]), [false, true]); await btn(a, 'Unmute').click(); await wait(500); assert(await hears(c)); step('mute silences only your own side');
    await c.getByLabel('Message', { exact: true }).fill('Texting too'); await btn(c, 'Send').click(); await a.locator('.msg p', { hasText: 'Texting too' }).waitFor(); await btn(c, 'End call').click(); await Promise.all([quiet(a), quiet(c), log(a, 'Voice call ·'), log(c, 'Voice call ·')]); await wait(500); for (const p of [a, c]) { assert.equal(await live(p), false); assert.equal(await p.locator('.notice', { hasText: 'Missed' }).count(), 0); } await shot(a, 'c4'); step('you can chat during a call, and hanging up ends it and releases the microphone for both');

    await btn(c, 'Call').click(); await bar(a, 'Incoming call'); await btn(a, 'Decline').click(); await c.getByText('They declined the call').waitFor(); await quiet(c); await log(a, 'You declined a call'); await log(c, 'Call not answered'); step('declining');
    await btn(a, 'Call').click(); await bar(c, 'Incoming call'); await btn(a, 'End call').click(); await quiet(c); await log(c, 'Missed call'); step('giving up leaves a missed call');
    await c.goto('about:blank'); await btn(a, 'Call').click(); await bar(a, 'Calling…'); await wait(700); await btn(a, 'End call').click(); await wait(700); await c.goto(SITE + '/app/'); await c.locator('.conv .count').waitFor(); await chat(c, 'Guest'); await log(c, 'Missed call', 2); assert.equal(await c.locator('#call').isVisible(), false); step('a call while the app is closed shows as missed when it opens');
    const before = await pcs(a); await Promise.all([btn(a, 'Call').click(), btn(c, 'Call').click()]); await Promise.all([on(a), on(c)]); assert.equal(await pcs(a), before + 1); assert(await hears(a)); await btn(a, 'End call').click(); await Promise.all([quiet(a), quiet(c)]); step('calling each other at the same moment connects');

    await btn(c, 'Settings').click(); await btn(c, 'Show my 12 words').click(); await c.locator('.sheet .phrase li').nth(11).waitFor(); const w = (await c.locator('.sheet .phrase li').allTextContents()).join(' '); await btn(c, 'Close').click();
    const c2 = await page(); await btn(c2, 'I already have a wallet').click(); await c2.getByLabel('Recovery phrase').fill(w); await btn(c2, 'Log in').click(); await chat(c2, '0x'); await c2.locator('.msg p', { hasText: 'Texting too' }).waitFor(); await wait(1500); assert.equal(await c2.locator('#call').isVisible(), false);
    await btn(a, 'Call').click(); await Promise.all([bar(c, 'Incoming call'), bar(c2, 'Incoming call')]); await btn(c2, 'Answer').click(); await Promise.all([on(a), on(c2), quiet(c)]); assert(await hears(a)); const m = await c.locator('.notice', { hasText: 'Missed' }).count(); await btn(a, 'End call').click(); await quiet(c2); await wait(500); assert.equal(await c.locator('.notice', { hasText: 'Missed' }).count(), m); step('answering on one device stops the others ringing');
    await c2.context().close();

    const C = await import(pathToFileURL(process.cwd() + '/src/app/crypto.js')), x = C.identity(C.newPhrase()), T = C.fromCode(c.code), week = C.weekOf(Date.now() / 1000), ws = new WebSocket(`ws://localhost:${PORT + 1}`); await new Promise(r => { ws.onopen = r; });
    const kem = await C.openCard(T, (await (await fetch(SITE + '/relay-log')).json()).find(m => m[0] === 'EVENT' && m[1].tags[0][1] === C.cardBox(T))[1]);
    const send = async body => { ws.send(JSON.stringify(['EVENT', await C.seal(x, T, C.introBox(T, week), { id: C.newId(), ts: Date.now(), body }, kem)])); await wait(700); };
    await send({ call: { id: C.newId(), k: 'ring' } }); await send({ text: 'Stranger', peer: T }); await c.locator('.conv', { hasText: 'Message request' }).waitFor(); await send({ call: { id: C.newId(), k: 'ring' } }); assert.equal(await c.locator('#call').isVisible(), false); ws.close(); step('strangers can’t ring you');
    const code = async (p, who) => { await chat(p, who); await p.getByRole('button', { name: 'Details', exact: true }).click(); const t = await p.locator('.sheet .code').textContent(); await shot(p, 'safety'); await btn(p, 'They match').click(); await p.getByText('Safety code: checked').waitFor(); await btn(p, 'Close').click(); return t; };
    if (await btn(a, 'Back').isVisible()) await btn(a, 'Back').click(); const codes = [await code(a, 'Cat'), await code(c, 'Guest')]; assert(/^(\d{5} ?){8}$/.test(codes[0])); assert.equal(codes[0], codes[1]); step('both people see the same safety code');
    await btn(c, 'Settings').click(); await c.getByLabel(/Allow voice and video/).click(); await btn(c, 'Close').click(); assert.equal(await btn(c, 'Call').count(), 0); await btn(a, 'Call').click(); await bar(a, 'Calling…'); await wait(1200); assert.equal(await c.locator('#call').isVisible(), false); await btn(a, 'End call').click(); step('calls can be turned off');

    const events = (await (await fetch(SITE + '/relay-log')).json()).filter(m => m[0] === 'EVENT').map(m => m[1]), sizes = [...new Set(events.map(e => e.content.length))]; assert.equal(sizes.length, 1, 'sizes ' + sizes); assert(events.every(e => e.kind === 1059 && e.tags.map(t => t[0]).join() === 'p,expiration')); step('relays can’t tell call messages from text messages');
    assert.deepEqual(errors, []); console.log('CALLS PASSED');
  } catch (e) { console.log('CALLS FAILED', e.stack.slice(0, 1000), errors); let i = 0; for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${process.env.SHOTS || '/tmp'}/fail${i++}.png` }).catch(() => {}); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();
