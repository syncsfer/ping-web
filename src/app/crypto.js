import { secp256k1, schnorr } from '@noble/curves/secp256k1';
import { bech32 } from '@scure/base';
import { keccak_256 } from '@noble/hashes/sha3';
import { sha256 } from '@noble/hashes/sha2';
import { hkdf } from '@noble/hashes/hkdf';
import { bytesToHex, hexToBytes, utf8ToBytes, concatBytes, randomBytes } from '@noble/hashes/utils';
import { generateMnemonic, validateMnemonic, mnemonicToSeedSync } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { HDKey } from '@scure/bip32';

const WEEK = 7 * 86400;
const GIFT_WRAP = 1059; // the event kind Nostr apps use for sealed messages, so ours look the same
export const b64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const newId = () => bytesToHex(randomBytes(16));
export const newPhrase = () => generateMnemonic(wordlist);
export const cleanPhrase = p => p.trim().toLowerCase().split(/\s+/).join(' ');
export const validPhrase = p => validateMnemonic(cleanPhrase(p), wordlist);

// People are identified by their compressed wallet public key; the 0x address is derived from it for display.
export const isPub = p => typeof p === 'string' && /^0[23][0-9a-f]{64}$/.test(p);
export function address(pub) {
  const a = bytesToHex(keccak_256(secp256k1.ProjectivePoint.fromHex(pub).toRawBytes(false).slice(1)).slice(12));
  const h = bytesToHex(keccak_256(utf8ToBytes(a)));
  return '0x' + [...a].map((c, i) => parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c).join('');
}
// Contact code: the public key with a checksum. Because the code carries the key, no directory of users is needed.
export const toCode = pub => bech32.encode('sb', bech32.toWords(hexToBytes(pub)), 100);
export function fromCode(s) {
  try {
    const d = bech32.decode(s.trim().replace(/^.*#add=/, '').replace(/&.*$/, '').toLowerCase(), 100), pub = bytesToHex(bech32.fromWords(d.words));
    if (d.prefix !== 'sb' || !isPub(pub)) return null;
    secp256k1.ProjectivePoint.fromHex(pub);
    return pub;
  } catch { return null; }
}

function ethHash(message) {
  const m = utf8ToBytes(message);
  return keccak_256(concatBytes(utf8ToBytes('\x19Ethereum Signed Message:\n' + m.length), m));
}
function sign(priv, message) {
  const s = secp256k1.sign(ethHash(message), priv);
  return '0x' + bytesToHex(s.toCompactRawBytes()) + (27 + s.recovery).toString(16);
}
function signedBy(pub, message, sig) {
  try {
    const b = hexToBytes(sig.slice(2));
    return b.length === 65 && secp256k1.Signature.fromCompact(b.slice(0, 64)).addRecoveryBit(b[64] - 27).recoverPublicKey(ethHash(message)).toHex(true) === pub;
  } catch { return false; }
}

// Everything is derived from the 12 word phrase, so the same phrase gives the same identity on every device.
export function identity(phrase) {
  const priv = HDKey.fromMasterSeed(mnemonicToSeedSync(cleanPhrase(phrase))).derive("m/44'/60'/0'/0/0").privateKey;
  const pairs = {};
  return {
    pub: bytesToHex(secp256k1.getPublicKey(priv)), priv,
    localKey: hkdf(sha256, priv, undefined, 'sendbloc/local/v1', 32),
    sign: m => sign(priv, m),
    pairSecret: peer => pairs[peer] ||= hkdf(sha256, secp256k1.getSharedSecret(priv, peer).slice(1), undefined, 'sendbloc/pair/v2', 32),
  };
}

// Mailboxes are random-looking labels that change every week.
// intro: computable by anyone holding the contact code, used until the other side has replied.
// pair: computable only by the two people involved, one per direction.
export const weekOf = seconds => Math.floor(seconds / WEEK);
const labels = new Map();
function label(secret, info) {
  const k = bytesToHex(secret) + info;
  if (!labels.has(k)) labels.set(k, bytesToHex(schnorr.getPublicKey(hkdf(sha256, secret, undefined, info, 32))));
  return labels.get(k);
}
export const introBox = (pub, week) => label(hexToBytes(pub), `sendbloc/intro/v2/${week}`);
// Read receipts and group changes go here, so the extension doesn't mistake them for messages. Relays can't tell the two apart.
export const quietBox = (me, from, to, week) => label(me.pairSecret(from === me.pub ? to : from), `sendbloc/quiet/v1/${from}/${to}/${week}`);
export const pairBox = (me, from, to, week) => label(me.pairSecret(from === me.pub ? to : from), `sendbloc/box/v2/${from}/${to}/${week}`);

async function aes(key, usage) { return crypto.subtle.importKey('raw', key, 'AES-GCM', false, [usage]); }
export async function encrypt(key, bytes, aad = new Uint8Array()) {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, await aes(key, 'encrypt'), bytes));
  return concatBytes(iv, ct);
}
export async function decrypt(key, box, aad = new Uint8Array()) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(0, 12), additionalData: aad }, await aes(key, 'decrypt'), box.slice(12)));
}

