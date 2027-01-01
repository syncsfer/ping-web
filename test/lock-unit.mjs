// The library's folder lock: a program in a container has the same process number every time, so after being killed it finds
// its own number in the lock. That mustn't shut it out, while two running programs still can't share a folder.
import assert from 'node:assert'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { build } from 'esbuild';
const tmp = fs.mkdtempSync(os.tmpdir() + '/sb-lock-'), out = tmp + '/store.mjs', me = { pub: 'p', historyKey: new Uint8Array(32).fill(7), localKey: new Uint8Array(32).fill(8) };
await build({ stdin: { contents: `export * from './src/sdk/store.js'`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const { openDb, folders } = await import(out); folders.set('p', tmp + '/data');
let db = await openDb(me); await db.put('a', 1); await assert.rejects(openDb(me), /Another program/); await db.close();
const lock = path.join(tmp, 'data', fs.readdirSync(tmp + '/data')[0], 'lock'); assert(!fs.existsSync(lock)); console.log('ok  one at a time');
fs.writeFileSync(lock, String(process.pid)); db = await openDb(me); assert.equal(await db.get('a'), 1); await db.close(); console.log('ok  a killed program with the same number can start again');
fs.writeFileSync(lock, String(process.pid)); const beat = setInterval(() => fs.utimesSync(lock, new Date(), new Date()), 2000); // another container that shares the folder
await assert.rejects(openDb(me), /Another program/); clearInterval(beat); console.log('ok  but not while the other one is running');
db = await openDb(me); const was = fs.statSync(lock).mtimeMs; await new Promise(r => setTimeout(r, 2600)); assert(fs.statSync(lock).mtimeMs > was); await db.close(); console.log('ok  a running program keeps its lock fresh');
fs.rmSync(tmp, { recursive: true }); console.log('LOCK PASSED');
