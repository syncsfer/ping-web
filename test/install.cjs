// The download buttons on the website and the install screen they lead to.
const { chromium, devices } = require('playwright'); const { spawn } = require('node:child_process'); const assert = require('node:assert');
const PORT = 4120, SITE = 'http://localhost:' + PORT, step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true }), shot = (p, n, o) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png`, ...o });
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  const b = await chromium.launch(), errors = [], site = async (o = {}) => { const p = await (await b.newContext(o)).newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => errors.push(e.message)); await p.route(/googleapis/, r => r.abort()); await p.goto(SITE + '/index.html'); return p; };
  const fire = (p, outcome) => p.evaluate(o => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.prompted = 1; }; e.userChoice = Promise.resolve({ outcome: o }); dispatchEvent(e); }, outcome);
  try {
    const [i, a, d] = await Promise.all([site(devices['iPhone 14']), site(devices['Pixel 7']), site({ viewport: { width: 1200, height: 800 } })]);
    for (const p of [i, d]) { await p.locator('#download').scrollIntoViewIfNeeded(); await p.waitForTimeout(900); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); } await shot(i, 'in1'); await shot(d, 'in2');
    await i.getByRole('link', { name: 'Get it for iPhone' }).click(); await i.getByText('Add to Home Screen').waitFor(); await shot(i, 'in3'); await btn(i, 'Use it in the browser instead').click(); await btn(i, 'Create a new wallet').waitFor(); step('iPhone gets the Home Screen steps, and can carry on in the browser');
    await a.getByRole('link', { name: 'Get it for Android' }).click(); await a.getByText('Tap the ⋮ menu').waitFor(); await fire(a, 'accepted'); await shot(a, 'in4'); await btn(a, 'Install SendBloc').click(); await a.getByText('SendBloc is installing').waitFor(); assert(await a.evaluate(() => window.prompted)); await a.reload(); await fire(a, 'dismissed'); await btn(a, 'Install SendBloc').click(); await a.getByText('Tap the ⋮ menu').waitFor(); step('Android gets one-tap install, with written steps as a fallback');
    await d.getByRole('link', { name: 'Get it for Android' }).click(); await d.locator('canvas').waitFor(); await shot(d, 'in5'); await btn(d, 'Open SendBloc in this browser').click(); await btn(d, 'Create a new wallet').waitFor(); step('a computer shows a QR code for the phone');
    await btn(d, 'Try it as a guest').click(); await btn(d, 'Share my code').waitFor(); await d.goto('about:blank'); await d.goto(SITE + '/app/#install'); await btn(d, 'Open SendBloc in this browser').click(); await d.getByText('You’re a guest').waitFor(); step('an existing account is left alone');
    assert.deepEqual(errors, []); console.log('INSTALL PASSED');
  } catch (e) { console.log('INSTALL FAILED', e.stack.slice(0, 900), errors); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();