// Sizes are rounded up to a power of two so length says little about the text.
function pad(b) {
  let n = 2048; while (n < b.length + 4) n *= 2;
  const out = new Uint8Array(n);
  new DataView(out.buffer).setUint32(0, b.length);
  out.set(b, 4);
  return out;
}
const unpad = b => b.slice(4, 4 + new DataView(b.buffer, b.byteOffset).getUint32(0));

const digest = (to, epk, m) => 'SendBloc message v2\n' + bytesToHex(sha256(utf8ToBytes(JSON.stringify([to, epk, m.id, m.from, m.ts, m.body]))));
const messageKey = (priv, pub, epk, to) => hkdf(sha256, secp256k1.getSharedSecret(priv, pub).slice(1), hexToBytes(epk + to), 'sendbloc/message/v2', 32);

// Each event is signed by a key used once and thrown away. The real sender and their wallet
// signature are inside the ciphertext.
export async function seal(me, to, box, { id, ts, body }) {
  const ePriv = secp256k1.utils.randomPrivateKey(), epk = bytesToHex(schnorr.getPublicKey(ePriv));
  const inner = { id, from: me.pub, ts, body };
  inner.sig = me.sign(digest(to, epk, inner));
  return envelope(ePriv, epk, box, await encrypt(messageKey(ePriv, to, epk, to), pad(utf8ToBytes(JSON.stringify(inner))), hexToBytes(epk)));
}
function envelope(ePriv, epk, box, ct, days = 30) {
  const now = Math.floor(Date.now() / 1000), blur = new DataView(randomBytes(4).buffer).getUint32(0) % 86400;
  // The public timestamp is moved back by up to a day. Relays that support it delete the event after 30 days.
  const ev = { pubkey: epk, created_at: now - blur, kind: GIFT_WRAP, tags: [['p', box], ['expiration', String(now - blur + days * 86400)]], content: b64(concatBytes(new Uint8Array([2]), ct)) };
  const h = eventHash(ev);
  return { id: bytesToHex(h), ...ev, sig: bytesToHex(schnorr.sign(h, ePriv)) };
}
const eventHash = e => sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
export async function open(me, ev) {
  if (bytesToHex(eventHash(ev)) !== ev.id || !schnorr.verify(ev.sig, ev.id, ev.pubkey)) throw new Error('Bad event');
  const raw = unb64(ev.content);
  if (raw[0] !== 2) throw new Error('Unknown message version');
  const plain = await decrypt(messageKey(me.priv, '02' + ev.pubkey, ev.pubkey, me.pub), raw.slice(1), hexToBytes(ev.pubkey));
  const m = JSON.parse(new TextDecoder().decode(unpad(plain)));
  if (!isPub(m.from) || !signedBy(m.from, digest(me.pub, ev.pubkey, m), m.sig)) throw new Error('Bad sender signature');
  return m;
}

// The recovery phrase is kept on the device encrypted under the user's password.
const passwordKey = (password, salt) => stretch(password.normalize('NFKC'), salt, 256);
async function stretch(text, salt, bits) {
  const k = await crypto.subtle.importKey('raw', utf8ToBytes(text), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, k, bits));
}
export async function lockPhrase(phrase, password) {
  const salt = randomBytes(16);
  return { salt: b64(salt), box: b64(await encrypt(await passwordKey(password, salt), utf8ToBytes(cleanPhrase(phrase)))) };
}
export async function unlockPhrase(v, password) {
  try { return new TextDecoder().decode(await decrypt(await passwordKey(password, unb64(v.salt)), unb64(v.box))); }
  catch { throw new Error('Wrong password.'); }
}

