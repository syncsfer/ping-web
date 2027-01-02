// Someone with many chats can write and go back right after opening the app, without the screen freezing.
const { lab, wait } = require('./bench.cjs'), assert = require('assert'); const PORT = +process.env.PORT || 5780;
(async () => {
  const L = await lab(PORT, { relays: 15, src: process.env.SRC }), o = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, [a, c] = await Promise.all([L.guest(o), L.guest(o)]); await L.pair(a, c);
  await a.evaluate(async () => { const x = __sb.chat; for (let i = 0; i < 60; i++) { const k = __sb.C.identity(__sb.C.newPhrase()).pub; x.convs[k] = { name: 'P' + i, state: 'ok', unread: 0 }; x.listening[k] = 1; } await x.save(); });
  const cdp = await a.context().newCDPSession(a); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await a.addInitScript(() => { window.long = []; new PerformanceObserver(l => l.getEntries().forEach(e => long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] }); });
  await a.reload(); await a.waitForFunction(() => window.__sb?.chat?.pool); const ready = await a.evaluate(() => performance.now());
  await a.evaluate(async p => { __sb.go(p); document.getElementById('text').value = 'first'; document.getElementById('text').dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r)); document.querySelector('.compose [type=submit], .compose .send').click(); await new Promise(r => setTimeout(r, 50)); document.querySelector('.chat .back').click(); }, c.pub);
  await c.waitForFunction(() => Object.values(__sb.chat.msgs).flat().some(m => m.text === 'first')); await wait(3000);
  const worst = Math.max(0, ...(await a.evaluate(t => long.filter(([s]) => s >= t).map(x => x[1]), ready))); console.log('    longest freeze', worst, 'ms'); assert(worst < 250, 'the screen froze'); assert.equal(await a.evaluate(() => __sb.view), null); console.log('ok  writing and going back right after opening doesn’t freeze');
  await c.evaluate(p => __sb.chat.send(p, 'answer'), a.pub); await a.waitForFunction(() => Object.values(__sb.chat.msgs).flat().some(m => m.text === 'answer')); assert.equal(await a.evaluate(() => __sb.chat.pool.relays.filter(r => r.mine && r.up && !r.pages.size).length), 0); console.log('ok  and every relay is still listened to');
  assert.deepEqual(L.errors, []); await L.end(); console.log('SMOOTH PASSED'); process.exit();
})().catch(e => { console.error(e.message); process.exit(1); });
