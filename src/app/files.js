// Photos, voice messages and files. A file is locked with a new random key and cut into pieces of one size. Each piece is
// stored on the relays in a mailbox of its own that can only be worked out from that key, and the key travels inside the
// ordinary encrypted message. So relays hold pieces they can't open. They do see that pieces were stored, and how many.
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils';
import * as C from './crypto.js';
import { foundAt, piecesFrom, piecesTo } from './relays.js';

export const MAX_FILE = 20 * 1024 * 1024, PIECE = 23000; // some relays refuse events above 32 KB
export const MAX_VOICE = 300, SMALL = 1536 * 1024; // photos and voice messages up to this size are collected without asking
export const canRecord = !!globalThis.MediaRecorder && !!navigator.mediaDevices?.getUserMedia;
const LARGE = 230; // pieces. Files above this are kept on two relays instead of three
export const VIDEO = ['video/mp4', 'video/quicktime', 'video/webm'];
const VOICE = ['audio/mp4', 'audio/webm', 'audio/ogg'], VOICE_BYTES = 32000;
const piecesOf = size => Math.ceil(size / PIECE), derive = (key, info) => hkdf(sha256, key, undefined, 'sendbloc/file/v1/' + info, 32);
const label = (i, of) => utf8ToBytes(i + '/' + of);
export const boxOf = (key, i) => bytesToHex(derive(key, 'box/' + i));
const wait = ms => new Promise(r => setTimeout(r, ms));

