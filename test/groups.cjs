// Group admins, member changes, leaving, handover and invite links. The rules are checked first, then the real app.
const { chromium, devices } = require('playwright'); const { spawn } = require('node:child_process'); const assert = require('node:assert'); const { pathToFileURL } = require('node:url');
const PORT = 4070, SITE = 'http://localhost:' + PORT, step = s => console.log('ok  ' + s), btn = (p, n) => p.getByRole('button', { name: n, exact: true });
const say = async (p, t) => { await p.getByLabel('Message', { exact: true }).fill(t); await btn(p, 'Send').click(); }, sees = (p, t) => p.locator('.msg p', { hasText: t }).waitFor(), notes = (p, t) => p.locator('.notice', { hasText: t }).first().waitFor();
const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }), info = p => p.locator('.chat header button').last().click(), chat = (p, t) => p.locator('.conv', { hasText: t }).click();
async function rules() {
  const C = await import(pathToFileURL(process.cwd() + '/src/app/crypto.js')), [a, b, c, x] = await Promise.all([0, 1, 2, 3].map(() => C.identity(C.newPhrase())));
  const g = C.newGroup(a, 'Team', [b.pub, c.pub]), wire = v => C.readGroup(JSON.parse(JSON.stringify(C.packGroup(v)))), next = (me, o) => C.signGroup(me, { ...g, v: 2, ...o });
  assert.deepEqual(wire(g), g); assert(C.newerGroup(g, next(a, { name: 'New' })));
  assert(!wire(next(b, { name: 'Hijack' })) && !wire({ ...g, name: 'Edited' }) && !wire({ ...g, c: x.pub }) && !wire(C.signGroup(x, { ...g, c: x.pub })) && !wire(next(a, { members: [a.pub, a.pub, b.pub] })));
  const h = [C.handOver(a, g, b.pub)], after = next(b, { h, members: [b.pub, c.pub], w: [1, 1] });
  assert(wire(after) && C.adminOf(after) === b.pub && C.newerGroup(g, after) && !C.newerGroup(after, next(a, { v: 99 })));
  assert(!wire(next(b, { h: [C.handOver(b, g, b.pub)] })) && !wire(next(c, { h })));
  const many = C.newGroup(a, 'n'.repeat(60), await Promise.all(Array.from({ length: 19 }, async () => (await C.identity(C.newPhrase())).pub))); assert(wire(many)); assert(!wire(C.signGroup(a, { ...many, members: [...many.members, b.pub], w: [...many.w, 1] })));
  const l = C.parseJoin('https://x/app/#' + C.joinLink(a, { ...g, name: 'Fun & (games) é' })); assert(l.admin === a.pub && l.id === g.id && l.k === C.joinKey(a, g) && l.name === 'Fun & (games) é' && l.k !== C.joinKey(a, { ...g, j: 2 }));
  step('only the admin’s signature can change a group, handovers can’t be forged, and 20 is the limit');
}
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); let b; const errors = [];
  try {
    await Promise.all([rules(), new Promise(r => srv.stdout.once('data', r))]); b = await chromium.launch();
    const page = async (hash = '', o = {}) => { const p = await (await b.newContext(o)).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(SITE + '/app/' + hash); return p; };
    const guest = async o => { const p = await page('', o); await btn(p, 'Try it as a guest').click(); await btn(p, 'Share my code').click(); p.code = await p.locator('.sheet .addr').textContent(); await btn(p, 'Close').click(); return p; };
    const name = async (p, u) => { await btn(p, 'Settings').click(); await btn(p, 'Edit profile').first().click(); await p.getByLabel(/^Username/).fill(u); await btn(p, 'Save username').click(); await btn(p, 'Close').click(); await btn(p, 'Chats').click(); };
    const add = async (p, code, n) => { await btn(p, 'New conversation').click(); await p.getByLabel('Contact code or invite link').fill(code); await p.getByLabel(/^Name/).first().fill(n); await btn(p, 'Start chat').click(); await p.getByLabel('Message', { exact: true }).waitFor(); if (await btn(p, 'Back').isVisible()) await btn(p, 'Back').click(); };
    const [al, bo, ca] = await Promise.all([guest(), guest(), guest()]);
    await add(al, bo.code, 'Bob'); await add(al, ca.code, 'Cat'); await Promise.all([add(bo, al.code, 'Alice'), add(ca, al.code, 'Alice')]);
    await btn(al, 'New conversation').click(); await btn(al, 'New group').click(); await al.getByLabel('Group name').fill('Team'); for (const c of await al.locator('.pick input').all()) await c.check(); await btn(al, 'Create group').click();
    await Promise.all([bo, ca].map(p => chat(p, 'Team'))); await Promise.all([bo, ca].map(p => sees(p, 'Created the group')));

    await info(al); await al.getByLabel('Group name').fill('Core team'); await btn(al, 'Rename group').click(); await Promise.all([bo, ca].map(p => notes(p, 'now called “Core team”'))); await al.locator('.sheet h2', { hasText: 'Core team' }).waitFor(); step('renaming reaches everyone');
    await info(bo); await bo.getByText('Only the admin, Alice').waitFor(); assert.equal(await btn(bo, 'Rename group').count() + await bo.getByRole('button', { name: /^Remove/ }).count(), 0); await btn(bo, 'Close').click(); step('members who aren’t the admin can’t change it');

    await shot(al, 'gr1'); await btn(al, 'Invite with a link').click(); await al.locator('.sheet canvas').waitFor(); await shot(al, 'gr2');
    const link = async p => { await p.evaluate(() => { navigator.clipboard.writeText = async t => { window.copied = t; }; }); await btn(p, 'Copy link').click(); return p.evaluate(() => window.copied); };
    const url = await link(al), hash = url.slice(url.indexOf('#')); assert(hash.startsWith('#join=') && hash.endsWith('&n=Core%20team')); await btn(al, 'Close').click();
    const da = await page(hash, devices['iPhone 14']); await da.getByText('You’re invited to “Core team”').waitFor(); await shot(da, 'gr3'); await btn(da, 'Join as a guest').click(); await notes(da, 'You joined'); await say(da, 'Dan is here'); await Promise.all([al, bo, ca].map(p => sees(p, 'Dan is here'))); await say(bo, 'Hi Dan'); await sees(da, 'Hi Dan'); step('a guest joins from the link, and everyone can talk');

    await al.goto('about:blank'); const ev = await page(hash); await btn(ev, 'Join as a guest').click(); await ev.getByText('Asking to join').waitFor(); await ev.waitForTimeout(800); assert.equal(await ev.getByLabel('Message', { exact: true }).count(), 0); await shot(ev, 'gr4'); await al.goto(SITE + '/app/'); await notes(ev, 'You joined'); await chat(al, 'Core team'); step('someone who joins while the admin is away is let in when they return');

    await info(al); await btn(al, 'Remove Cat').click(); await notes(ca, 'You were removed'); await ca.getByText('no longer in this group').waitFor(); await btn(al, 'Close').click(); await notes(bo, 'removed'); await say(al, 'Secret after Cat'); await sees(bo, 'Secret after Cat'); await sees(da, 'Secret after Cat'); await ca.waitForTimeout(600); assert.equal(await ca.getByText('Secret after Cat').count(), 0); step('a removed person stops getting messages');
    await ca.evaluate(h => { location.hash = h; }, hash); await btn(ca, 'Join group').click(); await ca.getByText('This link no longer works').waitFor(); step('and can’t get back in with the old link');
    await info(al); await al.locator('.sheet .pick input').first().check(); await btn(al, 'Add to group').click(); await notes(ca, 'You joined'); await btn(al, 'Close').click(); await say(ca, 'Cat is back'); await sees(bo, 'Cat is back'); step('the admin can add them back');

    await info(da); await btn(da, 'Leave group').click(); await notes(bo, 'left'); await info(al); await al.waitForFunction(() => document.querySelectorAll('.sheet .members li').length === 4 || (document.querySelector('.sheet').innerText, false)); await btn(al, 'Close').click(); assert.equal(await da.locator('.conv').count(), 0); await say(bo, 'After Dan'); await sees(ca, 'After Dan'); await da.reload(); await btn(da, 'Add someone').waitFor(); assert.equal(await da.locator('.conv').count(), 0); step('leaving tells the others and stays left after reopening');

    await info(al); await btn(al, 'Leave group').click(); await notes(bo, 'You’re now the admin'); await notes(ca, 'is now the admin'); await info(bo); await btn(bo, 'Invite with a link').click(); const url2 = await link(bo); await btn(bo, 'Close').click(); assert.notEqual(url2, url);
    await btn(al, 'New conversation').click(); await al.getByLabel('Contact code or invite link').fill(url2); await btn(al, 'Start chat').click(); await btn(al, 'Join group').click(); await notes(al, 'You joined'); await say(al, 'Alice again'); await sees(bo, 'Alice again'); await sees(ca, 'Alice again'); step('when the admin leaves, someone else takes over, and their link works');

    const second = async p => { await btn(p, 'Settings').click(); await btn(p, 'Sign-in and 12 words').click(); await btn(p, 'Show my 12 words').click(); await p.locator('.sheet .phrase li').nth(11).waitFor(); const w = await p.locator('.sheet .phrase li').allTextContents(); await btn(p, 'Close').click(); await btn(p, 'Chats').click(); const n = await page(); await btn(n, 'I already have a wallet').click(); await n.getByLabel('Recovery phrase').fill(w.join(' ')); await btn(n, 'Log in').click(); await btn(n, 'New conversation').waitFor(); return n; };
    const [bo2, da2, al2] = await Promise.all([second(bo), second(da), second(al)]); await chat(bo2, 'Core team'); await sees(bo2, 'Alice again'); await bo2.waitForTimeout(2500); await info(bo2); await btn(bo2, 'Rename group').waitFor(); assert.equal(await bo2.locator('.sheet .members li').count(), 4); await da2.locator('.conv', { hasText: 'Core team' }).waitFor({ state: 'detached' }); await bo2.getByLabel('Group name').fill('From new phone'); await btn(bo2, 'Rename group').click(); await Promise.all([al, bo, ca].map(p => notes(p, 'From new phone'))); await chat(al2, 'From new phone'); await say(al2, 'Alice on a tablet'); await sees(ca, 'Alice on a tablet'); assert.equal(await btn(al2, 'Accept').count(), 0); step('a new device rebuilds the group, its admin, who left and who came back');
    const so = await guest(); await btn(so, 'New conversation').click(); await btn(so, 'New group').click(); await so.getByLabel('Group name').fill('Solo start'); await btn(so, 'Create group').click(); await so.getByText('1 member', { exact: true }).waitFor(); await info(so); await btn(so, 'Invite with a link').click(); const u3 = await link(so); await btn(so, 'Reset link').click(); await so.getByText('New link made').waitFor(); const u4 = await link(so); assert.notEqual(u3, u4); await btn(so, 'Close').click();
    const [o3, o4] = await Promise.all([page(u3.slice(u3.indexOf('#'))), page(u4.slice(u4.indexOf('#')))]); await Promise.all([o3, o4].map(p => btn(p, 'Join as a guest').click())); await o3.getByText('This link no longer works').waitFor(); await notes(o4, 'You joined'); step('a group can start empty and fill up by link, and a reset link stops working');

    const log = JSON.stringify(await (await fetch(SITE + '/relay-log')).json()); { const clear = log.replace(/"content":"([A-Za-z0-9+\/=]*)"/g, (_, c) => Buffer.from(c, 'base64').toString('latin1')); for (const x of ['Core team', 'join', 'leave']) assert(!clear.includes(x)); } step('relays can’t see group names, joins or departures');
    assert.deepEqual(errors, []); console.log('GROUPS PASSED');
  } catch (e) { console.log('GROUPS FAILED', e.stack.slice(0, 1200), errors); if (b) { let i = 0; for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${process.env.SHOTS || '/tmp'}/fail${i++}.png` }).catch(() => {}); } process.exitCode = 1; } finally { await b?.close(); srv.kill(); }
})();
