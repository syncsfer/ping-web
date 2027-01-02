// The example from RFC 8291, appendix A, and what a wake token and the forwarder accept.
import assert from 'node:assert'; import { createRequire } from 'node:module';
globalThis.window = globalThis; globalThis.location = { protocol: 'https:', origin: 'https://x' }; globalThis.sessionStorage = { removeItem() {} }; globalThis.matchMedia = () => ({ matches: false });
const P = await import('../src/app/push.js'), DH = { name: 'ECDH', namedCurve: 'P-256' }, s = globalThis.crypto.subtle, un = x => new Uint8Array(Buffer.from(x, 'base64url'));
const priv = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', pub = un('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'), b = x => Buffer.from(x).toString('base64url');
const eph = { privateKey: await s.importKey('jwk', { kty: 'EC', crv: 'P-256', d: priv, x: b(pub.slice(1, 33)), y: b(pub.slice(33)) }, DH, false, ['deriveBits']), publicKey: await s.importKey('raw', pub, DH, true, []) };
const token = { p: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', a: 'BTBZMqHH6r4Tts7J_aSIgg' };
assert.equal(b(await P.sealPush(token, Buffer.from('When I grow up, I want to be a watermelon'), eph, un('DGv6ra1nlYgDCS1FRnbzlw'))), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
const good = { id: 'a1', e: 'https://fcm.googleapis.com/fcm/send/x', ...token, v: priv, k: b(pub) }; assert.deepEqual(P.readToken({ ...good, more: 1 }), good);
const bad = ['http://fcm.googleapis.com/x', 'https://evil.com/x', 'https://fcm.googleapis.com.evil.com/x', 'https://fcm.googleapis.com:8443/x', 'https://evilpush.apple.com/x', 'x']; for (const e of bad) assert.equal(P.readToken({ ...good, e }), null, e); assert.equal(P.readToken({ ...good, v: 'AA' }), null);
const wake = createRequire(import.meta.url)('../api/wake.js'), sent = []; globalThis.fetch = async (u, o) => { sent.push([u, o]); return { ok: false, status: 410 }; };
const call = async (body, method = 'POST') => { let out; const res = { setHeader() {}, status(c) { out = { c }; return res; }, json(j) { out.j = j; }, end() {} }; await wake({ method, body }, res); return out; };
const ask = { e: good.e, auth: 'vapid t=a.b-c.d_e, k=xyz', body: 'AAAA', call: false }; assert.deepEqual(await call(ask), { c: 200, j: { ok: false, gone: true } }); assert.equal(sent[0][1].redirect, 'manual');
for (const e of [...bad, 'https://u:p@fcm.googleapis.com/x']) assert.equal((await call({ ...ask, e })).c, 400, e); for (const x of [{ auth: 'Bearer x' }, { auth: 'vapid t=a, k=b\r\nX: y' }, { body: '!' }, { body: 'A'.repeat(1001) }, { call: 1 }]) assert.equal((await call({ ...ask, ...x })).c, 400); assert.equal((await call(null)).c, 400); assert.equal((await call('{', 'GET')).c, 405);
{ let c; const res = { setHeader() {}, status(x) { c = x; return res; }, json() {}, end() {} }; await wake({ method: 'POST', get body() { throw new Error('Invalid JSON'); } }, res); assert.equal(c, 400); } // how the host reports a broken body
assert.equal(sent.length, 1);
// Limits, per minute: one device, and one connection
{ const real = Date.now; let t = real(); Date.now = () => t; const at = async (e, ip) => { let c; const res = { setHeader() {}, status(x) { c = x; return res; }, json() {}, end() {} }; await wake({ method: 'POST', headers: { 'x-real-ip': ip }, body: { ...ask, e } }, res); return c; };
  t += 60000; const codes = []; for (let i = 0; i < 62; i++) codes.push(await at(good.e, '1.1.1.' + i)); assert.deepEqual(codes.slice(58), [200, 200, 429, 429]); assert.equal(await at(good.e + '2', '2.2.2.2'), 200); // others go on getting theirs
  for (let i = 0; i < 600; i++) assert.equal(await at(good.e + 'a' + i, '3.3.3.3'), 200); assert.equal(await at(good.e + 'b', '3.3.3.3'), 429); assert.equal(await at(good.e + 'b', '4.4.4.4'), 200); t += 60000; assert.equal(await at(good.e, '3.3.3.3'), 200); Date.now = real; }
// Pressing an alert that came while the page was paused only brings the page back. It used to open the chat of an earlier alert.
{ const on = {}, said = [], page = { url: 'https://x/app/', postMessage: m => said.push(m), focus: async () => said.push('focus') }, { readFileSync } = await import('node:fs'), vm = await import('node:vm');
  vm.runInNewContext(readFileSync(new URL('../src/app/sw.js', import.meta.url), 'utf8'), { URL, self: { addEventListener: (t, f) => { on[t] = f; }, clients: { matchAll: async () => [page] } } });
  const press = async tag => { said.length = 0; let p; on.notificationclick({ notification: { tag, close() {} }, waitUntil: x => { p = x; } }); await p; return said.join(); };
  assert.equal(await press('open'), 'alert-clicked,focus'); assert.equal(await press('push'), 'focus'); }
console.log('PUSH PASSED');