// Keeps the ending, which says what kind of file it is.
export function fileName(s) {
  const n = String(s || '').replace(/[\p{Cc}\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff/\\:*?"<>|]/gu, '').replace(/^[.\s]+/, ''), dot = n.lastIndexOf('.'), end = dot > 0 && n.length - dot <= 12 ? n.slice(dot) : '';
  return n.slice(0, n.length - end.length).slice(0, 80) + end || 'file';
}
// What the other side is told, and the only parts of it we accept.
export function wire(f) { const { kind, k, s, h, n, t, x, y, d } = f; return JSON.parse(JSON.stringify({ kind, k, s, h, n, t, x, y, d })); }
export function readFile(f) {
  const whole = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max;
  if (!f || typeof f !== 'object' || !whole(f.s, MAX_FILE) || typeof f.k !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(f.k) || typeof f.h !== 'string' || !/^[0-9a-f]{64}$/.test(f.h)) return null;
  const base = { k: f.k, s: f.s, h: f.h };
  if (f.kind === 'photo' && whole(f.x, 4096) && whole(f.y, 4096)) return { kind: 'photo', ...base, x: f.x, y: f.y };
  if (f.kind === 'voice' && VOICE.includes(f.t) && whole(f.d, MAX_VOICE + 5)) return { kind: 'voice', ...base, t: f.t, d: f.d };
  if (f.kind === 'video' && VIDEO.includes(f.t)) return { kind: 'video', ...base, t: f.t, n: fileName(f.n) };
  return { kind: 'file', ...base, n: fileName(f.n) };
}
export const size = n => n < 1000 ? n + ' bytes' : n < 1e6 ? Math.round(n / 1000) + ' KB' : (n / 1e6).toFixed(1) + ' MB';
export const ending = f => f.kind === 'photo' ? 'photo.jpg' : f.kind === 'voice' ? 'voice.' + { 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg' }[f.t] : f.n;
// Shown by versions of SendBloc that can't open files yet.
export const oldText = f => ({ photo: 'Photo', voice: 'Voice message', video: 'Video', file: 'File: ' + f.n })[f.kind] + ' (update SendBloc to open it)';
export const describe = (kind, bytes, more) => ({ kind, k: C.b64(randomBytes(32)), s: bytes.length, h: bytesToHex(sha256(bytes)), ...more });

async function each(n, at, job) {
  let next = 0, failed;
  await Promise.all(Array.from({ length: Math.min(at, n) }, async () => { while (next < n && !failed) { const i = next++; try { await job(i); } catch (e) { failed = e; } } }));
  if (failed) throw failed;
}
// sent collects the signing key and event ids, so that the pieces can be erased from the relays later.
export async function upload(pool, f, bytes, sent, moved, stopped) {
  const key = C.unb64(f.k), home = boxOf(key, 0), lock = derive(key, 'key'), of = piecesOf(f.s); let n = 0;
  sent.at ||= []; const done = new Set(sent.done); n = done.size; // carries on where a broken upload stopped
  await each(of, of > LARGE ? 8 : 4, async i => {
    if (stopped() || done.has(i)) return;
    const piece = new Uint8Array(PIECE); piece.set(bytes.subarray(i * PIECE, (i + 1) * PIECE));
    const ev = C.wrapPiece(sent.k, boxOf(key, i), await C.encrypt(lock, piece, label(i, of)), sent.until);
    sent.ids.push(ev.id);
    for (let tries = 0; ; tries++) {
      try { await pool.store(ev, of > LARGE ? 2 : 3, piecesTo(home, of > LARGE, i), sent.at); break; } catch (e) { if (tries >= (e.message === 'No connection.' ? 1 : 3) || stopped()) throw e; await wait(4000 * 2 ** tries); } // public relays limit how fast we may go
    }
    (sent.done ||= []).push(i); moved(++n / of);
  });
}
export const pieceRelays = f => { const key = boxOf(C.unb64(f.k), 0), { main, old } = piecesTo(key, true, 0); return [...main, ...old]; };
export async function download(pool, f, moved, ids) { // ids: collects the events they came in
  const key = C.unb64(f.k), home = boxOf(key, 0), seen = {}, lock = derive(key, 'key'), of = piecesOf(f.s), out = new Uint8Array(of * PIECE); let n = 0;
  await each(of, of > LARGE ? 8 : 4, async i => {
    const got = await pool.collect({ kinds: [1059], '#p': [boxOf(key, i)] }, piecesFrom(home, of > LARGE, i, seen), async (ev, url) => {
      const b = await C.decrypt(lock, C.pieceOf(ev), label(i, of)); if (b.length !== PIECE) throw new Error('Bad piece'); ids?.push(ev.id); foundAt(home, url, seen); return b;
    });
    if (!got) throw new Error(pool.up ? 'It’s no longer available.' : 'No connection.');
    out.set(got, i * PIECE); moved(++n / of);
  });
  const bytes = out.slice(0, f.s);
  if (bytesToHex(sha256(bytes)) !== f.h) throw new Error('It arrived damaged.');
  return bytes;
}

// Records until finish() or cancel(). Stops by itself at the longest allowed length and then waits to be sent.
export async function record(onEnd) {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Microphone access is off. Allow it for SendBloc in your browser or device settings.' : e.name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone couldn’t start. Close other apps using it and try again.'); }
  const off = () => stream.getTracks().forEach(t => t.stop());
  try {
    // MP4 first, because every browser can play it
    const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: VOICE_BYTES }), parts = [], began = Date.now(); let ended = 0;
    const over = new Promise(ok => { mr.onstop = () => { ended = Date.now(); clearTimeout(limit); off(); ok(); onEnd(); }; });
    mr.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    const limit = setTimeout(() => mr.stop(), MAX_VOICE * 1000);
    mr.start(1000);
    const seconds = () => ((ended || Date.now()) - began) / 1000, stop = () => { if (mr.state !== 'inactive') mr.stop(); return over; };
    return { seconds, get ended() { return !!ended; }, cancel: stop,
      async finish() { await stop(); const t = (mr.mimeType || type || '').split(';')[0]; if (!VOICE.includes(t)) throw new Error('This browser can’t record voice messages.'); return { bytes: new Uint8Array(await new Blob(parts).arrayBuffer()), t, d: Math.min(MAX_VOICE, Math.max(1, Math.round(seconds()))) }; } };
  } catch (e) { off(); throw e; }
}
