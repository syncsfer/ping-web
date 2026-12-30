// End to end: iPhone, iPad and the real Chrome extension talk through three local relays.
const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const PORT = 3900, SITE = 'http://localhost:' + PORT, OUT = process.env.SHOTS;
const PW = 'correct horse 9';
const step = s => console.log('ok  ' + s);
const relayLog = async () => (await fetch(SITE + '/relay-log')).json();

async function create(page) {
  await page.getByRole('button', { name: 'Create a new wallet' }).click();
  const words = await page.locator('.phrase li').allTextContents(); assert.equal(words.length, 12);
  await page.getByRole('button', { name: 'I saved them' }).click();
  for (const i of [2, 6, 10]) await page.getByLabel(`Word ${i + 1}`, { exact: true }).fill(words[i]);
  await page.getByRole('radio', { name: /^Password/ }).check(); await page.getByLabel(/^Password for/).fill(PW); await page.getByLabel('Repeat password').fill(PW);
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Share my code' }).click();
  const address = await page.locator('.sheet .addr').textContent();
  await page.getByRole('button', { name: 'Close' }).click();
  return { words: words.join(' '), address };
}
async function add(page, address, name) {
  await page.getByRole('button', { name: 'New conversation' }).click();
  await page.getByLabel('Contact code or invite link').fill(address); await page.getByLabel(/^Name/).fill(name);
  await page.getByRole('button', { name: 'Start chat' }).click();
  await page.getByLabel('Message', { exact: true }).waitFor();
}
const say = async (page, t) => { await page.getByLabel('Message', { exact: true }).fill(t); await page.getByRole('button', { name: 'Send', exact: true }).click(); };
const sees = (page, t) => page.locator('.msg p', { hasText: t }).waitFor({ timeout: 20000 });
const shot = (page, n) => OUT && page.screenshot({ path: `${OUT}/${n}.png` });

