// Every ready-made picture works, in the chosen colour, and reaches a contact.
const { chromium, devices } = require('playwright'); const { spawn } = require('node:child_process'); const assert = require('node:assert');
const PORT = 4130, SITE = 'http://localhost:' + PORT, step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true }), shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  const b = await chromium.launch(), errors = [];
  const guest = async o => { const p = await (await b.newContext(o)).newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => errors.push(e.message)); await p.goto(SITE + '/app/'); await btn(p, 'Try it as a guest').click(); await btn(p, 'Share my code').click(); p.code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close').click(); return p; };
  const pic = p => p.locator('.sheet img.avatar.big').getAttribute('src'), corner = src => p0.evaluate(async s => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(4, 4, 1, 1).data].slice(0, 3); }, src); let p0;
  try {
    const [a, c] = await Promise.all([guest(devices['iPhone 14']), guest()]); p0 = a;
    await btn(a, 'Settings').click(); await btn(a, 'Change').click(); await a.locator('.presets button').first().waitFor(); await a.locator('.colors').scrollIntoViewIfNeeded(); await shot(a, 'av1'); assert(await a.evaluate(() => document.querySelector('.sheet').scrollWidth <= document.querySelector('.sheet').clientWidth));
    const n = await a.locator('.presets button').count(), all = new Set(); assert.equal(n, 48); let old = '';
    for (let i = 0; i < n; i++) { await a.locator('.presets button').nth(i).evaluate(e => e.click()); await a.waitForFunction(o => { const s = document.querySelector('.sheet img.avatar.big')?.src; return s && s !== o; }, old); old = await pic(a); assert(old.length <= 7000, i + ': ' + old.length); all.add(old); }
    assert.equal(all.size, 48); step('all 48 pictures work and are different');
    await a.getByRole('radio', { name: 'Night' }).check(); await a.locator('.presets').first().scrollIntoViewIfNeeded(); await shot(a, 'av2'); await btn(a, 'Robot').click(); await a.waitForFunction(o => document.querySelector('.sheet img.avatar.big').src !== o, old); const [r, g, bl] = await corner(await pic(a)); assert(Math.abs(r - 43) < 12 && Math.abs(g - 48) < 12 && Math.abs(bl - 80) < 12, [r, g, bl].join()); assert(await a.getByRole('radio', { name: 'Night' }).isChecked()); step('the chosen background colour is used and remembered');
    const mine = await pic(a); await btn(a, 'Close').click(); await btn(a, 'New conversation').click(); await a.getByLabel('Contact code or invite link').fill(c.code); await btn(a, 'Start chat').click(); await a.getByLabel('Message', { exact: true }).fill('Hi'); await btn(a, 'Send').click(); await c.locator('.conv').click(); await btn(c, 'Accept').click(); await c.locator('.chat header img.avatar').waitFor(); assert.equal(await c.locator('.chat header img.avatar').getAttribute('src'), mine); step('a contact sees the same picture');
    assert.deepEqual(errors, []); console.log('AVATARS PASSED');
  } catch (e) { console.log('AVATARS FAILED', e.stack.slice(0, 900), errors); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();
