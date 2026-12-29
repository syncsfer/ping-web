// A new device must recover a long history, in order, from relays that return 60 events at a time.
const { chromium, devices } = require('playwright'); const { spawn } = require('node:child_process'); const assert = require('node:assert');
const PORT = 3950, SITE = 'http://localhost:' + PORT, N = 75, PW = 'correct horse 9';
(async () => {
  const srv = spawn('node', ['scripts/dev.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  const b = await chromium.launch(); const open = async d => { const p = await (await b.newContext(d)).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => console.log('page error', e.message)); await p.goto(SITE + '/app/'); return p; };
  try {
    const make = async p => { await p.getByRole('button', { name: 'Create a new wallet' }).click(); const w = await p.locator('.phrase li').allTextContents(); await p.getByRole('button', { name: 'I wrote them down' }).click(); for (const i of [2, 6, 10]) await p.getByLabel(`Word ${i + 1}`, { exact: true }).fill(w[i]); await p.getByLabel(/^Password for/).fill(PW); await p.getByLabel('Repeat password').fill(PW); await p.getByRole('button', { name: 'Finish' }).click(); await p.getByRole('button', { name: 'Share my code' }).click(); const code = await p.locator('.sheet .addr').textContent(); await p.getByRole('button', { name: 'Close' }).click(); return { code, words: w.join(' ') }; };
    const p = await open({}), q = await open({}), me = await make(p), peer = await make(q);
    await p.getByRole('button', { name: 'New conversation' }).click(); await p.getByLabel('Contact code or invite link').fill(peer.code); await p.getByRole('button', { name: 'Start chat' }).click();
    const box = p.getByLabel('Message', { exact: true }), want = Array.from({ length: N }, (_, i) => 'bulk ' + i);
    for (const t of want) { await box.fill(t); await box.press('Enter'); }
    const texts = async x => (await x.locator('.msg p').allTextContents()), until = async (x, what) => { for (let i = 0; i < 60; i++) { if ((await texts(x)).length >= N) break; await x.waitForTimeout(250); } const got = await texts(x); console.log(what, got.length, 'of', N); assert.deepEqual(got, want); };
    await until(p, 'sender shows'); await p.locator('.meta', { hasText: 'Sending' }).first().waitFor({ state: 'detached' }); console.log('failed sends:', await p.locator('.retry').count());
    await q.locator('.conv').click(); await until(q, 'recipient shows');
    const r = await open(devices['iPhone 14']); await r.getByRole('button', { name: 'I have a recovery phrase' }).click(); await r.getByLabel('Recovery phrase').fill(me.words); await r.getByLabel(/^Password for/).fill(PW); await r.getByLabel('Repeat password').fill(PW); await r.getByRole('button', { name: 'Continue' }).click();
    await r.locator('.conv').click(); await until(r, 'restored device shows'); console.log('RESTORE PASSED');
  } catch (e) { console.log('RESTORE FAILED', e.message.slice(0, 600)); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();