(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => srv.stdout.once('data', r));
  const errors = []; let browser, ext;
  const watch = (p, n) => { p.on('pageerror', e => errors.push(n + ': ' + e.message)); p.on('console', m => m.type() === 'error' && !/WebSocket connection|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED/.test(m.text()) && errors.push(n + ': ' + m.text())); p.on('dialog', d => d.accept()); };
  try {
    browser = await chromium.launch();
    const phoneCtx = await browser.newContext(devices['iPhone 14']); const phone = await phoneCtx.newPage(); watch(phone, 'iphone');
    await phone.goto(SITE + '/app/'); await shot(phone, 'iphone-welcome');
    const alice = await create(phone); step('iPhone: wallet created');

    const extDir = path.resolve('dist/test-extension' + PORT);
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
    await pad.getByRole('button', { name: 'I already have a wallet' }).click(); await pad.getByLabel('Recovery phrase').fill(alice.words);
    await pad.getByRole('radio', { name: /^Password/ }).check(); await pad.getByLabel(/^Password for/).fill(PW); await pad.getByLabel('Repeat password').fill(PW); await pad.getByRole('button', { name: 'Log in' }).click();
    await pad.locator('.conv').click({ timeout: 20000 }); await sees(pad, 'Hi Bob'); await sees(pad, 'Hello from Chrome');
    await say(pad, 'Now from my iPad'); await sees(desk, 'Now from my iPad'); await sees(phone, 'Now from my iPad'); step('iPad: same account restored, history and new messages sync'); await shot(pad, 'ipad-chat');

    const carolCtx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const carolP = await carolCtx.newPage(); watch(carolP, 'web'); await carolP.goto(SITE + '/app/');
    const carol = await create(carolP);
    await phone.getByRole('button', { name: 'Back' }).click(); await add(phone, carol.address, 'Carol'); await phone.getByRole('button', { name: 'Back' }).click();
    await phone.getByRole('button', { name: 'New conversation' }).click(); await phone.getByRole('button', { name: 'New group' }).click(); await phone.getByLabel('Group name').fill('Weekend');
    for (const c of await phone.locator('.pick input').all()) await c.check(); await phone.getByRole('button', { name: 'Create group' }).click();
    await say(phone, 'Group hello'); await desk.locator('.conv', { hasText: 'Weekend' }).click({ timeout: 20000 }); await sees(desk, 'Group hello');
    await carolP.locator('.conv', { hasText: 'Weekend' }).waitFor({ timeout: 20000 });
    // The chat must change in the same tick as the tap, or a fast message could go to the previous one
    assert.equal(await carolP.locator('.conv', { hasText: 'Weekend' }).evaluate(e => { e.click(); return document.querySelector('.chat header strong')?.textContent; }), 'Weekend'); await carolP.getByRole('button', { name: 'Accept' }).click(); await say(carolP, 'Carol here');
    await sees(phone, 'Carol here'); await sees(desk, 'Carol here'); step('three-person encrypted group works');

    await phone.reload(); await phone.getByLabel('Password').fill(PW); await phone.getByRole('button', { name: 'Unlock' }).click(); await phone.locator('.conv', { hasText: 'Weekend' }).click(); await sees(phone, 'Carol here'); step('history survives reload');
    await phone.getByRole('button', { name: 'Back' }).click(); await phone.getByRole('button', { name: 'Settings' }).click(); await shot(phone, 'iphone-settings'); await phone.getByRole('button', { name: 'Lock SendBloc' }).click();
    await phone.getByLabel('Password').fill('wrong pass'); await phone.getByRole('button', { name: 'Unlock' }).click(); await phone.getByText('Wrong password.').waitFor();
    await phone.getByLabel('Password').fill(PW); await phone.getByRole('button', { name: 'Unlock' }).click(); await phone.locator('.conv').first().waitFor(); step('lock, wrong password rejected, unlock');
    const vault = await phone.evaluate(() => JSON.stringify(localStorage)); assert(!vault.includes(alice.words.split(' ').slice(0, 3).join(' ')));

    await phoneCtx.setOffline(true); await phone.locator('.conv', { hasText: 'Bob' }).first().click(); await say(phone, 'Sent offline'); await phone.getByText(/Not sent/).waitFor({ timeout: 20000 });
    await phoneCtx.setOffline(false); await phone.getByText(/Not sent/).click(); await desk.locator('.conv', { hasText: 'Sent offline' }).waitFor({ timeout: 20000 }); step('offline send fails visibly and retries');

    await desk.waitForTimeout(1000); await desk.goto('about:blank'); await say(phone, 'Are you there?'); await phone.locator('.msg', { hasText: 'Are you there?' }).getByText('Sent').waitFor();
    await sw.evaluate(() => check()); assert.equal(await sw.evaluate(() => chrome.action.getBadgeText({})), '1'); step('extension badge counts new messages while closed');

    // What the relays saw
    const a = alice.address.toLowerCase(), b = bob.address.toLowerCase();
    const log = await relayLog(), all = JSON.stringify(log), sent = [...new Map(log.filter(m => m[0] === 'EVENT').map(m => [m[1].id, m[1]])).values()];
    const { bech32 } = await import('@scure/base'); const people = [alice, bob, carol].map(p => Buffer.from(bech32.fromWords(bech32.decode(p.address, 100).words)).toString('hex'));
    const bin = Buffer.concat(sent.map(e => Buffer.from(e.content, 'base64'))).toString('latin1');
    for (const x of [...people, ...people.map(p => p.slice(2)), alice.address, 'Hi Bob', 'Group hello', 'Weekend', 'Carol']) assert(!all.includes(x) && !bin.includes(x), 'relays can see ' + x);
    assert.equal(new Set(sent.map(e => e.pubkey)).size, sent.length); assert.equal(new Set(sent.map(e => e.content.length)).size, 1); assert(sent.every(e => e.kind === 1059 && e.tags.length === 2));
    step(`metadata: ${sent.length} messages, ${sent.length} different sender keys, one size, no identities, names or text`);

    // Hostile traffic to a mailbox: junk, and a replay of a real message to a different mailbox
    const { WebSocket } = require('ws'); const { schnorr } = require('@noble/curves/secp256k1'); const crypto = require('node:crypto');
    const forge = (box, content) => { const k = crypto.randomBytes(32), e = { pubkey: Buffer.from(schnorr.getPublicKey(k)).toString('hex'), created_at: Math.floor(Date.now() / 1000), kind: 1059, tags: [['p', box]], content }; e.id = crypto.createHash('sha256').update(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])).digest('hex'); e.sig = Buffer.from(schnorr.sign(e.id, k)).toString('hex'); return e; };
    const count = await carolP.locator('.msg').count(), ws = new WebSocket('ws://localhost:' + (PORT + 2)); await new Promise(r => ws.on('open', r));
    for (const box of new Set(sent.map(e => e.tags[0][1]))) for (const c of ['junk', 'AgAA', sent[0].content]) ws.send(JSON.stringify(['EVENT', forge(box, c)]));
    await new Promise(r => setTimeout(r, 1000)); ws.close(); assert.equal(await carolP.locator('.msg').count(), count); step('forged and replayed messages are ignored');

    for (const n of [1, 2]) await fetch(SITE + '/relay-stop/' + n);
    await phone.getByRole('button', { name: 'Back' }).click(); await phone.locator('.conv', { hasText: 'Weekend' }).click(); await say(phone, 'Two relays are down'); await sees(carolP, 'Two relays are down'); step('still delivers with 2 of 3 relays down');

    await phone.getByRole('button', { name: 'Back' }).click(); await phone.getByRole('button', { name: 'Settings' }).click(); await shot(phone, 'relays'); await phone.getByRole('button', { name: 'Remove account' }).click();
    await phone.getByRole('button', { name: 'Create a new wallet' }).waitFor(); assert.equal(await phone.evaluate(async () => localStorage.length + (await indexedDB.databases()).length), 0); step('removing the account erases the device');
    assert.deepEqual(errors, []); step('no page errors or CSP violations'); console.log('\nALL PASSED');
  } catch (e) { console.error(e, errors); process.exitCode = 1; }
  finally { await browser?.close(); await ext?.close(); srv.kill(); }
})();
