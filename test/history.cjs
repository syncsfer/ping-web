// The saved history moves from a key made from the wallet key to one made from the 12 words. The version before that is run
// first, then updated in place. Nothing may be lost, also without space or when closed halfway, and the wallet key opens nothing.
const { lab, build, wait } = require('./bench.cjs'), { execSync } = require('child_process'), fs = require('fs'), path = require('path'), assert = require('assert');
const PORT = +process.env.PORT || 5610, REPO = path.join(__dirname, '..'), step = s => console.log('ok ', s);
(async () => {
  const src = REPO + '/dist/before-history'; if (!fs.existsSync(src + '/src/app/main.js')) { fs.mkdirSync(src, { recursive: true }); execSync(`git archive 730fe55 src/app | tar -x -C ${src}`, { cwd: REPO }); }
  const L = await lab(PORT, { src: src + '/src/app' }), ports = [1, 2, 3].map(n => PORT + n), now = () => build(ports, REPO + '/dist/test-bench' + PORT, []);
  const [a, c, d] = await Promise.all([L.guest(), L.guest(), L.guest()]); await L.pair(a, c);
  const until = async (p, f, x, ms = 30000) => p.waitForFunction(f, x, { timeout: ms });
  const names = p => p.evaluate(async () => (await indexedDB.databases()).map(d => d.name).filter(n => /^sendbloc\d-/.test(n)).sort());
  const alias = await a.evaluate(async () => (await __sb.ids.add('Work', 0)).id);
  const bytes = n => Array.from({ length: n }, (_, i) => i * 7 % 256);
  // Pictures and files both ways, a secret chat, plans, a draft, a payment's own records, one message that's deleted
  await a.evaluate(async ([p, b, al]) => {
    const x = __sb.chat; for (let i = 0; i < 300; i++) { const m = { id: 'h' + i, conv: p, from: i % 2 ? p : x.me.pub, text: 'old ' + i, ts: Date.now() - 1e8 + i * 1000, status: 'sent' }; x.index(m); await x.db.put('m:' + m.from + m.id, m); }
    await x.sendFile(p, 'file', new Uint8Array(b), { n: 'mine.bin' }); await x.db.put('paid-real', [{ at: 5, a: 70000, tx: '0x1' }]); await x.db.put('paying-real', { tx: '0x2', a: 1 }); await x.db.put('drafts', { [p]: 'half a tho' });
    await __sb.ids.chats[al].addContact(p, 'From work');
  }, [c.pub, bytes(70000), alias]);
  await c.evaluate(([p, b]) => __sb.chat.sendFile(p, 'file', new Uint8Array(b), { n: 'theirs.bin' }), [a.pub, bytes(50000)]);
  for (const [p, n] of [[a, 'theirs.bin'], [c, 'mine.bin']]) { await until(p, n => Object.values(__sb.chat.msgs).flat().some(m => m.file?.n === n), n); await p.evaluate(n => __sb.chat.getFile(Object.values(__sb.chat.msgs).flat().find(m => m.file?.n === n)), n); }
  await a.evaluate(p => __sb.chat.secrets.start(p), c.pub); await until(c, () => Object.entries(__sb.chat.convs).some(([k, v]) => k.startsWith('s:') && v.state === 'request')); await c.evaluate(() => __sb.chat.secrets.accept(Object.keys(__sb.chat.convs).find(k => k.startsWith('s:'))));
  await until(a, () => Object.entries(__sb.chat.convs).some(([k, v]) => k.startsWith('s:') && v.state === 'ok')); await a.evaluate(() => __sb.chat.send(Object.keys(__sb.chat.convs).find(k => k.startsWith('s:')), 'whisper')); await until(c, () => Object.values(__sb.chat.msgs).flat().some(m => m.text === 'whisper'));
  await wait(1200);
  const state = p => p.evaluate(async () => { const x = __sb.chat; return JSON.stringify({ msgs: Object.fromEntries(Object.entries(x.msgs).sort().map(([k, l]) => [k, l.map(m => [m.id, m.from, m.text, m.status, m.file?.n, m.file?.have])])), convs: Object.entries(x.convs).sort().map(([k, v]) => [k, v.name, v.state]), kems: Object.keys(x.kems).sort(), paid: await x.db.get('paid-real'), paying: await x.db.get('paying-real'), ids: __sb.ids.list.map(i => i.id) }); });
  const was = await state(a), wasC = await state(c); assert((await names(a)).every(n => n.startsWith('sendbloc3-')) && (await names(a)).length === 4);
  // A third device that's out of space, and a fourth state: closed while files are being moved (c)
  await d.evaluate(async p => { await __sb.chat.addContact(p, 'Ann'); await __sb.chat.save(); }, a.pub); await wait(700);
  await now();
  const open = async p => { await p.reload(); await L.boot(p); };
  await d.addInitScript(() => { if (sessionStorage.full) { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...x) { if (this.transaction.db.name.startsWith('sendbloc4-')) throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, x); }; } });
  await d.evaluate(() => { sessionStorage.full = 1; }); await open(d); const ann = () => d.evaluate(p => __sb.chat.convs[p]?.name, a.pub);
  assert.equal(await ann(), 'Ann'); await d.evaluate(async p => { await __sb.chat.update(p, { name: 'Ann B' }); await __sb.chat.save(); }, a.pub); await wait(700); await open(d); assert.equal(await ann(), 'Ann B'); assert((await names(d)).some(n => n.startsWith('sendbloc3-')));
  await d.evaluate(() => sessionStorage.removeItem('full')); await open(d); assert.equal(await ann(), 'Ann B'); await wait(4000); assert((await names(d)).every(n => n.startsWith('sendbloc4-'))); step('without space for a second copy the old history goes on working, and it’s moved later');

  await open(a); assert.equal(await state(a), was); assert.equal(await a.evaluate(p => __sb.chat.drafts[p], c.pub), 'half a tho'); await until(a, al => __sb.ids.chats[al]?.pool, alias); assert.equal(await a.evaluate(([al, p]) => __sb.ids.chats[al].convs[p].name, [alias, c.pub]), 'From work'); step('every message, chat, draft, payment record and alias is still there after the update');
  // Files open before they're moved, and after closing at once
  const get = (p, n) => p.evaluate(async n => { const m = Object.values(__sb.chat.msgs).flat().find(m => m.file?.n === n); return [...await __sb.chat.db.getFile(m.from + m.id)]; }, n);
  assert.deepEqual(await get(a, 'theirs.bin'), bytes(50000)); await open(a); assert.deepEqual(await get(a, 'mine.bin'), bytes(70000)); await open(c); await open(c); assert.equal(await state(c), wasC);
  for (const p of [a, c]) for (let i = 0; (await names(p)).some(n => n.startsWith('sendbloc3-')); i++) { assert(i < 60, 'the old copy is still there'); await wait(500); }
  assert.deepEqual([await get(a, 'mine.bin'), await get(a, 'theirs.bin'), await get(c, 'mine.bin')], [bytes(70000), bytes(50000), bytes(70000)]); step('pictures and files open during and after the move, also when it was interrupted, and the old copy is gone');
  await a.evaluate(() => __sb.chat.send(Object.keys(__sb.chat.convs).find(k => k.startsWith('s:')), 'still secret')); await until(c, () => Object.values(__sb.chat.msgs).flat().some(m => m.text === 'still secret')); step('a secret chat goes on');

  // What someone with the device and the wallet key has
  const look = await a.evaluate(async al => {
    const out = { n: 0, wallet: 0, words: 0, named: 0 }, mes = [__sb.home.me, __sb.ids.chats[al].me], keys = mes.map(m => m.localKey), good = mes.map(m => m.historyKey), x = __sb.home;
    const known = new Set(['meta', 'ids', 'drafts', ...Object.values(x.msgs).flat().flatMap(m => ['m:' + m.from + m.id, 'file:' + m.from + m.id])].flatMap(n => keys.map(k => __sb.C.recordName(k, n))));
    for (const { name } of await indexedDB.databases()) { if (!name.startsWith('sendbloc') || name === 'sendbloc-device') continue; const db = await new Promise(r => { const q = indexedDB.open(name); q.onsuccess = () => r(q.result); }), all = m => new Promise(r => { const q = db.transaction('rec').objectStore('rec')[m](); q.onsuccess = () => r(q.result); }), [ids, vals] = [await all('getAllKeys'), await all('getAll')]; db.close();
      for (const [i, id] of ids.entries()) { out.n++; if (known.has(id)) out.named++; const aad = new TextEncoder().encode(JSON.stringify(id)); for (const [l, t] of [[keys, 'wallet'], [good, 'words']]) for (const k of l) await __sb.C.decrypt(k, vals[i], aad).then(() => { out[t]++; }, () => {}); } }
    return out;
  }, alias); assert(look.n > 300 && look.words === look.n && !look.wallet && !look.named, JSON.stringify(look)); step(`the wallet key opens and names none of the ${look.n} stored records`);
  // What's deleted stays deleted
  await a.evaluate(async () => { const x = __sb.chat, m = Object.values(x.msgs).flat().find(m => m.file?.n === 'theirs.bin'); await x.clear(m.conv); }); await wait(600); await open(a); await open(a); assert.equal(await a.evaluate(p => (__sb.chat.msgs[p] || []).filter(m => m.id.startsWith('h')).length, c.pub), 0); step('cleared messages don’t come back');
  await a.evaluate(() => __sb.ids.eraseAll().then(() => __sb.home.erase())); assert.deepEqual(await names(a), []); step('erasing the account leaves nothing');
  assert.deepEqual(L.errors, []); await L.end(); console.log('HISTORY PASSED'); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
