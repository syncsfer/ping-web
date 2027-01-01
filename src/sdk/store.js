// The history of a program that uses the library: a folder with one file per record. Like in the app, every record is
// encrypted with a key from the 12 words and its name is scrambled.
import fs from 'node:fs/promises'; import path from 'node:path';
import { encrypt, decrypt, recordName as scramble } from '../app/crypto.js';
const text = v => new TextEncoder().encode(JSON.stringify(v)), parse = b => JSON.parse(new TextDecoder().decode(b));
export const folders = new Map(); // public key -> folder
const held = new Set(), BEAT = 2000, wait = ms => new Promise(r => setTimeout(r, ms)); // the locks this program has, and how often it renews them
const exists = f => fs.access(f).then(() => true, () => false), list = d => fs.readdir(d).then(l => l.filter(x => !x.endsWith('.tmp')), () => []);
// Two programs in one folder would overwrite each other's history.
async function take(lock, me) {
  for (let i = 0; ; i++) {
    try { await fs.writeFile(lock, String(process.pid), { flag: 'wx' }); break; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const pid = +await fs.readFile(lock, 'utf8').catch(() => 0); let alive = false; if (pid) try { process.kill(pid, 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; }
    // In a container a program has the same number every time, so after being killed it finds its own here. Another container
    // with this folder could have that number too, but then it's still renewing the lock.
    if (pid === process.pid && !held.has(lock)) { const at = () => fs.stat(lock).then(s => s.mtimeMs, () => 0), was = await at(); await wait(BEAT * 4); const is = await at(); alive = !!is && is !== was; }
    if (alive || i > 3) throw new Error(`Another program (${pid}) is using this wallet in ${folders.get(me.pub)}. Close it, or use another folder.`);
    await fs.rm(lock, { force: true });
  }
  held.add(lock);
}
// Up to version 0.1.0 the key came from the wallet key, which a quantum computer could work out from a contact code. What was stored
// with it is moved before the program starts, and deleted only once all of it is safely stored. Running it again continues it.
async function move(me, from, dir) {
  const lock = path.join(from, 'lock'); await take(lock, me);
  try {
    const names = [], carry = async (sub, name, open) => {
      const id = scramble(me.historyKey, name), to = path.join(dir, sub, id); if (await exists(to)) return;
      const f = await fs.open(to + '.0.tmp', 'w', 0o600); try { await f.writeFile(await encrypt(me.historyKey, await open(), text(id))); await f.sync(); } finally { await f.close(); } await fs.rename(to + '.0.tmp', to);
    };
    const all = await list(path.join(from, 'records')), old = async (sub, id) => decrypt(me.localKey, new Uint8Array(await fs.readFile(path.join(from, sub, id))), text(id));
    for (const id of all) { let plain; try { plain = await old('records', id); } catch (e) { if (e.code) throw e; continue; } const [k, v] = parse(plain); names.push(...k.startsWith('m:') && v.file ? [k.slice(2), 'ids:' + v.id] : []); await carry('records', k, async () => plain); }
    if (all.length && !(await list(path.join(dir, 'records'))).length) throw new Error('The saved history couldn’t be read.');
    for (const n of names) { const id = scramble(me.localKey, 'file:' + n); if (await exists(path.join(from, 'files', id))) try { await carry('files', 'file:' + n, () => old('files', id)); } catch (e) { if (e.code) throw e; } } // a damaged one couldn't be opened before either
  } catch (e) { await fs.rm(lock, { force: true }); held.delete(lock); throw e; }
  await fs.rm(from, { recursive: true, force: true }); held.delete(lock);
}
export async function openDb(me) {
  const key = me.historyKey, recordName = name => scramble(key, name), home = folders.get(me.pub), dir = path.join(home, recordName('database').slice(0, 24)), rec = path.join(dir, 'records'), files = path.join(dir, 'files'), lock = path.join(dir, 'lock');
  for (const d of [rec, files]) await fs.mkdir(d, { recursive: true, mode: 0o700 });
  await take(lock, me); const from = path.join(home, scramble(me.localKey, 'database').slice(0, 24));
  if (await exists(from)) try { await move(me, from, dir); } catch (e) { await fs.rm(lock, { force: true }); held.delete(lock); throw e; }
  const beat = setInterval(() => { const t = new Date(); fs.utimes(lock, t, t).catch(() => {}); }, BEAT); beat.unref();
  // Written next to it and then moved into place, so a crash can't leave half a record. One at a time for each name.
  const turn = new Map(); let n = 0;
  const inTurn = (id, job) => { const p = (turn.get(id) || Promise.resolve()).catch(() => {}).then(job); turn.set(id, p); p.catch(() => {}).then(() => { if (turn.get(id) === p) turn.delete(id); }); return p; };
  const write = (d, id, box) => inTurn(d + id, async () => { const tmp = path.join(d, `${id}.${++n}.tmp`); await fs.writeFile(tmp, box, { mode: 0o600 }); await fs.rename(tmp, path.join(d, id)); });
  const read = async (d, id) => { try { return new Uint8Array(await fs.readFile(path.join(d, id))); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
  const gone = (d, id) => inTurn(d + id, () => fs.rm(path.join(d, id), { force: true })), fileId = name => recordName('file:' + name);
  return {
    async putFile(name, bytes) { const id = fileId(name); await write(files, id, await encrypt(key, bytes, text(id))); },
    async getFile(name) { const id = fileId(name), box = await read(files, id); return box ? decrypt(key, box, text(id)) : null; },
    delFile: name => gone(files, fileId(name)),
    async put(name, value) { const id = recordName(name), plain = text([name, value]); await write(rec, id, await encrypt(key, plain, text(id))); },
    async get(name) { const id = recordName(name), box = await read(rec, id); return box ? parse(await decrypt(key, box, text(id)))[1] : null; },
    del: name => gone(rec, recordName(name)),
    async all() {
      const out = new Map();
      for (const id of await fs.readdir(rec)) { if (id.endsWith('.tmp')) { await fs.rm(path.join(rec, id), { force: true }); continue; } try { const [k, v] = parse(await decrypt(key, await read(rec, id), text(id))); out.set(k, v); } catch {} }
      return out;
    },
    async close() { await Promise.allSettled([...turn.values()]); clearInterval(beat); await fs.rm(lock, { force: true }); held.delete(lock); },
    async destroy() { await Promise.allSettled([...turn.values()]); clearInterval(beat); await fs.rm(dir, { recursive: true, force: true }); held.delete(lock); },
  };
}
