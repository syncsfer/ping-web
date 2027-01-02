// Cashing out test money to another network, in the app itself
const ARC = 5630; process.env.ARC = 'ws://localhost:' + ARC; process.env.CIRCLE = 'http://localhost:' + (ARC + 1);
const assert = require('node:assert'), { lab, wait } = require('./bench.cjs');
const step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true });
(async () => {
  const net = await require('./arc.cjs')(ARC, 5042002), circle = await require('./circle.cjs')(ARC + 1, net);
  const L = await lab(5632, { relays: 2 }), watch = L.watch; L.watch = p => { watch(p); p.setDefaultTimeout(15000); return p; };
  const shot = async (p, n) => process.env.SHOTS && await wait(600).then(() => p.screenshot({ path: `${process.env.SHOTS}/${n}.png` })), wallet = '0x' + 'ab12'.repeat(10);
  try {
    const a = await L.guest({ viewport: { width: 390, height: 800 } }); await L.boot(a); assert.equal(circle.asked.length, 0);
    await a.evaluate(() => { location.hash = '#test-payments'; }); await a.getByText('Get test money').waitFor(); const A = await a.evaluate(() => __sb.chat.me.pay.address); net.money[A] = 20n * 10n ** 18n;
    await wait(500); assert.equal(circle.asked.length, 0); step('Circle isn’t contacted until something is cashed out');
    const open = async (to, n) => { await btn(a, 'Cash out to another network').click(); await a.getByLabel('Address of your wallet').fill(to); await a.getByLabel('Amount in dollars').pressSequentially(n); await btn(a, 'Continue').click(); };
    await open('0x1234', '500'); await a.getByText('That address isn’t right').waitFor(); await a.getByLabel('Address of your wallet').fill(wallet); circle.down = true; await btn(a, 'Continue').click(); await a.getByText('isn’t answering').waitFor(); circle.down = false; await shot(a, 'cash1');
    await btn(a, 'Continue').click(); await a.getByText('Cash out $5.00?').waitFor(); await a.getByText('Your wallet on Base').waitFor(); await a.getByText('about $4.94').waitFor(); await shot(a, 'cash2'); assert.equal(net.burns.length, 0); step('the fee and what arrives are shown first, and nothing moves before a yes');
    await btn(a, 'Send $5.00').click(); await a.getByText('On its way to Base').waitFor(); assert.equal(net.burns.length, 1); assert.equal(net.burns[0].to, wallet); assert.equal(net.burns[0].domain, 6);
    await a.evaluate(() => { location.hash = ''; location.hash = '#test-payments'; }); await a.getByText('On its way…').waitFor(); await shot(a, 'cash3'); circle.ready = true; await a.getByText('Arrived: $4.94').waitFor(); await a.getByText('Arrived: $4.94').scrollIntoViewIfNeeded(); await shot(a, 'cash4'); assert.equal(await a.locator('.sheet .plan-row').getAttribute('href'), 'https://sepolia.basescan.org/tx/0x' + 'fe'.repeat(32)); step('it’s followed until it arrives, with a link to see it there');
    await a.evaluate(() => { location.hash = ''; }); await a.reload(); await L.boot(a); await a.evaluate(() => { location.hash = '#test-payments'; }); await a.getByText('Arrived: $4.94').waitFor(); step('and is still listed after a restart');
    assert.deepEqual(L.errors.filter(x => !/503/.test(x)), []); console.log('CASH APP PASSED');
  } catch (e) { console.log('CASH APP FAILED', e.stack.slice(0, 1200), L.errors); await Promise.all(L.b.contexts().flatMap(c => c.pages()).map((p, i) => shot(p, 'cashfail' + i))); process.exitCode = 1; } finally { await L.b.close(); process.exit(); }
})();
