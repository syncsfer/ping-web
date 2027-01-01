// An installed app that is never closed, as on an iPad, still gets new versions.
const assert = require('node:assert'), fs = require('fs'), { spawn } = require('child_process'), { chromium } = require('playwright');
const PORT = 4360, DIR = `dist/test-web${PORT}/app`, step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true });
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); const b = await chromium.launch(), errors = [];
  let now = fs.readFileSync(DIR + '/sw.js', 'utf8').match(/sendbloc-([0-9a-f]{10})/)[1];
  const release = v => { for (const f of ['app.js', 'sw.js']) fs.writeFileSync(`${DIR}/${f}`, fs.readFileSync(`${DIR}/${f}`, 'utf8').replaceAll(now, v)); now = v; };
  // iPadOS pauses the app and carries on with the same page later
  const away = p => p.evaluate(() => { const real = globalThis.__now ||= Date.now.bind(Date); globalThis.__skip = (globalThis.__skip || 0) + 120000; Date.now = () => real() + globalThis.__skip; Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); globalThis.__same = 1; }), back = p => p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  const same = p => p.evaluate(() => !!globalThis.__same), shows = async (p, v) => { await btn(p, 'Settings').click(); await p.getByText('Version ' + v.slice(0, 6)).waitFor(); await btn(p, 'Chats').click(); }, offer = p => p.getByText('A new version of SendBloc is ready.');
  try {
    const p = await (await b.newContext({ viewport: { width: 820, height: 1180 } })).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message));
    await p.goto(`http://localhost:${PORT}/app/`); await btn(p, 'Try it as a guest').click(); await btn(p, 'New conversation').waitFor(); await shows(p, now); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(800);
    await away(p); await back(p); await p.waitForTimeout(1500); assert.equal(await same(p), true); assert.equal(await offer(p).count(), 0); step('nothing happens when it’s up to date');
    await away(p); release('a1a1a1a1a1'); await back(p); await p.waitForFunction(() => !globalThis.__same && document.querySelector('.tabs')); await shows(p, now); assert.equal(await offer(p).count(), 0); step('coming back to it starts the new version, still signed in');
    await btn(p, 'New conversation').click(); await btn(p, 'Close').click(); await away(p); release('a2a2a2a2a2'); await back(p); await p.waitForFunction(() => !globalThis.__same && document.querySelector('.tabs')); await shows(p, now); step('also after a window was opened and closed');
    // Something half done is never interrupted
    await away(p); release('b2b2b2b2b2'); await p.evaluate(() => { const i = document.createElement('input'); i.id = 'half'; i.value = 'half done'; document.body.append(i); }); await back(p); await offer(p).waitFor(); assert.equal(await same(p), true); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/upd.png' }); await p.evaluate(() => document.getElementById('half').remove());
    await p.getByRole('button', { name: 'Update', exact: true }).click(); await p.waitForFunction(() => !globalThis.__same && document.querySelector('.tabs')); await shows(p, now); step('when something is half done, it offers the update instead');
    await btn(p, 'Settings').click(); await btn(p, 'Check for updates').click(); await p.getByText('You have the newest version').waitFor(); release('c3c3c3c3c3'); await btn(p, 'Check for updates').click(); await btn(p, 'Update SendBloc').click(); await p.waitForFunction(() => document.querySelector('.tabs')); await p.waitForTimeout(800); await shows(p, now); step('Settings shows the version and can check');
    // A site that always names a version we can't get doesn't send it round in circles
    await away(p); fs.writeFileSync(DIR + '/sw.js', fs.readFileSync(DIR + '/sw.js', 'utf8').replaceAll(now, 'd4d4d4d4d4')); let loads = 0; p.on('load', () => loads++); await back(p); await p.waitForTimeout(6000); await away(p); await back(p); await offer(p).waitFor(); await p.waitForTimeout(2500); assert.equal(loads, 1); step('it can’t get stuck restarting');
    // Someone writing down their words is left alone
    const q = await (await b.newContext()).newPage(); q.setDefaultTimeout(15000); await q.goto(`http://localhost:${PORT}/app/`); await btn(q, 'Create a new wallet').click(); await q.locator('.phrase li').nth(11).waitFor(); await q.waitForTimeout(3000); const words = await q.locator('.phrase li').allTextContents(); await away(q); await back(q); await q.waitForTimeout(4000); assert.equal(await same(q), true); assert.deepEqual(await q.locator('.phrase li').allTextContents(), words); step('the 12 words stay on the screen');
    assert.deepEqual(errors, []); console.log('UPDATE PASSED');
  } catch (e) { console.log('UPDATE FAILED', e.stack.slice(0, 800), errors); process.exitCode = 1; } finally { await b.close(); srv.kill(); process.exit(); }
})();
