// Pictures and QR scanning, using a fake camera that shows a real contact code.
const { chromium, devices } = require('playwright'); const { spawn, execFileSync } = require('node:child_process'); const assert = require('node:assert'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const QR = require('qrcode');
const PORT = 3990, SITE = 'http://localhost:' + PORT, PW = 'correct horse 9', T = fs.mkdtempSync(os.tmpdir() + '/sbp-'), CAM = T + '/cam.y4m', step = s => console.log('ok  ' + s);
const film = async text => { await QR.toFile(T + '/q.png', text, { width: 420 }); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', T + '/q.png', '-vf', 'pad=640:480:110:30:gray', '-pix_fmt', 'yuv420p', '-frames:v', '8', CAM]); };
const btn = (p, n) => p.getByRole('button', { name: n, exact: true });
async function words(p) { }
async function create(p) { await btn(p, 'Create a new wallet').click(); const w = await p.locator('.phrase li').allTextContents(); await btn(p, 'I saved them').click(); for (const i of [2, 6, 10]) await p.getByLabel(`Word ${i + 1}`, { exact: true }).fill(w[i]); await words(p); await btn(p, 'Finish').click(); await btn(p, 'Share my code').click(); const code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close').click(); return { code, words: w.join(' ') }; }
const say = async (p, t) => { await p.getByLabel('Message', { exact: true }).fill(t); await btn(p, 'Send').click(); };
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  await film('https://example.com'); const cam = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + CAM], dir = path.resolve('dist/test-extension' + PORT), errors = [];
  const [b, plain, ext] = await Promise.all([chromium.launch({ args: cam }), chromium.launch(), chromium.launchPersistentContext(T + '/p', { channel: 'chromium', args: [...cam, '--disable-extensions-except=' + dir, '--load-extension=' + dir] })]);
  const page = async (br, o = {}) => { const p = await (await br.newContext(o)).newPage(); watch(p); await p.goto(SITE + '/app/'); return p; }, watch = p => { p.setDefaultTimeout(12000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => /Content Security/.test(m.text()) && errors.push(m.text())); };
  try {
    const a = await page(plain), c = await page(b, devices['iPhone 14']); const [alice, bob] = await Promise.all([create(a), create(c)]);
    // Alice's picture, from a large photo
    await btn(a, 'Settings').click(); await btn(a, 'Edit profile').click(); let [fc] = await Promise.all([a.waitForEvent('filechooser'), btn(a, 'Choose a photo').click()]); await fc.setFiles('store/screenshot-1-chat.png');
    await a.locator('img.avatar.big[src^="data:image/jpeg"]').waitFor(); const pic = await a.locator('img.avatar.big[src^="data:image/jpeg"]').getAttribute('src'); assert(pic.length <= 7000); step(`photo becomes a ${pic.length} character picture`);
    [fc] = await Promise.all([a.waitForEvent('filechooser'), btn(a, 'Choose a photo').click()]); await fc.setFiles('package.json'); await a.getByText('couldn’t be opened').waitFor(); await btn(a, 'Close').click(); await btn(a, 'Chats').click(); step('a file that is not a picture is refused');

    // Bob scans: a foreign code is refused, then Alice's works
    await btn(c, 'New conversation').click(); await c.evaluate(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.streams = []; navigator.mediaDevices.getUserMedia = async o => { const s = await g(o); streams.push(s); return s; }; });
    const off = () => c.waitForFunction(() => streams.length && streams.every(s => s.getTracks().every(t => t.readyState === 'ended')));
    await btn(c, 'Scan a QR code').click(); await c.getByText('isn’t a SendBloc code').waitFor(); if (process.env.SHOTS) await c.screenshot({ path: process.env.SHOTS + '/scan.png' }); await btn(c, 'Close').click(); await off(); step('camera rejects a foreign code and turns off when closed');
    await film(`https://www.sendbloc.com/app/#add=${alice.code}`); await btn(c, 'New conversation').click(); await btn(c, 'Scan a QR code').click(); await c.getByText('Code scanned').waitFor(); assert((await c.getByLabel('Contact code or invite link').inputValue()).endsWith(alice.code)); await off();
    await c.getByLabel(/^Name/).fill('Alice'); await btn(c, 'Start chat').click(); step('camera scan adds the right person and turns off');
    await btn(c, 'Back').click(); await btn(c, 'Settings').click(); await btn(c, 'Edit profile').click(); await btn(c, 'Fox').click(); await c.locator('img.avatar.big[src^="data:image/jpeg"]').waitFor(); if (process.env.SHOTS) await c.screenshot({ path: process.env.SHOTS + '/picture.png' }); await btn(c, 'Close').click(); await btn(c, 'Chats').click();
    await c.locator('.conv').click(); await say(c, 'Scanned you');

    await a.locator('.conv').click(); await a.getByText('Scanned you').last().waitFor(); assert.equal(await a.locator('.conv img, .chat header img').count(), 0); step('a stranger’s picture stays hidden');
    await btn(a, 'Accept').click(); await a.locator('.chat header img.avatar').waitFor(); await say(a, 'Hello Bob'); await c.locator('.chat header img.avatar').waitFor(); assert.equal(await c.locator('.chat header img.avatar').getAttribute('src'), pic); step('both people see each other’s picture');
    if (process.env.SHOTS) await c.screenshot({ path: process.env.SHOTS + '/avatar-chat.png' });
    const log = await (await fetch(SITE + '/relay-log')).json(), bin = Buffer.concat(log.filter(m => m[0] === 'EVENT').map(m => Buffer.from(m[1].content, 'base64'))).toString('latin1'); assert(!bin.includes('data:image')); const size = () => log.filter(m => m[0] === 'EVENT').length; assert(size() > 0); step('relays never see a picture');
    await say(a, 'Second'); await c.getByText('Second', { exact: true }).last().waitFor(); const sizes = (await (await fetch(SITE + '/relay-log')).json()).filter(m => m[0] === 'EVENT').slice(-6).map(m => m[1].content.length); assert(sizes.every(n => n < 5000), sizes.join()); step('the picture is sent once, not with every message');

    const a2 = await page(plain); await btn(a2, 'I already have a wallet').click(); await a2.getByLabel('Recovery phrase').fill(alice.words); await words(a2); await btn(a2, 'Log in').click(); await a2.locator('.conv img.avatar').waitFor(); await btn(a2, 'Settings').click(); await a2.locator('.profile img.avatar').waitFor(); assert.equal(await a2.locator('.profile img.avatar').getAttribute('src'), pic); step('a new device restores both pictures');
    await btn(a, 'Settings').click(); await btn(a, 'Edit profile').click(); await btn(a, 'Remove picture').click(); await btn(a, 'Remove picture').waitFor({ state: 'detached' }); await btn(a, 'Close').click(); await btn(a, 'Chats').click(); await say(a, 'Removed it'); await c.locator('.chat header span.avatar').waitFor(); await a.reload(); await a.locator('.conv img.avatar').waitFor(); step('removing a picture reaches others, and pictures survive reload');

    // No camera permission, then a picture of the code
    await btn(a, 'New conversation').click(); await btn(a, 'Scan a QR code').click(); await a.getByText(/Camera access is off|No camera was found/).waitFor(); await film(`https://www.sendbloc.com/app/#add=${alice.code}`);
    const choose = async f => { const [x] = await Promise.all([a.waitForEvent('filechooser'), btn(a, 'Choose a picture instead').click()]); await x.setFiles(f); };
    await choose('store/promo-440x280.png'); await a.getByText('No QR code was found').waitFor(); await choose(T + '/q.png'); await a.getByText('your own code').waitFor(); await QR.toFile(T + '/bob.png', bob.code); await choose(T + '/bob.png'); await a.locator('dialog[open]').waitFor({ state: 'detached' }); step('without a camera, a picture of the code works');

    const sw = ext.serviceWorkers()[0] || await ext.waitForEvent('serviceworker'), e = await ext.newPage(); watch(e); await e.goto(new URL('/index.html', sw.url()).href); await create(e); const e2 = await ext.newPage(); watch(e2); await e2.goto(new URL('/index.html#scan', sw.url()).href); await e2.getByText('Code scanned').waitFor(); await e.getByText('open in another window').waitFor(); step('Chrome extension scans in a tab');
    assert.deepEqual(errors, []); console.log('PROFILE PASSED');
  } catch (e) { console.log('PROFILE FAILED', e.stack.slice(0, 900), errors); process.exitCode = 1; } finally { await Promise.all([b.close(), plain.close(), ext.close()]); srv.kill(); fs.rmSync(T, { recursive: true, force: true }); }
})();
