import { secp256k1 } from '@noble/curves/secp256k1';
import { x25519 } from '@noble/curves/ed25519';
import { keccak_256 } from '@noble/hashes/sha3';
import { sha256 } from '@noble/hashes/sha2';
import { hkdf } from '@noble/hashes/hkdf';
import { bytesToHex, hexToBytes, utf8ToBytes, concatBytes, randomBytes } from '@noble/hashes/utils';
import { generateMnemonic, validateMnemonic, mnemonicToSeedSync } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { HDKey } from '@scure/bip32';

const PAD = 256;
export const b64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const newId = () => bytesToHex(randomBytes(16));
export const newPhrase = () => generateMnemonic(wordlist);
export const cleanPhrase = p => p.trim().toLowerCase().split(/\s+/).join(' ');
export const validPhrase = p => validateMnemonic(cleanPhrase(p), wordlist);

const pubToAddress = raw65 => '0x' + bytesToHex(keccak_256(raw65.slice(1)).slice(12));
function ethHash(message) {
  const m = utf8ToBytes(message);
  return keccak_256(concatBytes(utf8ToBytes('\x19Ethereum Signed Message:\n' + m.length), m));
}
function sign(priv, message) {
  const s = secp256k1.sign(ethHash(message), priv);
  return '0x' + bytesToHex(s.toCompactRawBytes()) + (27 + s.recovery).toString(16);
}
export function signedBy(address, message, sig) {
  try {
    const b = hexToBytes(sig.slice(2));
    if (b.length !== 65) return false;
    const pub = secp256k1.Signature.fromCompact(b.slice(0, 64)).addRecoveryBit(b[64] - 27).recoverPublicKey(ethHash(message));
    return pubToAddress(pub.toRawBytes(false)) === address;
  } catch { return false; }
}

// Accepts lowercase or correctly checksummed (EIP-55) addresses; returns lowercase, or null when mistyped.
export function checksum(address) {
  const a = address.slice(2), h = bytesToHex(keccak_256(utf8ToBytes(a)));
  return '0x' + [...a].map((c, i) => parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c).join('');
}
export function parseAddress(s) {
  s = s.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(s)) return null;
  const low = s.toLowerCase();
  return s === low || s === checksum(low) ? low : null;
}

// Everything is derived from the 12 word phrase, so the same phrase gives the same identity on every device.
export function identity(phrase) {
  const priv = HDKey.fromMasterSeed(mnemonicToSeedSync(cleanPhrase(phrase))).derive("m/44'/60'/0'/0/0").privateKey;
  const address = pubToAddress(secp256k1.getPublicKey(priv, false));
  const boxPriv = hkdf(sha256, priv, undefined, 'sendbloc/x25519/v1', 32);
  const pub = bytesToHex(x25519.getPublicKey(boxPriv));
  return {
    address, boxPriv, pub,
    localKey: hkdf(sha256, priv, undefined, 'sendbloc/local/v1', 32),
    keySig: sign(priv, `SendBloc key v1\n${address}\n${pub}`),
    sign: m => sign(priv, m),
    proof(purpose) { const ts = Date.now(); return { address, ts, sig: sign(priv, `SendBloc ${purpose} v1\n${address}\n${ts}`) }; },
  };
}
export const verifyKey = (address, { pub, sig }) => signedBy(address, `SendBloc key v1\n${address}\n${pub}`, sig);

async function aes(key, usage) { return crypto.subtle.importKey('raw', key, 'AES-GCM', false, [usage]); }
export async function encrypt(key, bytes, aad = new Uint8Array()) {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, await aes(key, 'encrypt'), bytes));
  return concatBytes(iv, ct);
}
export async function decrypt(key, box, aad = new Uint8Array()) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(0, 12), additionalData: aad }, await aes(key, 'decrypt'), box.slice(12)));
}

function pad(b) {
  const out = new Uint8Array(Math.ceil((b.length + 4) / PAD) * PAD);
  new DataView(out.buffer).setUint32(0, b.length);
  out.set(b, 4);
  return out;
}
const unpad = b => b.slice(4, 4 + new DataView(b.buffer, b.byteOffset).getUint32(0));

const digest = (to, epk, m) => 'SendBloc message v1\n' + bytesToHex(sha256(utf8ToBytes(JSON.stringify([to, epk, m.id, m.from, m.body]))));
function messageKey(priv, theirPub, epk, toPub) {
  return hkdf(sha256, x25519.getSharedSecret(priv, theirPub), concatBytes(epk, toPub), 'sendbloc/message/v1', 32);
}

// One-time sender key per message. The sender's address and wallet signature travel inside the
// ciphertext, so the relay does not see who sent it and the recipient can prove who did.
export async function seal(me, to, toPubHex, id, body) {
  const ePriv = x25519.utils.randomPrivateKey(), epk = x25519.getPublicKey(ePriv), toPub = hexToBytes(toPubHex);
  const inner = { id, from: me.address, body };
  inner.sig = me.sign(digest(to, bytesToHex(epk), inner));
  const box = await encrypt(messageKey(ePriv, toPub, epk, toPub), pad(utf8ToBytes(JSON.stringify(inner))), epk);
  return b64(concatBytes(new Uint8Array([1]), epk, box));
}
export async function open(me, env) {
  const raw = unb64(env);
  if (raw[0] !== 1) throw new Error('Unknown message version');
  const epk = raw.slice(1, 33);
  const plain = await decrypt(messageKey(me.boxPriv, epk, epk, hexToBytes(me.pub)), raw.slice(33), epk);
  const m = JSON.parse(new TextDecoder().decode(unpad(plain)));
  if (!signedBy(m.from, digest(me.address, bytesToHex(epk), m), m.sig)) throw new Error('Bad sender signature');
  return m;
}

// The recovery phrase is kept on the device encrypted under the user's password.
async function passwordKey(password, salt) {
  const k = await crypto.subtle.importKey('raw', utf8ToBytes(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, k, 256));
}
export async function lockPhrase(phrase, password) {
  const salt = randomBytes(16);
  return { salt: b64(salt), box: b64(await encrypt(await passwordKey(password, salt), utf8ToBytes(cleanPhrase(phrase)))) };
}
export async function unlockPhrase(v, password) {
  try { return new TextDecoder().decode(await decrypt(await passwordKey(password, unb64(v.salt)), unb64(v.box))); }
  catch { throw new Error('Wrong password.'); }
}
