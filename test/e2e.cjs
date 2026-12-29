// End to end: iPhone, iPad and the real Chrome extension talk through the real API and a local Redis.
const { chromium, devices } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const assert = require('node:assert'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const PORT = 3900, SITE = 'http://localhost:' + PORT, OUT = process.env.SHOTS;
const PW = 'correct horse 9';
const step = s => console.log('ok  ' + s);
const call = async (op, data) => { const r = await fetch(SITE + '/api/v1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, ...data }) }); return { status: r.status, ...(await r.json()) }; };

async function create(page) {
  await page.getByRole('button', { name: 'Create a new wallet' }).click();
  const words = await page.locator('.phrase li').allTextContents(); assert.equal(words.length, 12);
  await page.getByRole('button', { name: 'I wrote them down' }).click();
  for (const i of [2, 6, 10]) await page.getByLabel(`Word ${i + 1}`, { exact: true }).fill(words[i]);
  await page.getByLabel(/^Password for/).fill(PW); await page.getByLabel('Repeat password').fill(PW);
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Share my address' }).click();
  const address = await page.locator('.sheet .addr').textContent();
  await page.getByRole('button', { name: 'Close' }).click();
  return { words: words.join(' '), address };
}
async function add(page, address, name) {
  await page.getByRole('button', { name: 'New conversation' }).click();
  await page.getByLabel('Wallet address').fill(address); await page.getByLabel(/^Name/).fill(name);
  await page.getByRole('button', { name: 'Start chat' }).click();
  await page.getByLabel('Message', { exact: true }).waitFor();
}
const say = async (page, t) => { await page.getByLabel('Message', { exact: true }).fill(t); await page.getByRole('button', { name: 'Send', exact: true }).click(); };
const sees = (page, t) => page.locator('.msg p', { hasText: t }).waitFor({ timeout: 20000 });
const shot = (page, n) => OUT && page.screenshot({ path: `${OUT}/${n}.png` });

(async () => {
  execFileSync('node', ['scripts/build.mjs', 'extension'], { env: { ...process.env, SITE } });
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => srv.stdout.once('data', r));
  const errors = []; let browser, ext;
  const watch = (p, n) => { p.on('pageerror', e => errors.push(n + ': ' + e.message)); p.on('console', m => m.type() === 'error' && !/status of (4|5)|ERR_INTERNET_DISCONNECTED/.test(m.text()) && errors.push(n + ': ' + m.text())); p.on('dialog', d => d.accept()); };
  try {
    browser = await chromium.launch();
    const phoneCtx = await browser.newContext(devices['iPhone 14']); const phone = await phoneCtx.newPage(); watch(phone, 'iphone');
    await phone.goto(SITE + '/app/'); await shot(phone, 'iphone-welcome');
    const alice = await create(phone); step('iPhone: wallet created and registered');

    const extDir = path.resolve('dist/extension');
    ext = await chromium.launchPersistentContext(fs.mkdtempSync(os.tmpdir() + '/sb-'), { channel: 'chromium', headless: true, args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`], viewport: { width: 1100, height: 720 } });
    const sw = ext.serviceWorkers()[0] || await ext.waitForEvent('serviceworker'); const extId = new URL(sw.url()).host;
    const desk = await ext.newPage(); watch(desk, 'extension'); await desk.goto(`chrome-extension://${extId}/index.html`);
    const bob = await create(desk); step('Chrome extension: loads and creates a wallet');

    await add(phone, bob.address, 'Bob'); await say(phone, 'Hi Bob <img src=x onerror=alert(1)>');
    await desk.locator('.conv').click({ timeout: 20000 }); await sees(desk, 'Hi Bob <img');
    assert.equal(await desk.locator('.msg img').count(), 0); await desk.getByRole('button', { name: 'Accept' }).click();
    await say(desk, 'Hello from Chrome'); await sees(phone, 'Hello from Chrome'); step('messages work both ways, HTML is inert, stranger shows as a request');
    await phone.locator('.msg', { hasText: 'Hi Bob' }).getByText('Sent').waitFor(); await shot(phone, 'iphone-chat'); await shot(desk, 'extension-chat');

    const padCtx = await browser.newContext(devices['iPad Pro 11']); const pad = await padCtx.newPage(); watch(pad, 'ipad'); await pad.goto(SITE + '/app/');
    await pad.getByRole('button', { name: 'I have a recovery phrase' }).click(); await pad.getByLabel('Recovery phrase').fill(alice.words);
    await pad.getByLabel(/^Password for/).fill(PW); await pad.getByLabel('Repeat password').fill(PW); await pad.getByRole('button', { name: 'Continue' }).click();
    await pad.locator('.conv').click({ timeout: 20000 }); await sees(pad, 'Hi Bob'); await sees(pad, 'Hello from Chrome');
    await say(pad, 'Now from my iPad'); await sees(desk, 'Now from my iPad'); await sees(phone, 'Now from my iPad'); step('iPad: same account restored, history and new messages sync'); await shot(pad, 'ipad-chat');

    const carolCtx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const carolP = await carolCtx.newPage(); watch(carolP, 'web'); await carolP.goto(SITE + '/app/');
    const carol = await create(carolP);
    await phone.getByRole('button', { name: 'Back' }).click(); await add(phone, carol.address, 'Carol'); await phone.getByRole('button', { name: 'Back' }).click();
    await phone.getByRole('button', { name: 'New conversation' }).click(); await phone.getByLabel('Group name').fill('Weekend');
    for (const c of await phone.locator('.pick input').all()) await c.check(); await phone.getByRole('button', { name: 'Create group' }).click();
    await say(phone, 'Group hello'); await desk.locator('.conv', { hasText: 'Weekend' }).click({ timeout: 20000 }); await sees(desk, 'Group hello');
    await carolP.locator('.conv', { hasText: 'Weekend' }).click({ timeout: 20000 }); await carolP.getByRole('button', { name: 'Accept' }).click(); await say(carolP, 'Carol here');
    await sees(phone, 'Carol here'); await sees(desk, 'Carol here'); step('three-person encrypted group works');

    await phone.reload(); await phone.locator('.conv', { hasText: 'Weekend' }).click(); await sees(phone, 'Carol here'); step('history survives reload');
    await phone.getByRole('button', { name: 'Back' }).click(); await phone.getByRole('button', { name: 'Settings' }).click(); await shot(phone, 'iphone-settings'); await phone.getByRole('button', { name: 'Lock SendBloc' }).click();
    await phone.getByLabel('Password').fill('wrong pass'); await phone.getByRole('button', { name: 'Unlock' }).click(); await phone.getByText('Wrong password.').waitFor();
    await phone.getByLabel('Password').fill(PW); await phone.getByRole('button', { name: 'Unlock' }).click(); await phone.locator('.conv').first().waitFor(); step('lock, wrong password rejected, unlock');
    const vault = await phone.evaluate(() => JSON.stringify(localStorage)); assert(!vault.includes(alice.words.split(' ').slice(0, 3).join(' ')));

    await phoneCtx.setOffline(true); await phone.locator('.conv', { hasText: 'Bob' }).first().click(); await say(phone, 'Sent offline'); await phone.getByText(/Not sent/).waitFor({ timeout: 20000 });
    await phoneCtx.setOffline(false); await phone.getByText(/Not sent/).click(); await desk.locator('.conv', { hasText: 'Sent offline' }).waitFor({ timeout: 20000 }); step('offline send fails visibly and retries');

    await desk.goto('about:blank'); await say(phone, 'Are you there?'); await phone.locator('.msg', { hasText: 'Are you there?' }).getByText('Sent').waitFor();
    await sw.evaluate(() => check()); assert.equal(await sw.evaluate(() => chrome.action.getBadgeText({})), '1'); step('extension badge counts new messages while closed');

    // API abuse
    const a = alice.address.toLowerCase(), b = bob.address.toLowerCase();
    assert.equal((await call('inbox', { token: 'x.y.z' })).status, 401);
    const { token } = await sw.evaluate(async () => (await chrome.storage.local.get('bg')).bg); assert.equal((await call('inbox', { token })).status, 200);
    assert.equal((await call('inbox', { token: token.replace(b, a) })).status, 401);
    assert.equal((await call('login', { address: a, ts: Date.now(), sig: '0x' + '11'.repeat(65) })).status, 401);
    const k = await call('key', { address: b }); assert.equal((await call('register', { address: a, pub: k.pub, sig: k.sig })).status, 401);
    assert.equal((await call('delete', { address: a, ts: Date.now(), sig: k.sig })).status, 401);
    assert.equal((await call('subscribe', { token, sub: { endpoint: 'https://169.254.169.254/x', keys: { p256dh: 'a', auth: 'b' } } })).status, 400);
    assert.equal((await call('send', { to: a, env: 'A'.repeat(60000) })).status, 413); assert.equal((await call('send', { to: a, env: 'AAAA' })).status, 200);
    assert.equal((await call('constructor')).status, 400); assert.equal((await call('pushkey')).status, 200);
    const box = await call('inbox', { token }); const raw = JSON.stringify(box) + Buffer.concat(box.items.map(i => Buffer.from(i.env, 'base64'))).toString('latin1');
    for (const s of ['Hi Bob', 'Group hello', a]) assert(!raw.includes(s), 'relay can see ' + s); step('forged, tampered and oversized requests rejected; stored data shows no text or sender');

    await phone.getByRole('button', { name: 'Back' }).click(); await phone.getByRole('button', { name: 'Settings' }).click(); await phone.getByRole('button', { name: 'Delete account' }).click();
    await phone.getByRole('button', { name: 'Create a new wallet' }).waitFor(); assert.equal((await call('key', { address: a })).status, 404); step('delete account removes server data');
    assert.deepEqual(errors, []); step('no page errors or CSP violations'); console.log('\nALL PASSED');
  } catch (e) { console.error(e, errors); process.exitCode = 1; }
  finally { await browser?.close(); await ext?.close(); srv.kill(); }
})();