// Short invite codes: username.7k3f9-q2xma. The last part is a slow fingerprint of the username and the
// owner's public key, so a code can only ever lead to the person who made it, whatever relays or others publish.
// Relays hold a sealed note under a label that can only be worked out from the full code.
const ABC = '0123456789abcdefghjkmnpqrstvwxyz'; // no i, l, o or u
export const validName = u => typeof u === 'string' && /^[a-z][a-z0-9_]{2,19}$/.test(u);
export function parseInvite(s) {
  const m = s.trim().replace(/^.*#add=/, '').replace(/&.*$/, '').toLowerCase().match(/^@?([a-z][a-z0-9_]{2,19})\.([0-9a-z]{5})[- ]?([0-9a-z]{5})$/);
  const tag = m && (m[2] + m[3]).replace(/o/g, '0').replace(/[il]/g, '1');
  return m && [...tag].every(c => ABC.includes(c)) ? { u: m[1], tag } : null;
}
export const showInvite = ({ u, tag }) => `${u}.${tag.slice(0, 5)}-${tag.slice(5)}`;
export async function inviteFor(pub, u) {
  const b = await stretch(pub, utf8ToBytes('sendbloc/tag/v1/' + u), 256);
  return { u, tag: Array.from({ length: 10 }, (_, i) => ABC[((b[i * 5 >> 3] << 8 | b[(i * 5 >> 3) + 1]) >> (11 - i * 5 % 8)) & 31]).join('') };
}
// Quick login: the 12 words, encrypted under a secret that only the user's passkey can produce, in a mailbox only that
// secret can find. The same copy is stored again now and then, because relays may drop it.
export async function quickCopy(secret, phrase) {
  return { box: label(secret, 'sendbloc/quick/box/v1'), copy: b64(await encrypt(hkdf(sha256, secret, undefined, 'sendbloc/quick/key/v1', 32), pad(utf8ToBytes(cleanPhrase(phrase))))) };
}
export function sealQuick({ box, copy }) {
  const ePriv = secp256k1.utils.randomPrivateKey();
  return envelope(ePriv, bytesToHex(schnorr.getPublicKey(ePriv)), box, unb64(copy), 365);
}
export const quickBox = secret => label(secret, 'sendbloc/quick/box/v1');
export async function openQuick(secret, ev) {
  const p = new TextDecoder().decode(unpad(await decrypt(hkdf(sha256, secret, undefined, 'sendbloc/quick/key/v1', 32), unb64(ev.content).slice(1))));
  if (!validPhrase(p)) throw new Error('Not a phrase');
  return p;
}
export async function inviteKeys({ u, tag }) {
  const b = await stretch(u + '.' + tag, utf8ToBytes('sendbloc/invite/v1'), 512);
  return { box: label(b.slice(0, 32), 'sendbloc/invite/v1'), key: b.slice(32) };
}
export async function sealInvite({ box, key }, pub) {
  const ePriv = secp256k1.utils.randomPrivateKey(), epk = bytesToHex(schnorr.getPublicKey(ePriv));
  return envelope(ePriv, epk, box, await encrypt(key, pad(utf8ToBytes(JSON.stringify({ pub }))), hexToBytes(epk)));
}
export async function openInvite(invite, key, ev) {
  const { pub } = JSON.parse(new TextDecoder().decode(unpad(await decrypt(key, unb64(ev.content).slice(1), hexToBytes(ev.pubkey)))));
  if (!isPub(pub) || (await inviteFor(pub, invite.u)).tag !== invite.tag) throw new Error('Not the owner of this code');
  return pub;
}

// Groups have no server, so every copy of a group carries its own proof. The id is a fingerprint of the creator,
// h is the chain of handovers from the creator to the present admin, and z is that admin's signature on the rest.
// w holds the version each member joined at, so an old "I left" can't undo a later return.
export const MAX_GROUP = 20;
const pack = hex => b64(hexToBytes(hex)), hexOf = s => bytesToHex(unb64(s));
const groupId = (creator, salt) => bytesToHex(sha256(utf8ToBytes('sendbloc/group/v1' + creator + salt))).slice(0, 32);
const groupText = g => 'SendBloc group v1\n' + JSON.stringify([g.id, g.h.length, g.v, g.j, g.name, g.members, g.w]);
const passText = (id, depth, from, to) => 'SendBloc group handover v1\n' + JSON.stringify([id, depth, from, to]);
export const signGroup = (me, g) => ({ ...g, z: me.sign(groupText(g)) });
export function newGroup(me, name, others) {
  const s = newId(), members = [me.pub, ...others];
  return signGroup(me, { id: groupId(me.pub, s), c: me.pub, s, h: [], v: 1, j: 1, name, members, w: members.map(() => 1) });
}
export const handOver = (me, g, to) => ({ to, z: me.sign(passText(g.id, g.h.length, me.pub, to)) });
export const adminOf = g => g.h.length ? g.h.at(-1).to : g.c;
const checked = new Set();
function groupOk(g) {
  const n = g.members.length, count = x => Number.isSafeInteger(x) && x > 0;
  if (!/^[0-9a-f]{32}$/.test(g.s) || !isPub(g.c) || groupId(g.c, g.s) !== g.id || !count(g.v) || !count(g.j) || g.h.length > 40) return false;
  if (typeof g.name !== 'string' || !g.name || g.name.length > 60 || !n || n > MAX_GROUP || new Set(g.members).size !== n || !g.members.every(isPub) || g.w.length !== n || !g.w.every(count) || !g.members.includes(adminOf(g))) return false;
  const key = g.z + groupText(g) + JSON.stringify(g.h); // everything the signatures cover
  if (checked.has(key)) return true;
  let from = g.c;
  for (const [i, p] of g.h.entries()) { if (!isPub(p.to) || !signedBy(from, passText(g.id, i, from, p.to), p.z)) return false; from = p.to; }
  if (!signedBy(from, groupText(g), g.z)) return false;
  if (checked.size > 500) checked.clear();
  checked.add(key);
  return true;
}
export const packGroup = g => ({ ...g, c: pack(g.c), z: pack(g.z.slice(2)), members: undefined, m: g.members.map(pack), h: g.h.map(p => ({ to: pack(p.to), z: pack(p.z.slice(2)) })) });
export function readGroup(x) {
  try {
    const g = { id: x.id, c: hexOf(x.c), s: x.s, v: x.v, j: x.j, name: x.name, w: x.w, members: x.m.map(hexOf), z: '0x' + hexOf(x.z), h: x.h.map(p => ({ to: hexOf(p.to), z: '0x' + hexOf(p.z) })) };
    return groupOk(g) ? g : null;
  } catch { return null; }
}
// A later admin beats an earlier one. Two different handovers at the same step can't both be right, so the first one seen stays.
export function newerGroup(old, g) {
  const n = Math.min(old.h.length, g.h.length);
  for (let i = 0; i < n; i++) if (old.h[i].to !== g.h[i].to) return false;
  return g.h.length !== old.h.length ? g.h.length > old.h.length : g.v !== old.v ? g.v > old.v : g.z > old.z;
}
// The link secret comes from the admin's key, so any of their devices can check it. Raising j cancels old links.
export const joinKey = (me, g) => [...hkdf(sha256, me.priv, undefined, `sendbloc/join/v1/${g.id}/${g.j}`, 16)].map(b => ABC[b & 31]).join('');
export const joinLink = (me, g) => `join=${toCode(me.pub)}.${g.id}.${joinKey(me, g)}&n=${encodeURIComponent(g.name)}`;
export function parseJoin(s) {
  const m = s.trim().match(/#join=(sb1[0-9a-z]+)\.([0-9a-f]{32})\.([0-9a-z]{16})(?:&n=([^&\s]*))?$/), admin = m && fromCode(m[1]);
  if (!admin) return null;
  let name = ''; try { name = decodeURIComponent(m[4] || '').slice(0, 60); } catch {}
  return { admin, id: m[2], k: m[3], name };
}
