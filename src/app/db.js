import { encrypt, decrypt, address } from './crypto.js';
// Local history. Every value is encrypted with a key derived from the wallet.
const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function openDb(me) {
  const name = 'sendbloc2-' + address(me.pub);
  const q = indexedDB.open(name, 1);
  q.onupgradeneeded = () => q.result.createObjectStore('rec');
  const db = await wrap(q);
  const store = mode => db.transaction('rec', mode).objectStore('rec');
  return {
    async put(key, value) {
      const box = await encrypt(me.localKey, new TextEncoder().encode(JSON.stringify(value)));
      const tx = db.transaction('rec', 'readwrite');
      tx.objectStore('rec').put(box, key);
      await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
    },
    del: key => wrap(store('readwrite').delete(key)),
    async all() {
      const s = store('readonly');
      const [keys, vals] = await Promise.all([wrap(s.getAllKeys()), wrap(s.getAll())]);
      const out = new Map();
      for (let i = 0; i < keys.length; i++) out.set(keys[i], JSON.parse(new TextDecoder().decode(await decrypt(me.localKey, vals[i]))));
      return out;
    },
    destroy() { db.close(); return wrap(indexedDB.deleteDatabase(name)); },
  };
}
