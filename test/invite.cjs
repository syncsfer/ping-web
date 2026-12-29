// Usernames and short invite codes, including attempts to take over a code.
const { chromium, devices } = require('playwright'); const { spawn } = require('node:child_process'); const assert = require('node:assert'); const fs = require('node:fs'); const os = require('node:os'); const { WebSocket } = require('ws');
const PORT = 4010, SITE = 'http://localhost:' + PORT, PW = 'correct horse 9', step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true });
const words = async p => { await p.getByLabel(/^Password for/).fill(PW); await p.getByLabel('Repeat password').fill(PW); };
async function create(p) { await btn(p, 'Create a new wallet').click(); const w = await p.locator('.phrase li').allTextContents(); await btn(p, 'I wrote them down').click(); for (const i of [2, 6, 10]) await p.getByLabel(`Word ${i + 1}`, { exact: true }).fill(w[i]); await words(p); await btn(p, 'Finish').click(); await btn(p, 'Share my code').click(); const code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close').click(); return { code, words: w.join(' ') }; }
async function rename(p, u) { await btn(p, 'Settings').click(); await btn(p, 'Change').click(); await p.getByLabel(/^Username/).fill(u); await btn(p, 'Save username').click(); }
const shortCode = async p => { const c = p.locator('.sheet .code', { hasText: /\.\w{5}-\w{5}$/ }); await c.waitFor(); await p.getByText('Sending your code').waitFor({ state: 'detached' }); return c.textContent(); };
const say = async (p, t) => { await p.getByLabel('Message', { exact: true }).fill(t); await btn(p, 'Send').click(); };
const look = async (p, code) => { await btn(p, 'New conversation').click(); await p.getByLabel('Contact code or invite link').fill(code); await btn(p, 'Start chat').click(); };
const log = async () => (await (await fetch(SITE + '/relay-log')).json()).filter(m => m[0] === 'EVENT').map(m => m[1]);
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  const b = await chromium.launch(), errors = [], T = fs.mkdtempSync(os.tmpdir() + '/sbi-');
  const page = async (o = {}, u = '/app/') => { const p = await (await b.newContext(o)).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await p.goto(SITE + u); return p; };
  try {
    require('esbuild').buildSync({ entryPoints: ['src/app/crypto.js'], bundle: true, platform: 'node', format: 'cjs', outfile: T + '/c.cjs' }); const C = require(T + '/c.cjs');
    const [a, c, d] = await Promise.all([page(devices['iPhone 14']), page(), page()]); const [alice, bob, carl] = await Promise.all([create(a), create(c), create(d)]);
    await rename(a, 'x'); assert(await a.getByLabel(/^Username/).evaluate(e => !e.validity.valid)); await btn(a, 'Close').click();
    await rename(a, '1bad'); await a.getByText('starting with a letter').waitFor(); await btn(a, 'Close').click();
    await rename(a, '@Maya'); const code = await shortCode(a); assert.match(code, /^maya\.[0-9a-z]{5}-[0-9a-z]{5}$/); if (process.env.SHOTS) await a.screenshot({ path: process.env.SHOTS + '/invite.png' }); await btn(a, 'Close').click(); step('username gives a short code: ' + code);
    await rename(d, 'maya'); const other = await shortCode(d); assert.notEqual(other, code); await btn(d, 'Close').click(); step('two people can use one username, with different codes');

    const raw = JSON.stringify(await log()); for (const x of ['maya', code, alice.code]) assert(!raw.includes(x)); step('relays see neither the username nor the code');
    // Someone who knows the code publishes notes pointing at their own wallet, plus junk
    const inv = C.parseInvite(code), keys = await C.inviteKeys(inv), ws = new WebSocket('ws://localhost:' + (PORT + 1)); await new Promise(r => ws.on('open', r));
    assert.equal((await C.inviteFor(C.fromCode(alice.code), 'maya')).tag, inv.tag);
    for (let i = 0; i < 4; i++) ws.send(JSON.stringify(['EVENT', { ...await C.sealInvite(keys, C.fromCode(carl.code)) }])); ws.send(JSON.stringify(['EVENT', await C.sealInvite({ ...keys, key: new Uint8Array(32) }, C.fromCode(carl.code))])); await new Promise(r => setTimeout(r, 300)); ws.close();
    await look(c, ' ' + code.toUpperCase().replace('-', '') + ' '); await c.locator('.chat header', { hasText: '@maya' }).waitFor(); await say(c, 'Found you'); await a.locator('.conv').click(); await a.getByText('Found you').last().waitFor(); assert.equal(await d.locator('.conv').count(), 0); step('the code reaches its owner even when others try to take it over');
    await btn(a, 'Accept').click(); await say(a, 'Hi'); await c.locator('.msg p', { hasText: /^Hi$/ }).waitFor();

    const wrong = code.slice(0, -1) + (code.endsWith('2') ? '3' : '2'); await look(c, wrong); await c.getByText('Nobody was found').waitFor(); await btn(c, 'Close').click(); await look(c, 'maya'); await c.getByText('isn’t valid').waitFor(); await btn(c, 'Close').click(); step('a mistyped code or a bare username finds nobody');

    await rename(c, 'bob_99'); await shortCode(c); await btn(c, 'Close').click(); await say(c, 'Named now'); await a.locator('.chat header', { hasText: '@bob_99' }).waitFor(); step('contacts see a new username');
    const link = await page({}, '/app/'); await create(link); await link.evaluate(x => { location.hash = '#add=' + x; }, code); await btn(link, 'Start chat').click(); await link.locator('.chat header', { hasText: '@maya' }).waitFor(); await btn(link, 'Details').click().catch(() => {}); step('short invite link opens the right chat');

    const slow = await (await b.newContext()).newPage(); slow.setDefaultTimeout(15000); await slow.addInitScript(() => { const W = WebSocket, t0 = Date.now(); window.WebSocket = function (u) { return new W(Date.now() - t0 > (+sessionStorage.hold || 0) ? u : 'ws://localhost:1'); }; }); await slow.goto(SITE + '/app/'); await slow.evaluate(() => { sessionStorage.hold = 0; }); await create(slow); await slow.evaluate(() => { sessionStorage.hold = 3000; }); await slow.reload(); await look(slow, code); assert(await slow.getByText('Connecting to the relay').count(), 'should still be offline'); await slow.locator('.chat header', { hasText: '@maya' }).waitFor(); step('a lookup started before connecting still succeeds');
    const a2 = await page(); await btn(a2, 'I have a recovery phrase').click(); await a2.getByLabel('Recovery phrase').fill(alice.words); await words(a2); await btn(a2, 'Continue').click(); await a2.locator('.conv').first().waitFor(); await btn(a2, 'Settings').click(); await a2.locator('.sheet', { hasText: '@maya' }).waitFor({ timeout: 15000 }).catch(async () => { await btn(a2, 'Close').click(); await btn(a2, 'Settings').click(); await a2.locator('.sheet', { hasText: '@maya' }).waitFor(); }); await btn(a2, 'Share my code').click(); assert.equal(await shortCode(a2), code); step('a second device has the same username and code');
    assert.deepEqual(errors, []); console.log('INVITE PASSED');
  } catch (e) { console.log('INVITE FAILED', e.stack.slice(0, 900), errors); process.exitCode = 1; } finally { await b.close(); srv.kill(); fs.rmSync(T, { recursive: true, force: true }); }
})();
