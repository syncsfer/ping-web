// The history of a program that uses the library: a folder with one file per record. Like in the app, every record is
// encrypted with a key from the wallet and its name is scrambled.
import fs from 'node:fs/promises'; import path from 'node:path';
import { encrypt, decrypt, recordName } from '../app/crypto.js';
const text = v => new TextEncoder().encode(JSON.stringify(v)), parse = b => JSON.parse(new TextDecoder().decode(b));
export const folders = new Map(); // public key -> folder
const held = new Set(), BEAT = 2000, wait = ms => new Promise(r => setTimeout(r, ms)); // the locks this program has, and how often it renews them
export async function openDb(me) {
  const dir = path.join(folders.get(me.pub), recordName(me, 'database').slice(0, 24)), rec = path.join(dir, 'records'), files = path.join(dir, 'files'), lock = path.join(dir, 'lock');
  for (const d of [rec, files]) await fs.mkdir(d, { recursive: true, mode: 0o700 });
  // Two programs in one folder would overwrite each other's history.
  for (let i = 0; ; i++) {
    try { await fs.writeFile(lock, String(process.pid), { flag: 'wx' }); break; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const pid = +await fs.readFile(lock, 'utf8').catch(() => 0); let alive = false; if (pid) try { process.kill(pid, 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; }
    // In a container a program has the same number every time, so after being killed it finds its own here. Another container
    // with this folder could have that number too, but then it's still renewing the lock.
    if (pid === process.pid && !held.has(lock)) { const at = () => fs.stat(lock).then(s => s.mtimeMs, () => 0), was = await at(); await wait(BEAT * 4); const is = await at(); alive = !!is && is !== was; }
    if (alive || i > 3) throw new Error(`Another program (${pid}) is using this wallet in ${folders.get(me.pub)}. Close it, or use another folder.`);
    await fs.rm(lock, { force: true });
  }
  held.add(lock); const beat = setInterval(() => { const t = new Date(); fs.utimes(lock, t, t).catch(() => {}); }, BEAT); beat.unref();
  // Written next to it and then moved into place, so a crash can't leave half a record. One at a time for each name.
  const turn = new Map(); let n = 0;
  const inTurn = (id, job) => { const p = (turn.get(id) || Promise.resolve()).catch(() => {}).then(job); turn.set(id, p); p.catch(() => {}).then(() => { if (turn.get(id) === p) turn.delete(id); }); return p; };
  const write = (d, id, box) => inTurn(d + id, async () => { const tmp = path.join(d, `${id}.${++n}.tmp`); await fs.writeFile(tmp, box, { mode: 0o600 }); await fs.rename(tmp, path.join(d, id)); });
  const read = async (d, id) => { try { return new Uint8Array(await fs.readFile(path.join(d, id))); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
  const gone = (d, id) => inTurn(d + id, () => fs.rm(path.join(d, id), { force: true })), fileId = key => recordName(me, 'file:' + key);
  return {
    async putFile(key, bytes) { const id = fileId(key); await write(files, id, await encrypt(me.localKey, bytes, text(id))); },
    async getFile(key) { const id = fileId(key), box = await read(files, id); return box ? decrypt(me.localKey, box, text(id)) : null; },
    delFile: key => gone(files, fileId(key)),
    async put(key, value) { const id = recordName(me, key), plain = text([key, value]); await write(rec, id, await encrypt(me.localKey, plain, text(id))); },
    async get(key) { const id = recordName(me, key), box = await read(rec, id); return box ? parse(await decrypt(me.localKey, box, text(id)))[1] : null; },
    del: key => gone(rec, recordName(me, key)),
    async all() {
      const out = new Map();
      for (const id of await fs.readdir(rec)) { if (id.endsWith('.tmp')) { await fs.rm(path.join(rec, id), { force: true }); continue; } try { const [k, v] = parse(await decrypt(me.localKey, await read(rec, id), text(id))); out.set(k, v); } catch {} }
      return out;
    },
    async close() { await Promise.allSettled([...turn.values()]); clearInterval(beat); await fs.rm(lock, { force: true }); held.delete(lock); },
    async destroy() { await Promise.allSettled([...turn.values()]); clearInterval(beat); await fs.rm(dir, { recursive: true, force: true }); held.delete(lock); },
  };
}
