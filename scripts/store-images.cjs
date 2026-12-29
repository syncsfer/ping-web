// Chrome Web Store images, made from real captures of the extension. Usage: NODE_PATH=$(npm root -g) node scripts/store-images.cjs
const { chromium } = require('playwright'); const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const PORT = 3970, SITE = 'http://localhost:' + PORT, PW = 'correct horse 9', shots = {};
const btn = (p, name) => p.getByRole('button', { name, exact: true }).click();
async function create(p) {
  await btn(p, 'Create a new wallet'); const w = await p.locator('.phrase li').allTextContents(); await btn(p, 'I wrote them down');
  for (const i of [2, 6, 10]) await p.getByLabel(`Word ${i + 1}`, { exact: true }).fill(w[i]);
  await p.getByLabel(/^Password for/).fill(PW); await p.getByLabel('Repeat password').fill(PW); await btn(p, 'Finish');
  await btn(p, 'Share my code'); const code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close'); return code;
}
async function add(p, code, name) { await btn(p, 'New conversation'); await p.getByLabel('Contact code or invite link').fill(code); await p.getByLabel(/^Name/).fill(name); await btn(p, 'Start chat'); await p.getByLabel('Message', { exact: true }).waitFor(); }
const say = async (p, t) => { await p.getByLabel('Message', { exact: true }).fill(t); await btn(p, 'Send'); };
const sees = (p, t) => p.locator('.msg p', { hasText: t }).waitFor({ timeout: 15000 });
const snap = async (p, n) => { await p.waitForTimeout(400); shots[n] = 'data:image/png;base64,' + (await p.screenshot()).toString('base64'); };
async function extension(dir) {
  dir = path.resolve(dir); const c = await chromium.launchPersistentContext(fs.mkdtempSync(os.tmpdir() + '/sb-'), { channel: 'chromium', headless: true, deviceScaleFactor: 2, viewport: { width: 400, height: 680 }, args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir] });
  const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker'), p = await c.newPage(); await p.goto(new URL('/index.html', sw.url()).href); p.setDefaultTimeout(15000); return { c, p };
}
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  const browser = await chromium.launch(), open = [];
  try {
    const web = async () => { const p = await (await browser.newContext()).newPage(); await p.goto(SITE + '/app/'); return p; };
    const [me, release, maya, leo] = await Promise.all([extension('dist/test-extension' + PORT), extension('dist/extension'), web(), web()]); open.push(me.c, release.c);
    const p = me.p, [, mayaCode, leoCode] = [await create(p), await create(maya), await create(leo)];

    await add(p, leoCode, 'Leo'); await say(p, 'Did you get the train tickets?'); await leo.locator('.conv').click(); await btn(leo, 'Accept'); await say(leo, 'Yes, two seats on the 9:40'); await sees(p, 'two seats');
    await btn(p, 'Back'); await add(p, mayaCode, 'Maya'); await say(p, 'Are we still on for Saturday?'); await maya.locator('.conv').click(); await btn(maya, 'Accept');
    await say(maya, 'Yes! Meet at the north gate at 10'); await sees(p, 'north gate'); await say(p, 'Perfect. I’ll bring coffee'); await sees(maya, 'bring coffee'); await say(maya, 'Oat milk for me please'); await sees(p, 'Oat milk');
    await p.waitForFunction(() => !document.body.innerText.includes('Sending')); await snap(p, 'chat');
    await btn(p, 'Back'); await btn(p, 'New conversation'); await p.getByLabel('Group name').fill('Weekend hike'); for (const c of await p.locator('.pick input').all()) await c.check(); await btn(p, 'Create group');
    await say(p, 'North gate, Saturday at 10. Who’s driving?');
    for (const [q, t] of [[leo, 'I can take three people'], [maya, 'Great, I’ll pack lunch']]) { await q.locator('.conv', { hasText: 'Weekend hike' }).click(); await say(q, t); await sees(p, t); }
    await p.waitForFunction(() => !document.body.innerText.includes('Sending')); await snap(p, 'group'); await btn(p, 'Back'); await snap(p, 'list');

    // The release build shows the real relay names and invite link
    const r = release.p; await create(r); await r.waitForTimeout(4000); await r.setViewportSize({ width: 500, height: 850 }); await btn(r, 'Share my code'); await btn(r, 'Get a shorter code'); await r.getByLabel(/^Username/).fill('maya'); await btn(r, 'Save username'); await r.locator('.code', { hasText: 'maya.' }).waitFor(); await r.getByText('Sending your code').waitFor({ state: 'detached' }); await snap(r, 'code'); await r.setViewportSize({ width: 400, height: 680 }); await btn(r, 'Close');
    await btn(r, 'Settings'); await r.getByRole('heading', { name: 'What stays private' }).evaluate(e => e.scrollIntoView({ block: 'center' }));
    await r.getByRole('heading', { name: 'Relays', exact: true }).evaluate(e => e.scrollIntoView({ block: 'start' })); await snap(r, 'relays');

    const b64 = f => fs.readFileSync(f).toString('base64');
    const css = `@font-face{font-family:Outfit;src:url(data:font/woff2;base64,${b64('app/outfit.woff2')});font-weight:100 900}*{box-sizing:border-box;margin:0}body{font-family:Outfit;color:#222238;background:#e9f0ff;overflow:hidden}
      .s{width:1280px;height:800px;display:flex;align-items:center;gap:72px;padding:0 88px}.t{flex:1}.b{display:flex;align-items:center;gap:12px;font-size:24px;font-weight:600;margin-bottom:44px}.b img{width:44px;border-radius:10px}
      h1{font-size:60px;line-height:1.06;letter-spacing:-1.2px;font-weight:700;text-wrap:balance}p{font-size:25px;line-height:1.4;color:#4b4b66;margin-top:24px;text-wrap:pretty}.p{width:400px;height:680px;border-radius:18px;display:block;box-shadow:0 0 0 1px #cfd8ee,0 18px 44px #1a5ff02e}.two{gap:40px;padding:0 56px}.two .p{width:372px;height:632px}.two h1{font-size:48px}.two p{font-size:22px}`;
    const logo = 'data:image/png;base64,' + b64('app/icon-512.png'), brand = `<div class="b"><img src="${logo}">SendBloc</div>`;
    const slide = (h, t, ...i) => `<div class="s ${i.length > 1 ? 'two' : ''}"><div class="t">${brand}<h1>${h}</h1><p>${t}</p></div>${i.map(x => `<img class="p" src="${shots[x]}">`).join('')}</div>`;
    const out = async (n, w, h, html) => { const g = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(); await g.setContent(`<style>${css}</style>${html}`); await g.evaluate(() => document.fonts.ready); await g.screenshot({ path: `store/${n}.png` }); };
    await out('screenshot-1-chat', 1280, 800, slide('Encrypted chat in Chrome’s side panel', 'Message friends while you browse. No phone number or email needed.', 'chat'));
    await out('screenshot-2-groups', 1280, 800, slide('Private group chats', 'Every message is encrypted on your device before it’s sent.', 'list', 'group'));
    await out('screenshot-3-code', 1280, 800, slide('Share a code, not your number', 'People add you with a QR code or invite link. There’s no public directory.', 'code'));
    await out('screenshot-4-relays', 1280, 800, slide('No central message server', 'Independent relays deliver your messages. They can’t read them or see who sent them.', 'relays'));
    await out('promo-440x280', 440, 280, `<div style="width:440px;height:280px;background:#1a5ff0;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center"><img src="${logo}" style="width:88px;border-radius:20px;box-shadow:0 0 0 3px #fff"><div style="font-size:46px;font-weight:700;letter-spacing:-1px;margin-top:16px;line-height:1">SendBloc</div><div style="font-size:21px;margin-top:12px">Encrypted wallet messaging</div></div>`);
    console.log('done');
  } catch (e) { console.log('FAILED', e.message.slice(0, 700)); process.exitCode = 1; } finally { await Promise.all(open.map(c => c.close())); await browser.close(); srv.kill(); }
})();
