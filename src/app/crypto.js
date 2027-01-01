import { secp256k1, schnorr } from '@noble/curves/secp256k1';
import { bech32 } from '@scure/base';
import { keccak_256 } from '@noble/hashes/sha3';
import { sha256 } from '@noble/hashes/sha2';
import { hkdf } from '@noble/hashes/hkdf';
import { hmac } from '@noble/hashes/hmac';
import { bytesToHex, hexToBytes, utf8ToBytes, concatBytes, randomBytes } from '@noble/hashes/utils';
import { entropyToMnemonic, generateMnemonic, validateMnemonic, mnemonicToSeedSync } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { HDKey } from '@scure/bip32';
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';

const WEEK = 7 * 86400;
const GIFT_WRAP = 1059; // the event kind Nostr apps use for sealed messages, so ours look the same
export const b64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const newId = () => bytesToHex(randomBytes(16));
export const newPhrase = () => generateMnemonic(wordlist);
export const cleanPhrase = p => p.trim().toLowerCase().split(/\s+/).join(' ');
export const validPhrase = p => validateMnemonic(cleanPhrase(p), wordlist);

// People are identified by their compressed wallet public key; the 0x address is derived from it for display.
// It has to be a real point on the curve: a well-formed key that isn't would make every later calculation with it fail.
const points = new Set();
export function isPub(p) {
  if (typeof p !== 'string' || !/^0[23][0-9a-f]{64}$/.test(p)) return false;
  if (points.has(p)) return true;
  try { secp256k1.ProjectivePoint.fromHex(p); } catch { return false; }
  if (points.size > 5000) points.clear();
  points.add(p);
  return true;
}
export function address(pub) {
  return spelled(bytesToHex(keccak_256(secp256k1.ProjectivePoint.fromHex(pub).toRawBytes(false).slice(1)).slice(12)));
}
// The usual spelling of an address, where capitals work as a check for typing mistakes. a: 40 small hex digits
export function spelled(a) {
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

// The 0x address, in small letters, of whoever signed this, or null
export function signerOf(message, sig) {
  try { const b = hexToBytes(sig.slice(2)); return b.length === 65 ? address(secp256k1.Signature.fromCompact(b.slice(0, 64)).addRecoveryBit(b[64] - 27).recoverPublicKey(ethHash(message)).toHex(true)).toLowerCase() : null; } catch { return null; }
}

// Everything is derived from the 12 word phrase, so the same phrase gives the same identity on every device.
export function identity(phrase) {
  const seed = mnemonicToSeedSync(cleanPhrase(phrase)), root = HDKey.fromMasterSeed(seed).derive("m/44'/60'/0'/0"), priv = root.deriveChild(0).privateKey;
  const pairs = {}; let pay;
  return {
    pub: bytesToHex(secp256k1.getPublicKey(priv)), priv,
    // Made from the words, not from the wallet key: a quantum computer could work out that one from the public key.
    kem: ml_kem768.keygen(hkdf(sha256, seed, undefined, 'sendbloc/kem/v1', 64)),
    backupKey: hkdf(sha256, seed, undefined, 'sendbloc/backup/v2', 32), // from the words as well, because backups are kept for years
    historyKey: hkdf(sha256, seed, undefined, 'sendbloc/local/v2', 32), // and what's stored on the device
    localKey: hkdf(sha256, priv, undefined, 'sendbloc/local/v1', 32), // what it was stored with before January 2027, and version 1 backups
    sign: m => sign(priv, m),
    // For payments (see pay.js). Other wallet apps show it as the second account of the same 12 words.
    get pay() { return pay ||= (k => { const shown = address(bytesToHex(secp256k1.getPublicKey(k))); return { priv: k, shown, address: shown.toLowerCase(), sign: m => sign(k, m) }; })(root.deriveChild(1).privateKey); },
    pairSecret: peer => pairs[peer] ||= hkdf(sha256, secp256k1.getSharedSecret(priv, peer).slice(1), undefined, 'sendbloc/pair/v2', 32),
  };
}

// An alias's own 12 words, worked out from the main ones. Its keys say nothing about the main account or other aliases.
export const aliasPhrase = (phrase, tag) => entropyToMnemonic(hkdf(sha256, mnemonicToSeedSync(cleanPhrase(phrase)), undefined, 'sendbloc/alias/v1/' + tag, 16), wordlist);

export const recordName = (key, name) => bytesToHex(hmac(sha256, key, utf8ToBytes('sendbloc/record/v1/' + name))).slice(0, 40);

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

// Post-quantum protection. Messages have two locks, and the key needs both: the wallet key exchange (secp256k1) and
// ML-KEM-768 (FIPS 203). Someone recording messages now to open them with a future quantum computer is stopped by the
// second, and a flaw in the newer one still leaves the first. Signatures are still secp256k1 only.
const KEM = 1088; // bytes of ML-KEM ciphertext in every event
// Everything that isn't a message carries one for a throwaway key, so it looks the same.
const filler = () => ml_kem768.encapsulate(ml_kem768.keygen().publicKey).cipherText;
const hybridKey = (ecdh, shared, epk, to, kemPub, ct) => hkdf(sha256, concatBytes(ecdh, shared), sha256(concatBytes(hexToBytes(epk + to), kemPub, ct)), 'sendbloc/message/v3', 32);
export const isKem = k => { try { ml_kem768.encapsulate(k); return k.length === 1184; } catch { return false; } };

// Calls. Whoever makes the offer sends a brand new ML-KEM key, the other side answers with a secret locked to it, and both
// throw everything away when the call ends. So not even someone who later gets the 12 words can open a recorded call.
export const callOffer = () => ml_kem768.keygen();
export function callAnswer(ek) { if (!isKem(ek)) throw new Error('Bad call key'); return ml_kem768.encapsulate(ek); }
export const callOpen = (ct, eph) => ml_kem768.decapsulate(ct, eph.secretKey);
// Bound to this call, these two people and this exchange. from and kind give each stream a key of its own.
export function callKeys(shared, { id, offerer, answerer, ek, ct }) {
  const salt = sha256(concatBytes(hexToBytes(id + offerer + answerer), ek, ct));
  return (from, kind) => hkdf(sha256, shared, salt, `sendbloc/call/v1/${from}/${kind}`, 32);
}
// The same 40 digits on both sides, only if each has the other's real keys, the quantum-safe ones included.
export function safetyCode(a, aKem, b, bKem) {
  const h = hkdf(sha256, concatBytes(...[[a, aKem], [b, bKem]].sort((x, y) => x[0] < y[0] ? -1 : 1).flatMap(([p, k]) => [hexToBytes(p), k])), undefined, 'sendbloc/safety/v1', 64);
  return digits(h);
}
export const digits = h => Array.from({ length: 8 }, (_, i) => String(new DataView(h.buffer, h.byteOffset + i * 8).getBigUint64(0) % 100000n).padStart(5, '0')).join(' ');

// A key card publishes someone's ML-KEM key, signed by their wallet, where only people with their contact code can look.
const cardText = kemPub => 'SendBloc quantum-safe key v1\n' + bytesToHex(kemPub);
const cardKey = pub => hkdf(sha256, hexToBytes(pub), undefined, 'sendbloc/card/key/v1', 32);
export const cardBox = pub => label(hexToBytes(pub), 'sendbloc/card/box/v1');
export async function sealCard(me) {
  const k = me.kem.publicKey;
  return sealed(cardBox(me.pub), cardKey(me.pub), concatBytes(hexToBytes(me.sign(cardText(k)).slice(2)), k));
}
export async function openCard(pub, ev) {
  const b = await unsealed(cardKey(pub), ev), k = b.slice(65);
  if (b.length !== 65 + 1184 || !signedBy(pub, cardText(k), '0x' + bytesToHex(b.slice(0, 65))) || !isKem(k)) throw new Error('Not their key');
  return k;
}
// Notes that aren't messages: key cards, invite codes and quick login.
async function sealed(box, key, bytes, days) {
  const ePriv = secp256k1.utils.randomPrivateKey(), epk = bytesToHex(schnorr.getPublicKey(ePriv));
  return envelope(ePriv, epk, box, concatBytes(filler(), await encrypt(key, pad(bytes), hexToBytes(epk))), days, 3);
}
async function unsealed(key, ev) {
  const raw = unb64(ev.content);
  if (raw[0] === 3) return unpad(await decrypt(key, raw.slice(1 + KEM), hexToBytes(ev.pubkey)));
  return unpad(await decrypt(key, raw.slice(1), hexToBytes(ev.pubkey))); // made before version 3
}

// Each event is signed by a key used once and thrown away. The real sender and their wallet
// signature are inside the ciphertext.
// kemPub is missing only for people whose app is too old to have published one.
export async function seal(me, to, box, { id, ts, body }, kemPub) {
  const ePriv = secp256k1.utils.randomPrivateKey(), epk = bytesToHex(schnorr.getPublicKey(ePriv));
  const inner = { id, from: me.pub, ts, body };
  inner.sig = me.sign(digest(to, epk, inner));
  const plain = pad(utf8ToBytes(JSON.stringify(inner))), aad = hexToBytes(epk);
  if (!kemPub) return envelope(ePriv, epk, box, await encrypt(messageKey(ePriv, to, epk, to), plain, aad), 30, 2);
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(kemPub);
  const key = hybridKey(secp256k1.getSharedSecret(ePriv, to).slice(1), sharedSecret, epk, to, kemPub, cipherText);
  return envelope(ePriv, epk, box, concatBytes(cipherText, await encrypt(key, plain, aad)), 30, 3);
}
function envelope(ePriv, epk, box, ct, days = 30, version, until) { // until: ends then, in ms, instead of after so many days
  const now = Math.floor(Date.now() / 1000), blur = new DataView(randomBytes(4).buffer).getUint32(0) % 86400;
  // The public timestamp is moved back by up to a day. Relays that support it delete the event after 30 days.
  const ev = { pubkey: epk, created_at: now - blur, kind: GIFT_WRAP, tags: [['p', box], ['expiration', String(until ? Math.floor(until / 1000) : now - blur + days * 86400)]], content: b64(concatBytes(new Uint8Array([version]), ct)) };
  const h = eventHash(ev);
  return { id: bytesToHex(h), ...ev, sig: bytesToHex(schnorr.sign(h, ePriv)) };
}
const eventHash = e => sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
// Whether an event is what its id says. Checked before an id is remembered, or a relay could send junk under a real
// message's id and have the real one ignored.
const genuine = new WeakSet();
export function isEvent(ev) {
  try {
    if (genuine.has(ev)) return true;
    if (typeof ev.content !== 'string' || ev.content.length > 100000 || bytesToHex(eventHash(ev)) !== ev.id || !schnorr.verify(ev.sig, ev.id, ev.pubkey)) return false;
    genuine.add(ev); return true;
  } catch { return false; }
}
export const isHybrid = ev => typeof ev.content === 'string' && /^A[w-z0-9+/]/.test(ev.content); // first byte is 3
export async function open(me, ev) {
  if (!isEvent(ev)) throw new Error('Bad event');
  const raw = unb64(ev.content);
  let plain;
  if (raw[0] === 3) {
    const ct = raw.slice(1, 1 + KEM), key = hybridKey(secp256k1.getSharedSecret(me.priv, '02' + ev.pubkey).slice(1), ml_kem768.decapsulate(ct, me.kem.secretKey), ev.pubkey, me.pub, me.kem.publicKey, ct);
    plain = await decrypt(key, raw.slice(1 + KEM), hexToBytes(ev.pubkey));
  } else if (raw[0] === 2) plain = await decrypt(messageKey(me.priv, '02' + ev.pubkey, ev.pubkey, me.pub), raw.slice(1), hexToBytes(ev.pubkey));
  else throw new Error('Unknown message version');
  const m = JSON.parse(new TextDecoder().decode(unpad(plain)));
  if (!isPub(m.from) || !signedBy(m.from, digest(me.pub, ev.pubkey, m), m.sig)) throw new Error('Bad sender signature');
  return m;
}

// The recovery phrase is kept on the device encrypted under the user's password.
export const passwordKey = (password, salt) => stretch(password.normalize('NFKC'), salt, 256);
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
// Names that could be used to pose as us aren't allowed.
const RESERVED = /^(send_?bloc.*|support|admin|administrator|official|security|system|you)$/;
export const validName = u => typeof u === 'string' && /^[a-z][a-z0-9_]{2,19}$/.test(u) && !RESERVED.test(u);
// Without invisible characters that can turn text around and make a name read as something else.
// Without characters that are invisible, turn text around or pile up over other lines
export const cleanName = s => String(s).replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/[\p{Cc}\u115f\u1160\u3164\uffa0\u2800\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '').slice(0, 60);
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
// k signs the copies and can do nothing else. It is kept so that turning quick login off can ask relays to delete them.
export const newSigner = () => bytesToHex(secp256k1.utils.randomPrivateKey());
export const signerPub = k => bytesToHex(schnorr.getPublicKey(k));
export function eraseEvent(k, ids) {
  const ev = { pubkey: signerPub(k), created_at: Math.floor(Date.now() / 1000), kind: 5, tags: [...ids.map(id => ['e', id]), ['k', String(GIFT_WRAP)]], content: '' }, h = eventHash(ev);
  return { id: bytesToHex(h), ...ev, sig: bytesToHex(schnorr.sign(h, k)) };
}
// One piece of a file, already locked. All pieces of a file share a signing key, used for nothing else.
export const wrapPiece = (k, box, ct, until) => envelope(hexToBytes(k), signerPub(k), box, ct, 30, 3, until);
// The card of a drop and the notes about it, padded and tied to the key that signs them.
export const wrapDrop = async (k, box, lock, bytes, until) => wrapPiece(k, box, await encrypt(lock, pad(bytes), hexToBytes(signerPub(k))), until);
export const unwrapDrop = async (lock, ev) => unpad(await decrypt(lock, pieceOf(ev), hexToBytes(ev.pubkey)));
export const pieceOf = ev => unb64(ev.content).slice(1);
export function sealQuick({ box, copy, k }) {
  const ePriv = k ? hexToBytes(k) : secp256k1.utils.randomPrivateKey();
  return envelope(ePriv, bytesToHex(schnorr.getPublicKey(ePriv)), box, concatBytes(filler(), unb64(copy)), 365, 3);
}
export const quickBox = secret => label(secret, 'sendbloc/quick/box/v1');
export async function openQuick(secret, ev) {
  const raw = unb64(ev.content), p = new TextDecoder().decode(unpad(await decrypt(hkdf(sha256, secret, undefined, 'sendbloc/quick/key/v1', 32), raw.slice(raw[0] === 3 ? 1 + KEM : 1))));
  if (!validPhrase(p)) throw new Error('Not a phrase');
  return p;
}
export async function inviteKeys({ u, tag }) {
  const b = await stretch(u + '.' + tag, utf8ToBytes('sendbloc/invite/v1'), 512);
  return { box: label(b.slice(0, 32), 'sendbloc/invite/v1'), key: b.slice(32) };
}
export const sealInvite = ({ box, key }, pub) => sealed(box, key, utf8ToBytes(JSON.stringify({ pub })));
export async function openInvite(invite, key, ev) {
  const { pub } = JSON.parse(new TextDecoder().decode(await unsealed(key, ev)));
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
// A room is a group with an end. The time is part of the random number that the id is a fingerprint of, so nobody can change
// it afterwards, not even the admin, and versions that don't know about rooms see an ordinary group.
const ROOM = '5e4db10c';
export function roomEnd(g) { const s = String(g?.s); if (!s.startsWith(ROOM)) return 0; const t = parseInt(s.slice(8, 20), 16); return t > 17e11 && t < 1e13 ? t : 0; }
export function newGroup(me, name, others, ends) {
  const s = ends ? ROOM + ends.toString(16).padStart(12, '0') + newId().slice(0, 12) : newId(), members = [me.pub, ...others];
  return signGroup(me, { id: groupId(me.pub, s), c: me.pub, s, h: [], v: 1, j: 1, name, members, w: members.map(() => 1) });
}
export const handOver = (me, g, to) => ({ to, z: me.sign(passText(g.id, g.h.length, me.pub, to)) });
export const adminOf = g => g.h.length ? g.h.at(-1).to : g.c;
const checked = new Set();
function groupOk(g) {
  const n = g.members.length, count = x => Number.isSafeInteger(x) && x > 0;
  if (!/^[0-9a-f]{32}$/.test(g.s) || !isPub(g.c) || groupId(g.c, g.s) !== g.id || !count(g.v) || !count(g.j) || g.v > 1e6 || g.j > 1e6 || g.h.length > 40) return false;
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
export const joinLink = (me, g) => `join=${toCode(me.pub)}.${g.id}.${joinKey(me, g)}&n=${encodeURIComponent(g.name)}${roomEnd(g) ? '&x=' + roomEnd(g) : ''}`;
export function parseJoin(s) {
  const m = s.trim().match(/#join=(sb1[0-9a-z]+)\.([0-9a-f]{32})\.([0-9a-z]{16})(?:&n=([^&\s]*))?(?:&x=(\d{13}))?$/), admin = m && fromCode(m[1]);
  if (!admin) return null;
  let name = ''; try { name = cleanName(decodeURIComponent(m[4] || '')); } catch {}
  return { admin, id: m[2], k: m[3], name, ...(m[5] && { x: +m[5] }) };
}
