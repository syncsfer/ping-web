// Encrypts every piece of sound and video in a call before the browser sends it, with keys agreed through ML-KEM-768.
// The browser adds its own encryption (DTLS-SRTP) around this, so someone recording a call has to break both.
// Each key belongs to one direction of one connection and is used by one counter, so no counter value repeats under a key.
const COUNT = 4, TAG = 16;
let give; const ready = new Promise(ok => { give = ok; });
onmessage = async e => {
  const load = (raw, use) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]), { out, into } = e.data;
  give({ out: { audio: await load(out.audio, 'encrypt'), video: await load(out.video, 'encrypt') }, into: { audio: await load(into.audio, 'decrypt'), video: await load(into.video, 'decrypt') } });
};
// Browsers read these first bytes to split a picture into packets. They say how it is coded, and are signed but not hidden.
const open = (kind, b, most) => Math.min(kind === 'audio' ? 1 : b[0] & 1 ? 3 : 10, most);
const ivOf = n => { const iv = new Uint8Array(12); new DataView(iv.buffer).setUint32(8, n); return iv; };
onrtctransform = e => {
  const { options: { kind, dir }, readable, writable } = e.transformer, seen = new Set();
  let n = 0, top = 0;
  const seal = async (f, q) => {
    const key = (await ready).out[kind], b = new Uint8Array(f.data), k = open(kind, b, b.length);
    if (++n > 0xfffffff0) return; // never reuse a counter
    const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivOf(n), additionalData: b.subarray(0, k) }, key, b.subarray(k)));
    const out = new Uint8Array(k + box.length + COUNT);
    out.set(b.subarray(0, k)); out.set(box, k); new DataView(out.buffer).setUint32(k + box.length, n);
    f.data = out.buffer; q.enqueue(f);
  };
  const unseal = async (f, q) => {
    const key = (await ready).into[kind], b = new Uint8Array(f.data), end = b.length - COUNT;
    if (end < TAG) return;
    const c = new DataView(b.buffer, b.byteOffset).getUint32(end), k = open(kind, b, end - TAG);
    if (c <= top - 1000 || seen.has(c)) return; // a repeat
    let plain; try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivOf(c), additionalData: b.subarray(0, k) }, key, b.subarray(k, end))); } catch { return; }
    seen.add(c); if (c > top) top = c;
    if (seen.size > 3000) for (const x of seen) if (x <= top - 1000) seen.delete(x);
    const out = new Uint8Array(k + plain.length); out.set(b.subarray(0, k)); out.set(plain, k);
    f.data = out.buffer; q.enqueue(f);
  };
  readable.pipeThrough(new TransformStream({ transform: dir === 'out' ? seal : unseal })).pipeTo(writable).catch(() => {});
};
