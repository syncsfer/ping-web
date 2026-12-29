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
  let n = 1024; while (n < b.length + 4) n *= 2;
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
function envelope(ePriv, epk, box, ct) {
  const now = Math.floor(Date.now() / 1000), blur = new DataView(randomBytes(4).buffer).getUint32(0) % 86400;
  // The public timestamp is moved back by up to a day. Relays that support it delete the event after 30 days.
  const ev = { pubkey: epk, created_at: now - blur, kind: GIFT_WRAP, tags: [['p', box], ['expiration', String(now - blur + 30 * 86400)]], content: b64(concatBytes(new Uint8Array([2]), ct)) };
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
