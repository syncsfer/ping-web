// Alerts while SendBloc is closed, using the push service built into the phone or browser (Web Push, RFC 8291 and 8292).
// Whoever turns them on gives the people they talk to a "wake token" inside an encrypted message. When one of those people
// sends something, their own app signs and encrypts an alert, and /api/wake passes it on. No list of tokens exists anywhere
// else. An alert says only "message", "call" or "event coming up". The push service and /api/wake learn that a device was alerted, and when.
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { concatBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils';
import { isExtension, SITE } from './platform.js';

export const canPush = !isExtension && 'PushManager' in window && 'serviceWorker' in navigator && 'Notification' in window;
const HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
const url64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const EC = { name: 'ECDSA', namedCurve: 'P-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' };

export function readToken(w) {
  const ok = (s, n) => typeof s === 'string' && s.length <= n && /^[\w-]+$/.test(s);
  try { const u = new URL(w.e); if (w.e.length > 1200 || u.protocol !== 'https:' || u.port || !HOSTS.test(u.hostname)) return null; } catch { return null; }
  if (![w.id, w.p, w.a, w.v, w.k].every(s => ok(s, 100)) || un64(w.p).length !== 65 || un64(w.a).length !== 16 || un64(w.v).length !== 32 || un64(w.k).length !== 65) return null;
  return { id: w.id, e: w.e, p: w.p, a: w.a, v: w.v, k: w.k };
}
const soon = work => Promise.race([work, new Promise((_, no) => setTimeout(no, 15000, new Error('no answer')))]); // some browsers never answer
// Each device has its own signing key, which goes in the token, so no key has to be kept on a server.
export async function subscribe(id) {
  if (await Notification.requestPermission() !== 'granted') return null;
  const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']), raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), { d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  let s; try { s = (await soon((async () => { const { pushManager } = await navigator.serviceWorker.ready; await (await pushManager.getSubscription())?.unsubscribe(); return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }); })())).toJSON(); } catch { throw new Error('This browser couldn’t turn on alerts for when SendBloc is closed.'); }
  const token = readToken({ id, e: s.endpoint, p: s.keys.p256dh.replace(/=+$/, ''), a: s.keys.auth.replace(/=+$/, ''), v: d, k: url64(raw) });
  if (!token) throw new Error('This browser’s alert service isn’t supported.');
  return token;
}
const current = async () => (await (await navigator.serviceWorker.getRegistration('/app/'))?.pushManager.getSubscription()) || null;
// Notes that a reminder has been shown, so that the background worker doesn't show it again. Resolves to false if it had.
export async function once(id) { try { const c = await caches.open('sendbloc-reminded'), k = '/app/reminded/' + encodeURIComponent(id); if (await c.match(k)) return false; await c.put(k, new Response(String(Date.now()))); } catch {} return true; }
export const stillOn = async token => { try { return (await current())?.endpoint === token.e; } catch { return false; } };
export const unsubscribe = async () => { try { await (await current())?.unsubscribe(); } catch {} };

export async function sealPush(token, plain, eph, salt = randomBytes(16)) {
  eph ||= await crypto.subtle.generateKey(DH, true, ['deriveBits']);
  const them = un64(token.p), mine = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', them, DH, false, []) }, eph.privateKey, 256));
  const ikm = hkdf(sha256, shared, un64(token.a), concatBytes(utf8ToBytes('WebPush: info\0'), them, mine), 32), part = (what, n) => hkdf(sha256, ikm, salt, utf8ToBytes(`Content-Encoding: ${what}\0`), n);
  const key = await crypto.subtle.importKey('raw', part('aes128gcm', 16), 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: part('nonce', 12) }, key, concatBytes(plain, new Uint8Array([2]))));
  return concatBytes(salt, new Uint8Array([0, 0, 16, 0, 65]), mine, ct);
}
async function pass(token) {
  const k = un64(token.k), key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: token.v, x: url64(k.slice(1, 33)), y: url64(k.slice(33)) }, EC, false, ['sign']);
  const part = o => url64(utf8ToBytes(JSON.stringify(o))), head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(token.e).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://www.sendbloc.com' });
  return `vapid t=${head}.${url64(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8ToBytes(head))))}, k=${token.k}`;
}
// Resolves to 'ok', 'failed', or 'gone' if that device has turned alerts off.
// kind: m, c or r as in Chat.wakeUp, or t for a test: an alert to this device itself, to see whether alerts get through.
export async function wake(token, kind, id) {
  const body = url64(await sealPush(token, utf8ToBytes(JSON.stringify({ k: kind, ...(id && { i: id }) }))));
  const r = await fetch(SITE + '/api/wake', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e: token.e, auth: await pass(token), body, call: kind === 'c', ...(kind === 'r' && { remind: true }) }) });
  const got = r.ok ? await r.json() : {};
  return got.gone ? 'gone' : got.ok ? 'ok' : 'failed';
}
