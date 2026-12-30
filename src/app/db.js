import { encrypt, decrypt, address, recordName } from './crypto.js';
// Local history. Every value is encrypted with a key derived from the wallet. Record names are scrambled with the same
// key, so someone looking through this browser's files can't see who you talk to, and each value is tied to its name.
const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = tx => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
const text = v => new TextEncoder().encode(JSON.stringify(v)), parse = b => JSON.parse(new TextDecoder().decode(b));
async function openRaw(name) {
  const q = indexedDB.open(name, 1);
  q.onupgradeneeded = () => q.result.createObjectStore('rec');
  const db = await wrap(q);
  db.onversionchange = () => db.close(); // another window is erasing the account
  return db;
}
async function read(db) {
  const s = db.transaction('rec', 'readonly').objectStore('rec');
  const [keys, vals] = await Promise.all([wrap(s.getAllKeys()), wrap(s.getAll())]);
  return keys.map((k, i) => [k, vals[i]]);
}
export async function openDb(me, side) { // side: an alias or temporary identity, which never had older history to move
  const name = 'sendbloc3-' + recordName(me, 'database').slice(0, 24), db = await openRaw(name);
  const lock = async (key, value) => { const id = recordName(me, key); return [id, await encrypt(me.localKey, text([key, value]), text(id))]; };
  const write = async records => { const tx = db.transaction('rec', 'readwrite'); for (const [id, box] of records) tx.objectStore('rec').put(box, id); await done(tx); };
  // History from before names were scrambled. The old copy is deleted only once the new one is safely stored.
  const old = 'sendbloc2-' + address(me.pub);
  if (!side && !localStorage.db3) {
    const from = await openRaw(old), moved = [];
    for (const [k, v] of await read(from)) try { moved.push(await lock(k, parse(await decrypt(me.localKey, v)))); } catch {}
    await write(moved);
    from.close(); localStorage.db3 = 'moved';
  }
  // Not waited for: a window still running an earlier version can hold this up. If so, it's tried again next time.
  if (!side && localStorage.db3 === 'moved') wrap(indexedDB.deleteDatabase(old)).then(() => { if (localStorage.db3) localStorage.db3 = 'done'; }).catch(() => {});
  // Files are kept apart, so that opening the app doesn't load them all.
  const files = await openRaw(name + '-files'), store = mode => files.transaction('rec', mode).objectStore('rec');
  return {
    async putFile(key, bytes) { const id = recordName(me, 'file:' + key), box = await encrypt(me.localKey, bytes, text(id)), tx = files.transaction('rec', 'readwrite'); tx.objectStore('rec').put(box, id); await done(tx); },
    async getFile(key) { const id = recordName(me, 'file:' + key), box = await wrap(store('readonly').get(id)); return box ? decrypt(me.localKey, box, text(id)) : null; },
    delFile: key => wrap(store('readwrite').delete(recordName(me, 'file:' + key))),
    async put(key, value) { await write([await lock(key, value)]); },
    async get(key) { const id = recordName(me, key), box = await wrap(db.transaction('rec', 'readonly').objectStore('rec').get(id)); return box ? parse(await decrypt(me.localKey, box, text(id)))[1] : null; },
    del: key => wrap(db.transaction('rec', 'readwrite').objectStore('rec').delete(recordName(me, key))),
    async all() {
      const out = new Map();
      // One damaged record shouldn't keep the app from opening.
      for (const [id, box] of await read(db)) try { const [k, v] = parse(await decrypt(me.localKey, box, text(id))); out.set(k, v); } catch {}
      return out;
    },
    async destroy() { db.close(); files.close(); await wrap(indexedDB.deleteDatabase(name + '-files')); await wrap(indexedDB.deleteDatabase(name)); },
  };
}
