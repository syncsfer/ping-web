// Two devices exchange messages over the real public relays using the release build.
const { chromium, devices } = require('playwright'); const http = require('node:http'); const fs = require('node:fs'); const path = require('node:path');
const csp = JSON.parse(fs.readFileSync('vercel.json')).headers.find(h => h.source === '/app(.*)').headers;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const s = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p.endsWith('/')) p += 'index.html'; csp.forEach(h => r.setHeader(h.key, h.value)); r.setHeader('Content-Type', T[path.extname(p)] || 'application/octet-stream'); fs.createReadStream('.' + p).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r); }).listen(3700);
  const b = await chromium.launch(); const deadline = setTimeout(() => { console.log('timed out'); process.exit(1); }, 75000);
  const make = async d => { const p = await (await b.newContext(d)).newPage(); p.on('console', m => m.type() === 'error' && console.log('  console:', m.text().slice(0, 160)));
    p.on('websocket', w => { const h = new URL(w.url()).host; w.on('framereceived', f => { const m = String(f.payload); if (/^\["(OK|CLOSED|NOTICE|AUTH)"/.test(m)) console.log('  ', h, m.slice(0, 14).replace(/"[^"]*$/, ''), m.replace(/^\["OK","\w+"/, '').slice(0, 110)); }); });
    await p.goto('http://localhost:3700/app/'); await p.getByRole('button', { name: 'Create a new wallet' }).click(); const w = await p.locator('.phrase li').allTextContents(); await p.getByRole('button', { name: 'I saved them' }).click();
    for (const i of [2, 6, 10]) await p.getByLabel(`Word ${i + 1}`, { exact: true }).fill(w[i]); await p.getByRole('button', { name: 'Finish' }).click();
    await p.getByRole('button', { name: 'Share my code' }).click(); const code = await p.locator('.sheet .addr').textContent(); await p.getByRole('button', { name: 'Close' }).click(); return { p, code }; };
  const [x, y] = await Promise.all([make(devices['iPhone 14']), make({})]);
  const say = async (p, t) => { await p.getByLabel('Message', { exact: true }).fill(t); await p.getByRole('button', { name: 'Send', exact: true }).click(); };
  await new Promise(r => setTimeout(r, 5000));
  await x.p.getByRole('button', { name: 'New conversation' }).click(); await x.p.getByLabel('Contact code or invite link').fill(y.code); await x.p.getByRole('button', { name: 'Start chat' }).click();
  await x.p.getByRole('button', { name: 'Back' }).click(); await x.p.getByRole('button', { name: 'Settings' }).click(); await x.p.getByRole('button', { name: 'Edit profile', exact: true }).click(); await x.p.getByRole('button', { name: 'SendBloc Fox', exact: true }).click(); await x.p.locator('img.avatar.big').waitFor(); await x.p.getByRole('button', { name: 'Close' }).click(); await x.p.getByRole('button', { name: 'Chats', exact: true }).click(); await x.p.locator('.conv').click();
  await y.p.getByRole('button', { name: 'Settings' }).click(); await y.p.getByRole('button', { name: 'Edit profile', exact: true }).click(); await y.p.getByLabel(/^Username/).fill('livetest'); await y.p.getByRole('button', { name: 'Save username' }).click();
  await y.p.locator('.sheet .code', { hasText: '.' }).waitFor(); await y.p.getByText('Sending your code').waitFor({ state: 'detached', timeout: 15000 }); const short = await y.p.locator('.sheet .code').textContent(); await y.p.getByRole('button', { name: 'Close' }).click(); await y.p.getByRole('button', { name: 'Chats', exact: true }).click();
  const z = await make({}); let s0 = Date.now(); await z.p.getByRole('button', { name: 'New conversation' }).click(); await z.p.getByLabel('Contact code or invite link').fill(short); await z.p.getByRole('button', { name: 'Start chat' }).click(); await z.p.locator('.chat header', { hasText: '@livetest' }).waitFor({ timeout: 15000 }); console.log('short code found in', Date.now() - s0, 'ms');
  let t = Date.now(); await say(x.p, 'live hello'); await y.p.locator('.conv').click({ timeout: 25000 }); console.log('delivered in', Date.now() - t, 'ms');
  await y.p.getByRole('button', { name: 'Accept' }).click(); await y.p.locator('.chat header img.avatar').waitFor({ timeout: 10000 }); console.log('picture delivered in the first message'); t = Date.now(); await say(y.p, 'live reply'); await x.p.locator('.msg p', { hasText: 'live reply' }).waitFor({ timeout: 25000 }); console.log('reply in', Date.now() - t, 'ms');
  await y.p.getByRole('button', { name: 'Settings' }).click(); await y.p.getByRole('button', { name: 'Relays' }).click(); console.log((await y.p.locator('.sheet .members li').allInnerTexts()).map(v => v.replace('\n', ' ')).join(' | '));
  clearTimeout(deadline); await b.close(); s.close(); console.log('LIVE PASSED');
})().catch(e => { console.log('LIVE FAILED', e.message.slice(0, 400)); process.exit(1); });
