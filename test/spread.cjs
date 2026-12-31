// Relay spreading: 15 relays, each person on three of them, next to a version from before that knows only five.
const { lab, wait } = require('./bench.cjs'), { execSync } = require('child_process'), assert = require('assert'), path = require('path'), fs = require('fs');
const BEFORE = process.env.BEFORE, PORT = 5200, OLD = [1, 2, 3, 4, 16], ok = t => console.log('ok  ' + t);
(async () => {
  const L = await lab(PORT, { relays: 15, old: OLD }), url = r => 'ws://localhost:' + r.port, at = u => L.relays.find(r => url(r) === u), holds = f => L.relays.filter(r => [...r.events.values()].some(f)).map(url);
  const people = await Promise.all(Array.from({ length: 5 }, () => L.guest())), [a, b, c, d, e] = people; await Promise.all(people.map(L.boot));
  const where = (p, id) => p.evaluate(x => __R.where(x), id), ask = (p, name, id) => p.evaluate(([n, x]) => __R[n](x), [name, id]);
  const got = (p, conv, t, ms = 20000) => p.waitForFunction(([c, t]) => (__sb.chat.msgs[c] || []).some(m => m.text === t), [conv, t], { timeout: ms, polling: 50 });

  { // the arithmetic
    const r = await a.evaluate(() => { const hex = () => [...crypto.getRandomValues(new Uint8Array(33))].map(b => b.toString(16).padStart(2, '0')).join(''), n = {}, ids = Array.from({ length: 6000 }, hex);
      for (const i of ids) for (const u of __R.rank(i).slice(0, 3)) n[u] = (n[u] || 0) + 1; const less = __R.SPREAD.slice(1); let moved = 0, had = 0;
      for (const i of ids) { const x = __R.rank(i).slice(0, 3), y = __R.rank(i, less).slice(0, 3); if (x.includes(__R.SPREAD[0])) had++; else if (x.join() !== y.join()) moved++; }
      return { share: Object.values(n).map(v => v / ids.length), moved, had, apart: ids.every(i => new Set([...__R.rank(i).slice(0, 3), ...__R.spares(i)]).size === 5) }; });
    assert.equal(r.share.length, 15); assert(Math.min(...r.share) > .17 && Math.max(...r.share) < .23, r.share.join()); assert.equal(r.moved, 0); assert(r.had > 900 && r.apart);
    ok(`each relay serves ${(Math.min(...r.share) * 100).toFixed(0)} to ${(Math.max(...r.share) * 100).toFixed(0)}% of people, and taking one off the list moves only its own`); }

  await L.pair(a, b);
  { const w = await where(b, b.pub), before = new Set(L.relays.flatMap(r => [...r.events.keys()])); assert(w.length >= 3 && w.length <= 5); assert.deepEqual(await where(a, b.pub), w);
    const t = Date.now(); await a.evaluate(p => __sb.chat.send(p, 'only at yours'), b.pub); await got(b, a.pub, 'only at yours'); const ms = Date.now() - t; await wait(300);
    const own = await where(a, a.pub), fresh = holds(x => !before.has(x.id)); assert(w.every(u => fresh.includes(u))); assert(fresh.every(u => w.includes(u) || own.includes(u)));
    const up = await b.evaluate(() => [...__sb.chat.pool.own].map(r => r.url)); assert.deepEqual(up.sort(), [...w].sort()); ok(`a message goes only to the relays of the two people, in ${ms} ms`); }

  { // connections to other people's relays don't stay open
    const n = () => a.evaluate(() => __sb.chat.pool.relays.length), many = await n(); await a.evaluate(() => { const p = __sb.chat.pool; p.looked = Date.now() - 90000; p.relays.forEach(r => { r.used = 0; }); p.tend(); });
    const left = await n(); assert.equal(left, (await ask(a, 'hears', a.pub)).length); assert(many > left); ok(`connections that are no longer needed close (${many} to ${left})`); }

  { // all of b's relays refuse: a leaves it at the spares, where b looks although its own are up
    const w = await where(b, b.pub), sp = await ask(b, 'spares', b.pub); w.forEach(u => { at(u).mode = { reject: true }; });
    await b.evaluate(() => { const p = __sb.chat.pool; p.looked = Date.now() - 90000; p.tend(); }); await wait(200);
    await a.evaluate(p => { __sb.chat.send(p, 'left next door'); }, b.pub); await a.waitForFunction(p => __sb.chat.msgs[p].at(-1).status !== 'sending', b.pub); await wait(400);
    assert(!(await L.texts(b, a.pub)).includes('left next door')); assert(await b.evaluate(() => __sb.chat.pool.up) > 0);
    await b.evaluate(() => { __sb.chat.pool.looked = 0; __sb.chat.pool.tend(); }); await got(b, a.pub, 'left next door'); w.forEach(u => { at(u).mode = {}; }); assert.equal(sp.length, 2); ok('what someone’s relays refuse is left at the next two, and found there'); }

  { // all of b's relays are gone, for everyone
    const w = await where(b, b.pub), mine = await where(a, a.pub); w.forEach(u => at(u).stop());
    await b.evaluate(() => { const p = __sb.chat.pool; p.relays.forEach(r => { r.since = 0; }); }); await b.waitForFunction(() => __sb.chat.pool.own.every(r => !r.up)); await b.evaluate(() => { __sb.chat.pool.own.forEach(r => { r.since = 0; }); __sb.chat.pool.tend(); });
    const t = Date.now(); await a.evaluate(p => { __sb.chat.send(p, 'all three down'); }, b.pub); await got(b, a.pub, 'all three down', 30000); const s = ((Date.now() - t) / 1000).toFixed(1); w.forEach(u => at(u).start());
    await b.evaluate(() => __sb.chat.wake()); await a.evaluate(() => __sb.chat.wake()); await L.boot(a); await L.boot(b); await b.waitForFunction(() => __sb.chat.pool.own.every(r => r.up), null, { timeout: 30000 });
    await b.evaluate(() => { __sb.chat.pool.looked = Date.now() - 90000; __sb.chat.pool.tend(); }); assert.equal(await b.evaluate(() => __sb.chat.pool.relays.filter(r => r.extra).length), 0); ok(`with every relay of theirs down it still arrives (${s} s), and they go back afterwards`); }

  { // a file, and deleting it
    const before = new Set(L.relays.flatMap(r => [...r.events.keys()])); await a.evaluate(p => __sb.chat.sendFile(p, 'file', new Uint8Array(300000).map((_, i) => i * 7), { n: 'x.bin' }), b.pub);
    await b.waitForFunction(p => __sb.chat.msgs[p].some(m => m.file), a.pub); assert.equal(await b.evaluate(async p => { const m = __sb.chat.msgs[p].find(m => m.file), x = await __sb.chat.getFile(m); return x.length + ':' + x[299999]; }, a.pub), '300000:' + (299999 * 7 & 255));
    const pieces = L.relays.map(r => [r, [...r.events.values()].filter(x => !before.has(x.id) && x.content.length > 25000).map(x => x.id)]).filter(x => x[1].length), n = pieces.reduce((s, x) => s + x[1].length, 0); assert(n >= 14 * 2 && n <= 14 * 3, n + ' copies');
    await a.evaluate(async p => { const m = __sb.chat.msgs[p].find(m => m.file); await __sb.chat.eraseFile({ ...m }); }, b.pub); await wait(1500);
    for (const [r, ids] of pieces) { const gone = new Set([...r.events.values()].filter(x => x.kind === 5).flatMap(x => x.tags.filter(t => t[0] === 'e').map(t => t[1]))); assert(ids.every(i => gone.has(i)), 'not erased at ' + r.port); } ok(`a file arrives, and every relay that holds a piece is asked to delete it (${pieces.length} relays)`); }

  { // a large file from all the relays it's spread over
    const t = Date.now(); await a.evaluate(p => __sb.chat.sendFile(p, 'file', new Uint8Array(6e6).fill(9), { n: 'big.bin' }), b.pub); const up = Date.now() - t; await b.waitForFunction(p => __sb.chat.msgs[p].some(m => m.file?.n === 'big.bin'), a.pub);
    assert.equal(await b.evaluate(async p => (await __sb.chat.getFile(__sb.chat.msgs[p].find(m => m.file?.n === 'big.bin'))).length, a.pub), 6e6); ok(`a large file too (sent in ${up} ms)`); }

  { // a group, a short code and a file link
    await a.evaluate(async ids => { for (const p of ids) await __sb.chat.addContact(p); }, [c.pub, d.pub, e.pub]); await a.evaluate(ids => __sb.chat.addGroup('G', ids), [b.pub, c.pub, d.pub, e.pub]);
    const id = await a.evaluate(() => Object.keys(__sb.chat.convs).find(k => k.startsWith('g:'))); await a.evaluate(i => __sb.chat.send(i, 'to everyone'), id); await Promise.all([b, c, d, e].map(p => got(p, id, 'to everyone'))); ok('a group message reaches everyone at their own relays');
    await c.evaluate(() => __sb.chat.setProfile({ u: 'spread' })); await c.waitForFunction(() => __sb.chat.invite.at > 0); const code = await c.evaluate(() => { return __sb.C.showInvite(__sb.chat.invite); });
    const f = await L.guest(); await L.boot(f); assert.equal(await f.evaluate(t => __sb.chat.resolve(t), code), c.pub); ok('a short code is found by someone who knows nothing else');
    const link = await a.evaluate(async () => { const d = await __sb.chat.drops.add({ bytes: new Uint8Array(70000).fill(3), name: 'd.bin', x: Date.now() + 3600000, one: 0 }); while (d.state === 'sending') await new Promise(r => setTimeout(r, 50)); return d.state === 'ready' ? d.s : d.error; });
    const o = L.watch(await (await L.b.newContext()).newPage()); await o.goto(L.SITE + '/app/#drop=' + link); await o.getByText('d.bin').first().waitFor(); ok('a file link opens for someone without an account'); }

  if (BEFORE !== '0') { // the version from before
    const src = path.join(__dirname, '../dist/before'); if (!fs.existsSync(src + '/src/app/main.js')) { fs.mkdirSync(src, { recursive: true }); execSync(`git archive ${BEFORE || '9af2fce622b8'} src/app | tar -x -C ${src}`, { cwd: path.join(__dirname, '..') }); }
    const http = require('http'), dir = path.join(__dirname, '../dist/test-before'); await require('./bench.cjs').build(OLD.map(n => PORT + n), dir, [], src + '/src/app');
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }, srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; r.setHeader('Content-Type', T[path.extname(p)] || 'application/octet-stream'); fs.createReadStream(path.join(dir, path.normalize(p))).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r); }).listen(PORT + 40);
    const o = L.watch(await (await L.b.newContext()).newPage()); await o.goto(`http://localhost:${PORT + 40}/app/`); await o.getByRole('button', { name: 'Try it as a guest', exact: true }).click(); await L.boot(o); o.pub = await o.evaluate(() => __sb.chat.me.pub);
    assert.equal(await o.evaluate(() => __sb.chat.pool.relays.length), 5); assert.equal(await o.evaluate(() => typeof __R.where), 'undefined');
    await o.waitForFunction(() => __sb.chat.card > 0); // its key card is out
    const ws = await where(a, a.pub); await L.pair(a, o); for (const [x, y, t] of [[a, o, 'new to old'], [o, a, 'old to new']]) { await x.evaluate(([p, t]) => __sb.chat.send(p, t), [y.pub, t]); await got(y, x.pub, t);
      await x.evaluate(([p, t]) => __sb.chat.sendFile(p, 'file', new Uint8Array(200000).fill(5), { n: t }), [y.pub, t]); await y.waitForFunction(([p, t]) => __sb.chat.msgs[p].some(m => m.file?.n === t), [x.pub, t]);
      assert.equal(await y.evaluate(async ([p, t]) => (await __sb.chat.getFile(__sb.chat.msgs[p].find(m => m.file?.n === t))).length, [x.pub, t]), 200000); }
    const one = OLD.map(n => PORT + n).find(n => !ws.includes('ws://localhost:' + n)); for (const n of OLD) if (PORT + n !== one) at('ws://localhost:' + (PORT + n)).mode = { reject: true }; // it reaches only one, which isn't one of a's
    await o.evaluate(p => { __sb.chat.send(p, 'through one'); }, a.pub); await got(a, o.pub, 'through one'); L.relays.forEach(r => { r.mode = {}; });
    assert(await a.evaluate(p => !!__sb.chat.kems[p], o.pub)); assert(await o.evaluate(p => !!__sb.chat.kems[p], a.pub)); srv.close(); srv.closeAllConnections(); ok('the version from before still talks to this one, both ways, files and quantum lock included'); }
  assert.deepEqual(L.errors, []); await L.end(); console.log('SPREAD PASSED');
  process.exit(0);
})().catch(e => { console.log('SPREAD FAILED', e.stack.slice(0, 900)); process.exit(1); });
