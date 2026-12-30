// People who allowed alerts before closed-app alerts existed are asked about them, and new contacts get them right away.
const { chromium } = require('playwright'); const { spawn } = require('node:child_process'), assert = require('node:assert'), crypto = require('node:crypto');
const PORT = 4395, SITE = 'http://localhost:' + PORT, step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true }), wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); const b = await chromium.launch({ channel: 'chromium' }), errors = [];
  const ec = crypto.createECDH('prime256v1'), keys = { p256dh: ec.generateKeys().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') };
  const guest = async alerts => { const x = await b.newContext(); if (alerts) await x.grantPermissions(['notifications'], { origin: SITE }); const p = await x.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(({ keys, alerts }) => { if (alerts && !localStorage.alertsAsked) { localStorage.alerts = 'on'; localStorage.alertsAsked = '1'; } let now = null; PushManager.prototype.getSubscription = async () => now; PushManager.prototype.subscribe = async () => now = { endpoint: 'https://fcm.googleapis.com/fcm/send/x' + Date.now(), toJSON() { return { endpoint: this.endpoint, keys }; }, unsubscribe: async () => { now = null; return true; } }; }, { keys, alerts });
    await p.goto(SITE + '/app/'); await btn(p, 'Try it as a guest').click(); await btn(p, 'Share my code').click(); p.code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close').click(); return p; };
  const start = async (p, to) => { await btn(p, 'New conversation').click(); await p.getByLabel('Contact code or invite link').fill(to.code); await btn(p, 'Start chat').click(); await say(p, 'hello'); }, say = async (p, t) => { await p.getByLabel('Message', { exact: true }).fill(t); await btn(p, 'Send').click(); await p.locator('.msg.mine').last().locator('.meta', { hasText: /Sent|Read/ }).waitFor(); }, count = async () => (await (await fetch(SITE + '/push-log')).json()).length;
  try {
    const [c, a, d] = await Promise.all([guest(true), guest(), guest()]);
    await start(c, a); await c.getByText('even when SendBloc is closed?').waitFor(); await btn(c, 'Turn on').click(); await c.getByText('Alerts are on').waitFor(); assert.equal(await c.getByText('even when SendBloc is closed?').count(), 0); step('someone with the older alerts is asked');
    await a.locator('.conv').click(); await btn(a, 'Accept').click(); await wait(800); await say(a, 'one'); await wait(500); assert.equal(await count(), 1); step('and then gets them');
    await start(c, d); await d.locator('.conv').click(); await btn(d, 'Accept').click(); await wait(800); await say(d, 'two'); await wait(500); assert.equal(await count(), 2); step('a chat started later gets them right away');
    assert.deepEqual(errors, []); console.log('ALERTS PASSED');
  } catch (e) { console.log('ALERTS FAILED', e.stack.slice(0, 900), errors); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();
