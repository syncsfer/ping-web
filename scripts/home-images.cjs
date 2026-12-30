// Pictures of the real app for the homepage, with made-up people. Usage: NODE_PATH=$(npm root -g) node scripts/home-images.cjs <folder for the PNGs>
const { chromium, devices } = require('playwright'); const { spawn } = require('node:child_process');
const PORT = 3990, OUT = process.argv[2] || '.', btn = (p, n) => p.getByRole('button', { name: n, exact: true }), wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); const b = await chromium.launch();
  try {
    const open = async bloc => {
      const c = await b.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, timezoneId: 'America/New_York', locale: 'en-US' }), p = await c.newPage(); p.setDefaultTimeout(12000); await p.clock.install({ time: new Date('2026-06-12T09:33:00-04:00') });
      await p.addInitScript(() => { for (const k of ['alertsAsked', 'closedAsked', 'quickAsked', 'offered', 'told']) localStorage[k] = 1; }); await p.goto(`http://localhost:${PORT}/app/`);
      if (bloc === 'Bloc') { await btn(p, 'Create a new wallet').click(); const w = await p.locator('.phrase li').allTextContents(); await btn(p, 'I saved them').click(); for (const i of [2, 6, 10]) await p.getByLabel(`Word ${i + 1}`, { exact: true }).fill(w[i]); await btn(p, 'Finish').click(); } else await btn(p, 'Try it as a guest').click();
      await btn(p, 'New conversation').waitFor(); await btn(p, 'Settings').click(); await btn(p, 'Edit profile').click(); await btn(p, 'SendBloc ' + bloc).click(); await wait(300); await btn(p, 'Close').click(); await btn(p, 'Chats').click();
      await btn(p, 'My QR code').click(); p.code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close').click(); return p;
    };
    const [me, maya, leo, nora] = await Promise.all(['Bloc', 'Fox', 'Robot', 'Cat'].map(open));
    const say = async (p, t) => { await p.getByLabel('Message', { exact: true }).fill(t); await btn(p, 'Send').click(); }, sees = (p, t) => p.locator('.msg p', { hasText: t }).waitFor(), back = p => btn(p, 'Back').click(), later = async s => { for (const p of [me, maya, leo, nora]) await p.clock.fastForward(s * 1000); await wait(300); };
    const meet = async (p, name, hi, answer) => { await btn(me, 'New conversation').click(); await me.getByLabel('Contact code or invite link').fill(p.code); await me.getByLabel(/^Name/).fill(name); await btn(me, 'Start chat').click(); await say(me, hi); await p.locator('.conv').click(); await btn(p, 'Accept').click(); await say(p, answer); await sees(me, answer); await back(me); await later(60); };
    await meet(nora, 'Nora', 'Did the contract arrive?', 'Yes, signed and sent back'); await meet(leo, 'Leo', 'Can you drive on Saturday?', 'Sure, I have room for three'); await meet(maya, 'Maya', 'Coffee tomorrow?', 'Love to');
    await btn(me, 'New conversation').click(); await btn(me, 'New group').click(); await me.getByLabel('Group name').fill('Weekend trip'); for (const x of await me.locator('.pick input').all()) await x.check(); await btn(me, 'Create group').click(); await say(me, 'Who’s in for the 20th?'); await back(me);
    await back(leo); await leo.locator('.conv', { hasText: 'Weekend trip' }).click(); await say(leo, 'Me! I’ll bring the tent'); await me.locator('.conv', { hasText: 'bring the tent' }).waitFor(); await later(60);
    await say(maya, 'I found a great place by the river'); await me.locator('.conv', { hasText: 'by the river' }).waitFor(); await wait(800);
    const snap = async n => { await me.addStyleTag({ content: '.side header{padding-top:50px!important}#toast{display:none!important}*{animation:none!important}' }); await wait(500); await me.screenshot({ path: `${OUT}/app-${n}.png` }); }; await snap('chats');
    const event = async (name, date, time, whose) => { await btn(me, 'New event').first().click(); await me.getByLabel('Name').fill(name); await me.getByLabel('Date').fill(date); await me.getByLabel('Time (optional)').fill(time); if (whose) await me.getByLabel('Who’s it for?').selectOption({ label: whose }); await btn(me, 'Create event').click(); await wait(500); if (await btn(me, 'Close').count()) await btn(me, 'Close').click(); };
    await btn(me, 'Calendar').click(); await event('Dentist', '2026-06-16', '09:30'); await event('Weekend trip', '2026-06-20', '09:00', 'Everyone in Weekend trip'); await event('Lunch with Nora', '2026-06-25', '12:30', 'Everyone in my chat with Nora');
    await snap('calendar');
    await btn(me, 'Settings').click(); await btn(me, 'Edit profile').click(); await me.getByLabel(/^Username/).fill('alex'); await btn(me, 'Save username').click(); await me.locator('.sheet .code', { hasText: 'alex.' }).waitFor(); await btn(me, 'Close').click();
    await btn(me, 'Appearance').click(); await me.getByRole('radio', { name: 'Dark' }).check(); await btn(me, 'Close').click(); await snap('settings'); console.log('done');
  } catch (e) { console.log('FAILED', e.message.slice(0, 600)); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();
