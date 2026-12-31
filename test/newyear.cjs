// The New Year greeting: only around New Year, once closed it stays closed, and nothing is sent.
const { lab, wait } = require('./bench.cjs'), { devices } = require('playwright'), assert = require('assert'), step = s => console.log('ok ', s), { defaultBrowserType, ...phone } = devices['Pixel 7'];
(async () => {
  const L = await lab(4850); try {
    const at = async (when, o = phone) => { const x = await L.b.newContext({ ...o, timezoneId: 'America/New_York' }), p = L.watch(await x.newPage()); await p.clock.setFixedTime(new Date(when)); await p.goto(L.SITE + '/app/'); await p.getByRole('button', { name: 'Try it as a guest', exact: true }).click(); await p.getByRole('button', { name: 'Share my code' }).waitFor(); return p; }, note = p => p.getByRole('note', { name: 'New Year greeting' });
    const days = [['2026-12-30T23:59:00-05:00', 0], ['2026-12-31T00:01:00-05:00', 2027], ['2027-01-04T23:59:00-05:00', 2027], ['2027-01-05T00:01:00-05:00', 0], ['2027-12-31T12:00:00-05:00', 2028], ['2027-07-01T12:00:00-04:00', 0]];
    await Promise.all(days.map(async ([when, y]) => { const p = await at(when); assert.equal(await note(p).count(), y ? 1 : 0, when); if (y) assert((await note(p).textContent()).includes(`private ${y}.`)); await p.context().close(); })); step('it shows from December 31 to January 4, in local time');
    const p = await at('2027-01-01T09:00:00-05:00'), w = await at('2027-01-01T09:00:00-05:00', { viewport: { width: 1100, height: 760 } }); if (process.env.SHOTS) { await wait(300); await p.screenshot({ path: process.env.SHOTS + '/ny-phone.png' }); await w.screenshot({ path: process.env.SHOTS + '/ny-wide.png' }); }
    await p.setViewportSize({ width: 280, height: 480 }); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); const sent = L.relays[0].stats.ev; await p.getByRole('button', { name: 'Hide greeting' }).click(); await note(p).waitFor({ state: 'detached' }); await wait(500); assert.equal(L.relays[0].stats.ev, sent); await p.reload(); await p.getByRole('button', { name: 'Share my code' }).waitFor(); assert.equal(await note(p).count(), 0); step('closing it lasts, and sends nothing');
    assert.deepEqual(L.errors, []); console.log('NEW YEAR PASSED');
  } catch (e) { console.log('NEW YEAR FAILED', e.stack.slice(0, 1200), L.errors); process.exitCode = 1; } finally { await L.end(); }
})();
