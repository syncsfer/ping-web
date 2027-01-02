// Keeps the recovery phrase on this device, encrypted, and opens it one of three ways:
// device   a key the browser holds and won't export. Opens by itself.
// passkey  a secret from Face ID, fingerprint or the screen lock (WebAuthn PRF).
// password a key stretched from a password.
import * as C from './crypto.js';
const bytes = n => crypto.getRandomValues(new Uint8Array(n)), text = b => new TextDecoder().decode(b), KEYS = 'sendbloc-device';
const read = () => JSON.parse(localStorage.vault || 'null');
export const hasVault = () => !!localStorage.vault;
export const vaultMode = () => { const v = read(); return v && (v.mode || 'password'); };

const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function keys(mode, run) {
  const q = indexedDB.open(KEYS, 1); q.onupgradeneeded = () => q.result.createObjectStore('k');
  const db = await wrap(q);
  try { return await wrap(run(db.transaction('k', mode).objectStore('k'))); } finally { db.close(); }
}

export async function canPasskey() {
  try {
    if (!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) return false;
    const caps = await PublicKeyCredential.getClientCapabilities?.();
    return caps?.['extension:prf'] !== false;
  } catch { return false; }
}
const secretOf = cred => cred.getClientExtensionResults().prf?.results?.first;
// The same for everyone, so a passkey gives the same secret on each of its owner's devices.
const SALT = new TextEncoder().encode('sendbloc/passkey/v1');
async function askPasskey(id, salt) { return (await getPasskey([{ type: 'public-key', id, transports: ['internal'] }], salt)).key; }
async function getPasskey(allowCredentials, salt) {
  let cred;
  try { cred = await navigator.credentials.get({ publicKey: { challenge: bytes(32), allowCredentials, userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } }); }
  catch { throw new Error('That didn’t work. Try again, or use your 12 words.'); }
  const s = secretOf(cred); if (!s) throw new Error('This device can’t open SendBloc that way. Use your 12 words, then choose another option.');
  return { id: C.b64(new Uint8Array(cred.rawId)), key: new Uint8Array(s) };
}
async function newPasskey(phrase) {
  const salt = SALT, a = C.address(C.identity(phrase).pub), name = `SendBloc ${a.slice(0, 6)}…${a.slice(-4)}`;
  let cred;
  try {
    cred = await navigator.credentials.create({ publicKey: { rp: { name: 'SendBloc' }, user: { id: bytes(16), name, displayName: name }, challenge: bytes(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' }, extensions: { prf: { eval: { first: salt } } } } });
  } catch { throw new Error('Nothing was set up. Try again or choose another option.'); }
  if (!cred.getClientExtensionResults().prf?.enabled && !secretOf(cred)) throw new Error('This device doesn’t support that yet. Choose another option.');
  const id = new Uint8Array(cred.rawId), s = secretOf(cred);
  return { salt, id, key: s ? new Uint8Array(s) : await askPasskey(id, salt) };
}

// One passkey per account on this device, shared by quick login and by opening with a fingerprint.
async function myPasskey(phrase) {
  const had = localStorage.passkey;
  if (had) return { id: C.unb64(had), salt: SALT, key: await askPasskey(C.unb64(had), SALT) };
  const p = await newPasskey(phrase);
  localStorage.passkey = C.b64(p.id);
  return p;
}
export const forgetQuick = () => { for (const k of ['quick', 'passkey', 'quickAsked']) localStorage.removeItem(k); };
export const quickOn = () => !!localStorage.quick;
export async function turnOnQuick(phrase) { localStorage.quick = JSON.stringify({ ...await C.quickCopy((await myPasskey(phrase)).key, phrase), k: C.newSigner(), at: 0 }); }
export async function turnOffQuick() {
  localStorage.removeItem('quick');
  if (vaultMode() === 'passkey') return;
  const id = localStorage.passkey; localStorage.removeItem('passkey');
  try { await PublicKeyCredential.signalUnknownCredential({ rpId: location.hostname, credentialId: id.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }); } catch {} // not every browser can delete it
}
// Asks for any SendBloc passkey, then fetches the words it protects. find(box, check) searches the relays.
export async function quickLogin(find) {
  const { id, key } = await getPasskey([], SALT), phrase = await find(C.quickBox(key), ev => C.openQuick(key, ev));
  localStorage.passkey = id; localStorage.quick = JSON.stringify({ ...await C.quickCopy(key, phrase), k: C.newSigner(), at: 0 });
  return phrase;
}

export async function saveVault(mode, phrase, password) {
  const plain = new TextEncoder().encode(C.cleanPhrase(phrase));
  let v;
  if (mode === 'device') {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), iv = bytes(12);
    const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    await keys('readwrite', s => s.put(key, 'key'));
    v = { mode, iv: C.b64(iv), box: C.b64(box) };
  } else if (mode === 'passkey') {
    const p = await myPasskey(phrase);
    v = { mode, id: C.b64(p.id), salt: C.b64(p.salt), box: C.b64(await C.encrypt(p.key, plain)) };
  } else v = { mode: 'password', ...await C.lockPhrase(phrase, password) };
  localStorage.vault = JSON.stringify(v);
  if (mode !== 'device') await dropKey();
}
export async function openVault(password) {
  const v = read(), mode = vaultMode();
  if (mode === 'password') return C.unlockPhrase(v, password);
  if (mode === 'passkey') return text(await C.decrypt(await askPasskey(C.unb64(v.id), C.unb64(v.salt)), C.unb64(v.box)));
  try { return text(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: C.unb64(v.iv) }, await keys('readonly', s => s.get('key')), C.unb64(v.box))); }
  catch { throw new Error('This device’s key is missing. Sign in with your 12 words.'); }
}
const dropKey = () => wrap(indexedDB.deleteDatabase(KEYS)).catch(() => {});
export async function clearVault() { localStorage.removeItem('vault'); localStorage.removeItem('offered'); for (const k of ['guest', 'greeted', 'receipts', 'told', 'alerts', 'alertNames', 'alertsAsked', 'wakeOthers', 'closedAsked', 'money', 'backupAt', 'quick', 'quickAsked', 'passkey', 'calls', 'callsTold', 'groupCallsTold', 'db3', 'relays', 'theme', 'testPay', 'realPay', 'hideSum']) localStorage.removeItem(k); await dropKey(); }
