// Files sent with a link, from both sides. These relays never delete anything, which is the worst case.
const { chromium, devices } = require('playwright'); const { spawn } = require('node:child_process'), assert = require('node:assert'), fs = require('node:fs'), crypto = require('node:crypto');
const PORT = 4490, SITE = 'http://localhost:' + PORT, step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true }), wait = ms => new Promise(r => setTimeout(r, ms));
const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }), close = p => btn(p, 'Close').click();
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); const b = await chromium.launch(), errors = [];
  const page = async (o, hash = '') => { const x = await b.newContext({ acceptDownloads: true, ...o }), p = await x.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept()); await p.addInitScript(() => { navigator.clipboard.writeText = async t => { window.copied = t; }; navigator.canShare = undefined; navigator.share = undefined; }); await p.goto(SITE + '/app/' + hash); return p; };
  const visit = (link, o) => page(o, link.slice(link.indexOf('#'))), log = async () => (await (await fetch(SITE + '/relay-log')).json()).filter(m => m[0] === 'EVENT').map(m => m[1]);
  const list = async p => { await btn(p, 'New conversation').click(); await btn(p, 'Send a file with a link').click(); };
  const make = async (p, name, bytes, set) => { await list(p); await p.getByLabel('Choose a file to drop').setInputFiles({ name, mimeType: 'application/pdf', buffer: bytes }); await set?.(); await btn(p, 'Make the link').click(); await p.locator('.sheet h2', { hasText: 'Your link is ready' }).waitFor(); await btn(p, 'Copy link').click(); return p.evaluate(() => window.copied); };
  const get = async (p, want, phone) => { const wait1 = p.waitForEvent('download'); await btn(p, 'Download').click(); if (phone) await btn(p, 'Save file').click(); const d = await wait1; assert(fs.readFileSync(await d.path()).equals(want)); return d.suggestedFilename(); };
  try {
    const a = await page(devices['iPhone 14']); await btn(a, 'Try it as a guest').click(); await btn(a, 'New conversation').waitFor();
    const big = crypto.randomBytes(200000), small = Buffer.from('PLAINTEXTMARKER contract');
    // One download, with a message
    const l1 = await make(a, 'Contract.pdf', big, async () => { await a.getByLabel('Message (optional)').fill('Please sign page 3 <b>'); await wait(300); await shot(a, 'd1'); }); assert.match(l1, /\/app\/#drop=[\w-]{59}$/); assert(!/Contract/.test(l1)); await wait(300); await shot(a, 'd2');
    const v = await visit(l1, devices['Pixel 7']); await v.getByText('Please sign page 3 <b>').waitFor(); await wait(200); await shot(v, 'd3'); assert.equal(await get(v, big, true), 'Contract.pdf'); await shot(v, 'd4'); step('a file opens from its link without an account');
    const v2 = await visit(l1); await v2.getByText('has already been downloaded').waitFor(); assert.equal(await btn(v2, 'Download').count(), 0); await shot(v2, 'd5'); step('a link for one download turns the next person away');
    await close(a); await list(a); await a.locator('.who-row', { hasText: 'Contract.pdf' }).filter({ hasText: 'Downloaded, link ended' }).waitFor(); step('the sender sees that it was downloaded, and the link ends');
    let evs = await log(); const wiped = new Set(evs.filter(e => e.kind === 5).flatMap(e => e.tags.filter(t => t[0] === 'e').map(t => t[1]))), pieces = evs.filter(e => e.kind === 1059 && wiped.has(e.id)); assert(pieces.length >= 10); step('the relays are asked to delete it');
    await close(a);
    // Password, any number
    const l2 = await make(a, 'Plan.txt', small, async () => { await a.getByRole('radio', { name: 'Any number' }).check(); await a.getByRole('radio', { name: '1 hour' }).check(); await a.getByLabel('Password (optional)').fill('blue kettle'); }); assert.match(l2, /&p$/);
    const w = await visit(l2); await w.getByLabel('Password').fill('red kettle'); await btn(w, 'Continue').click(); await w.getByText('That password isn’t right.').waitFor(); await shot(w, 'd6'); await w.getByLabel('Password').fill('blue kettle'); await btn(w, 'Continue').click(); assert.equal(await get(w, small), 'Plan.txt');
    const w2 = await visit(l2); await w2.getByLabel('Password').fill('blue kettle'); await btn(w2, 'Continue').click(); await get(w2, small); await btn(a, 'Back').last().click(); await a.locator('.who-row', { hasText: 'Plan.txt' }).filter({ hasText: 'downloaded 2 times' }).waitFor(); await wait(300); await shot(a, 'd7'); step('a password is needed, and more than one person can use the link');
    // Its end is on every piece, in the open for relays
    evs = await log(); const left = evs.filter(e => e.kind === 1059).map(e => +e.tags.find(t => t[0] === 'expiration')[1] - Date.now() / 1000).filter(t => t < 3700); assert(left.length > 0 && left.every(t => t > 3000)); step('the end time is on what relays hold');
    // Without &p, the app must not claim the password isn't needed
    const w3 = await visit(l2.replace('&p', '')); await w3.getByText('This link is damaged').waitFor();
    // Turned off by hand, though these relays keep everything
    const open = await visit(l2); await open.getByLabel('Password').waitFor(); await a.locator('.who-row', { hasText: 'Plan.txt' }).click(); await btn(a, 'Delete now').click(); await a.getByText(/^Deleted/).waitFor(); await wait(800); const w4 = await visit(l2); await w4.getByText('The sender has turned off this link.').waitFor(); step('a deleted link stops working even if relays keep the file');
    await btn(a, 'Remove from this list').click(); await a.locator('.who-row', { hasText: 'Plan.txt' }).waitFor({ state: 'detached' }); await close(a);
    // Time runs out
    const l3 = await make(a, 'Later.txt', small, () => a.getByRole('radio', { name: 'Any number' }).check()); await close(a); const early = await page(); await early.clock.setFixedTime(Date.now() + 25 * 3600000); await early.goto(SITE + '/app/' + l3.slice(l3.indexOf('#'))); await early.reload(); await early.getByText('This link has ended.').waitFor(); step('a link ends on time');
    // Changed links, and a visitor who has an account
    const bad = l3.slice(0, -3) + (l3.endsWith('AAA') ? 'BBB' : 'AAA'), y = await visit(bad); await y.getByText('no longer available').waitFor(); step('a changed link opens nothing');
    const c = await page(); await btn(c, 'Try it as a guest').click(); await btn(c, 'New conversation').waitFor(); await c.evaluate(h => { location.hash = h; }, l3.slice(l3.indexOf('#'))); await c.locator('.sheet').getByText('Later.txt').waitFor(); await get(c, small); assert(!(await c.evaluate(() => location.hash))); await close(c); await btn(c, 'New conversation').click(); await c.getByLabel('Contact code or invite link').fill(l3); await btn(c, 'Start chat').click(); await c.locator('.sheet').getByText('Later.txt').waitFor(); await close(c); step('it also opens inside the app, and from a pasted link');
    // Kept across a restart
    await a.reload(); await btn(a, 'New conversation').waitFor(); await list(a); await a.locator('.who-row', { hasText: 'Later.txt' }).waitFor(); await a.locator('.who-row', { hasText: 'Later.txt' }).click(); await btn(a, 'Copy link').click(); assert.equal(await a.evaluate(() => window.copied), l3); await close(a); step('the list survives a restart');
    // Leaving
    await btn(a, 'Settings').first().click(); await btn(a, 'End guest session and erase chats').click(); await a.getByText('Private messages, wallet to wallet').waitFor(); const z = await visit(l3); await z.getByText('The sender has turned off this link.').waitFor(); step('removing the account turns its links off');
    const raw = JSON.stringify(await log()); for (const x of ['Contract', 'Later.txt', 'PLAINTEXTMARKER', 'sign page']) assert(!raw.includes(x), x); for (const e of await log()) assert(!Buffer.from(e.content, 'base64').includes('PLAINTEXTMARKER')); step('relays see no names or contents');
    assert.deepEqual(errors, []); console.log('DROPS PASSED');
  } catch (e) { console.error(e); console.error(errors); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();
