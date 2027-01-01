// What someone has typed, recorded or started isn't lost or sent twice by accident, and nothing in a message can mislead them.
const assert = require('assert'), { lab, wait } = require('./bench.cjs'); const PORT = +process.env.PORT || 6600;
const btn = (p, name) => p.getByRole('button', { name, exact: true }), box = p => p.getByLabel('Message', { exact: true }), menu = async (p, text) => { await p.locator('.msg', { hasText: text }).last().getByRole('button', { name: 'Message options' }).click(); };
let bad = 0; const step = async (name, f) => { try { await f(); console.log('ok  ' + name); } catch (e) { bad++; console.log('BAD ' + name + '\n    ' + e.message.split('\n').slice(0, 8).join(' ')); } };
(async () => {
  const L = await lab(PORT, { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }), o = { viewport: { width: 1100, height: 760 }, permissions: ['microphone', 'camera'] };
  const a = await L.guest(o), c = await L.guest(o); await L.pair(a, c); for (const p of [a, c]) p.setDefaultTimeout(6000);
  const clean = async () => { await a.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await a.evaluate(p => __sb.go(p), c.pub); await box(a).fill(''); };
  await step('editing a message keeps what was half written', async () => {
    await box(a).fill('first version'); await btn(a, 'Send').click(); await box(a).fill('half written'); await menu(a, 'first version'); await btn(a, 'Edit').click(); assert.equal(await box(a).inputValue(), 'first version');
    await box(a).fill('second version'); await btn(a, 'Send').click(); await a.getByText('Edited').waitFor(); assert.equal(await box(a).inputValue(), 'half written');
    await menu(a, 'second version'); await btn(a, 'Edit').click(); await box(a).fill('never mind'); await wait(600); await a.locator('.replying').getByRole('button', { name: 'Cancel' }).click(); assert.equal(await box(a).inputValue(), 'half written');
    await menu(a, 'second version'); await btn(a, 'Edit').click(); await box(a).fill('never mind'); await wait(600); await a.evaluate(() => __sb.go(null)); await a.evaluate(p => __sb.go(p), c.pub); assert.equal(await box(a).inputValue(), 'half written');
    await wait(600); await a.reload(); await L.boot(a); await a.evaluate(p => __sb.go(p), c.pub); assert.equal(await box(a).inputValue(), 'half written'); });
  await clean();
  await step('an edit that fails isn’t sent as a new message', async () => {
    await box(a).fill('too old'); await btn(a, 'Send').click(); await menu(a, 'too old'); await btn(a, 'Edit').click(); await a.evaluate(p => { __sb.chat.msgs[p].at(-1).ts -= 864e5; }, c.pub); await box(a).fill('changed'); const n = (await L.texts(a, c.pub)).length;
    await btn(a, 'Send').click(); await wait(200); await btn(a, 'Send').click(); await wait(300); assert.equal((await L.texts(a, c.pub)).length, n); assert.equal(await box(a).inputValue(), 'changed'); });
  await clean();
  await step('what’s typed in a checklist survives ticking an item and changes by others', async () => {
    await btn(a, 'Add to this chat').click(); await btn(a, 'Checklist').click(); await a.getByLabel('Name').fill('Trip'); await a.getByLabel('Items').fill('Tent\nRope'); await btn(a, 'Create checklist').click(); await btn(a, 'Add items').or(btn(a, 'Show all 2')).first().click();
    await a.locator('#entry').fill('Lamp'); await a.locator('dialog .todo', { hasText: 'Tent' }).click(); await a.locator('dialog .todo.done').waitFor(); assert.equal(await a.locator('#entry').inputValue(), 'Lamp'); });
  await clean();
  await step('a username typed before choosing a picture stays', async () => {
    await btn(a, 'Settings').click(); await btn(a, 'Edit profile').click(); await a.getByLabel('Username').fill('maya'); await btn(a, 'Fox').click(); await a.locator('dialog img.avatar.big[src^="data:image/jpeg"]').waitFor(); await wait(500); assert.equal(await a.getByLabel('Username').inputValue(), 'maya'); });
  await clean(); await btn(a, 'Chats').click();
  await step('selecting text past the edge of a window doesn’t close it', async () => {
    await btn(a, 'New conversation').click(); const f = a.getByLabel('Contact code or invite link'); await f.fill('someone'); const r = await f.boundingBox(); await a.mouse.move(r.x + 60, r.y + 20); await a.mouse.down(); await a.mouse.move(20, r.y + 20, { steps: 4 }); await a.mouse.up(); await wait(200);
    assert.equal(await a.locator('dialog[open]').count(), 1); await a.mouse.click(20, 300); await wait(200); assert.equal(await a.locator('dialog[open]').count(), 0); });
  await clean();
  await step('the send button of a voice message sends it once', async () => {
    await btn(a, 'Record a voice message').click(); await btn(a, 'Send voice message').waitFor(); await wait(1200); const n = (await L.texts(a, c.pub)).length; await a.evaluate(() => { const b = document.querySelector('.recording .send'); b.click(); b.click(); }); await wait(1500); assert.equal((await L.texts(a, c.pub)).length, n + 1); });
  await clean();
  await step('the microphone goes off when the chat can’t be written in any more', async () => {
    await a.evaluate(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async o => globalThis.__mic = await g(o); });
    await btn(a, 'Record a voice message').click(); await btn(a, 'Send voice message').waitFor(); await a.evaluate(p => { __sb.chat.avatars[p] = { ...__sb.chat.avatars[p], x: Date.now() - 1 }; __sb.render(); }, c.pub); await a.getByText('it has ended').waitFor(); await wait(400); assert.equal(await a.evaluate(() => __mic.getTracks()[0].readyState), 'ended'); });
  await a.evaluate(p => { delete __sb.chat.avatars[p].x; }, c.pub); await clean();
  await step('pasting from a spreadsheet pastes the text', async () => {
    const paste = t => a.evaluate(t => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(9)], 'x.bin', { type: 'image/png' })); if (t) d.setData('text/plain', t); const e = new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }); document.getElementById('text').dispatchEvent(e); return e.defaultPrevented; }, t);
    assert.equal(await paste('a\tb'), false); assert.equal(await paste(''), true); });
  await wait(300); await clean();
  await step('a link can’t be made to look like another one', async () => {
    await c.evaluate(p => __sb.chat.send(p, '\u202ehttps://evil.com/moc.elgoog//:sptth'), a.pub); const l = a.locator('.msg a').last(); await l.waitFor();
    const order = await l.evaluate(el => { const r = document.createRange(), t = el.firstChild, x = i => { r.setStart(t, i); r.setEnd(t, i + 1); return r.getBoundingClientRect().left; }; return [x(0), x(9)]; }); assert(order[0] < order[1], 'it reads backwards: ' + order);
    await c.evaluate(p => __sb.chat.send(p, 'see https://evil.com/\u202emoc.elgoog'), a.pub); await a.waitForFunction(() => document.querySelectorAll('.msg a').length > 1); assert.equal(await a.locator('.msg a').last().textContent(), 'https://evil.com/moc.elgoog'); });
  await step('a group’s invite window shows no stray numbers', async () => { await a.evaluate(async () => __sb.go(await __sb.chat.addGroup('Walkers', []))); await btn(a, 'Details').click(); await btn(a, 'Invite with a link').click(); assert(!/^0$/m.test(await a.locator('dialog[open]').innerText())); });
  if (L.errors.length) { bad++; console.log(L.errors); } console.log(bad ? 'KEEPS FAILED' : 'KEEPS PASSED'); process.exitCode = bad ? 1 : 0; await L.end();
})().catch(e => { console.log('KEEPS FAILED', e); process.exit(1); });
