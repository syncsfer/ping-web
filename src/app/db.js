import { encrypt, decrypt, address, recordName } from './crypto.js';
// Local history. Every value is encrypted with a key made from the 12 words. Record names are scrambled with the same
// key, so someone looking through this browser's files can't see who you talk to, and each value is tied to its name.
const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = tx => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
const text = v => new TextEncoder().encode(JSON.stringify(v)), parse = b => JSON.parse(new TextDecoder().decode(b));
const erase = name => wrap(indexedDB.deleteDatabase(name)), rec = (db, mode = 'readonly') => db.transaction('rec', mode).objectStore('rec');
async function openRaw(name, make = true) { // make: false gives null when it doesn't exist
  const q = indexedDB.open(name, 1); let none;
  q.onupgradeneeded = () => { if (make) q.result.createObjectStore('rec'); else { none = true; q.transaction.abort(); } };
  let db; try { db = await wrap(q); } catch (e) { if (none) return null; throw e; }
  db.onversionchange = () => db.close(); // another window is erasing the account
  return db;
}
async function read(db) {
  const s = rec(db), [keys, vals] = await Promise.all([wrap(s.getAllKeys()), wrap(s.getAll())]);
  return keys.map((k, i) => [k, vals[i]]);
}
const lock = async (key, name, value) => { const id = recordName(key, name); return [id, await encrypt(key, text([name, value]), text(id))]; };
const unlock = async (key, id, box) => parse(await decrypt(key, box, text(id)));
// Moves older history over. It's emptied only once the new copy is safely stored, and before the app starts, so that
// nothing deleted later can come back from it. What's already in the new one is never replaced.
async function move(from, db, key, open) {
  const all = await read(from), had = new Set(await wrap(rec(db).getAllKeys())), moved = [];
  for (const [id, box] of all) try { const r = await lock(key, ...await open(id, box)); if (!had.has(r[0])) moved.push(r); } catch {} // a damaged one couldn't be read before either
  if (all.length && !moved.length && !had.size) throw new Error('The saved history couldn’t be read.');
  const tx = db.transaction('rec', 'readwrite', { durability: 'strict' }); for (const [id, box] of moved) tx.objectStore('rec').put(box, id); await done(tx);
  await wrap(rec(from, 'readwrite').clear()).catch(() => {});
}
export async function openDb(me, side) { // side: an alias or temporary identity, which never had the oldest kind
  const name = 'sendbloc4-' + recordName(me.historyKey, 'database').slice(0, 24), before = 'sendbloc3-' + recordName(me.localKey, 'database').slice(0, 24), oldest = 'sendbloc2-' + address(me.pub);
  let key = me.historyKey, db = await openRaw(name), files, left = null; // left: older files that haven't been moved yet
  // Until January 2027 the key came from the wallet key, which a quantum computer could work out from a contact code.
  await navigator.locks.request(name, async () => {
    const from = await openRaw(before, false);
    if (from) try { await move(from, db, key, (id, box) => unlock(me.localKey, id, box)); from.close(); erase(before).catch(() => {}); }
    catch (e) { // no space for a second copy, most likely. The old one is used as it is, and it's tried again next time.
      if (await wrap(rec(db).count())) from.close(); else { db.close(); db = from; key = me.localKey; }
    }
    // From before names were scrambled. The flag is from a version that moved it, but may not have been able to delete it.
    if (side || key === me.localKey) return;
    if (!localStorage.db3) { const first = await openRaw(oldest, false); if (first) { await move(first, db, key, async (k, v) => [k, parse(await decrypt(me.localKey, v))]); first.close(); } }
    // Not waited for: a window still running an earlier version can hold this up. If so, it's tried again next time.
    if (localStorage.db3 !== 'done') { localStorage.db3 = 'moved'; erase(oldest).then(() => { if (localStorage.db3) localStorage.db3 = 'done'; }).catch(() => {}); }
  });
  // Files are kept apart, so that opening the app doesn't load them all. They're moved one at a time while it's in use.
  files = await openRaw((key === me.localKey ? before : name) + '-files'); if (key !== me.localKey) left = await openRaw(before + '-files', false);
  const fileId = (k, n) => recordName(k, 'file:' + n), deleted = new Set(); let closed = false;
  const db4 = {
    async putFile(n, bytes) { deleted.delete(n); const id = fileId(key, n), box = await encrypt(key, bytes, text(id)), tx = files.transaction('rec', 'readwrite'); tx.objectStore('rec').put(box, id); await done(tx); if (left) await wrap(rec(left, 'readwrite').delete(fileId(me.localKey, n))).catch(() => {}); },
    async getFile(n) {
      const id = fileId(key, n), box = await wrap(rec(files).get(id)); if (box) return decrypt(key, box, text(id));
      const was = fileId(me.localKey, n), old = left && await wrap(rec(left).get(was)); if (old) return decrypt(me.localKey, old, text(was));
      const now = await wrap(rec(files).get(id)); return now ? decrypt(key, now, text(id)) : null; // moved between the two looks
    },
    async delFile(n) { deleted.add(n); await wrap(rec(files, 'readwrite').delete(fileId(key, n))); if (left) await wrap(rec(left, 'readwrite').delete(fileId(me.localKey, n))).catch(() => {}); },
    async put(k, value) { const [id, box] = await lock(key, k, value), tx = db.transaction('rec', 'readwrite'); tx.objectStore('rec').put(box, id); await done(tx); },
    async get(k) { const id = recordName(key, k), box = await wrap(rec(db).get(id)); return box ? (await unlock(key, id, box))[1] : null; },
    del: k => wrap(rec(db, 'readwrite').delete(recordName(key, k))),
    async all() {
      const out = new Map();
      // One damaged record shouldn't keep the app from opening.
      for (const [id, box] of await read(db)) try { const [k, v] = await unlock(key, id, box); out.set(k, v); } catch {}
      if (left) moveFiles([...out].flatMap(([k, m]) => k.startsWith('m:') && m.file ? [k.slice(2), 'ids:' + m.id] : [])).catch(() => {}); // what's left is moved next time
      return out;
    },
    async destroy() { closed = true; db.close(); files.close(); left?.close(); for (const n of [before, name]) { await erase(n + '-files'); await erase(n); } },
  };
  async function moveFiles(names) {
    await new Promise(r => setTimeout(r, 3000)); // the app starts first
    for (const n of names) {
      if (closed) return; const was = fileId(me.localKey, n), old = await wrap(rec(left).get(was)); if (!old) continue;
      if (!await wrap(rec(files).getKey(fileId(key, n)))) { let bytes; try { bytes = await decrypt(me.localKey, old, text(was)); } catch { continue; } if (deleted.has(n)) continue; await db4.putFile(n, bytes); if (deleted.has(n)) await db4.delFile(n); await new Promise(r => setTimeout(r, bytes.length > 1e6 ? 500 : 20)); } // storing a large one holds up the screen for a moment
      else await wrap(rec(left, 'readwrite').delete(was));
    }
    if (closed) return; const l = left; left = null; l.close(); await erase(before + '-files'); // what no message has is of no use
  }
  return db4;
}
