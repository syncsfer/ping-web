#!/usr/bin/env node
// SendBloc over HTTP, for programs that aren't written in JavaScript. It runs on your own computer or server, next to your
// program, and is only reachable from there. Usage: npx sendbloc, or node sendbloc-server.mjs if you downloaded the files, with
// the settings below in the environment.
import http from 'node:http'; import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { SendBloc } from './sendbloc.mjs';
if (process.argv[2] === 'new') { console.log(SendBloc.newWallet()); process.exit(); }
const { SENDBLOC_WORDS, SENDBLOC_TOKEN = '', SENDBLOC_WEBHOOK, SENDBLOC_FOLDER, SENDBLOC_USERNAME, SENDBLOC_ACCEPT, PORT = '8787', HOST = '127.0.0.1' } = process.env;
const stop = why => { console.error(why); process.exit(1); };
if (!SENDBLOC_WORDS) stop('Set SENDBLOC_WORDS to the 12 words of the wallet. To make a new one, add the word new to this command.');
if (SENDBLOC_TOKEN.length < 20) stop('Set SENDBLOC_TOKEN to a random secret of at least 20 characters. Your program sends it with every request.');
const me = await SendBloc.open({ words: SENDBLOC_WORDS, folder: SENDBLOC_FOLDER, username: SENDBLOC_USERNAME, accept: SENDBLOC_ACCEPT === 'all' }).catch(e => stop(e.message));
const wait = ms => new Promise(r => setTimeout(r, ms)), digest = s => createHash('sha256').update(s).digest(), right = digest('Bearer ' + SENDBLOC_TOKEN);
const plain = ({ reply, react, file, ...m }) => ({ ...m, file: file && { name: file.name, kind: file.kind, size: file.size } });
// Hands something to your program, and tries again for a few minutes if it doesn't answer with a 2xx.
async function hook(type, data) {
  const body = JSON.stringify({ type, ...data });
  for (const s of [0, 1, 5, 15, 60, 180]) {
    await wait(s * 1000); const time = String(Math.floor(Date.now() / 1000));
    try { const r = await fetch(SENDBLOC_WEBHOOK, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), body, headers: { 'Content-Type': 'application/json', 'X-SendBloc-Time': time, 'X-SendBloc-Signature': createHmac('sha256', SENDBLOC_TOKEN).update(time + '.' + body).digest('hex') } }); if (r.ok) return; } catch {}
  }
  throw new Error('The webhook didn’t accept a ' + type + '.');
}
me.on('error', e => console.error(e.message));
if (SENDBLOC_WEBHOOK) { me.on('message', m => hook('message', { message: plain(m) })); me.on('request', ({ accept, block, ...r }) => hook('request', { request: r })); }
class Bad extends Error { constructor(status, message) { super(message); this.status = status; } }
async function read(q, max) { const parts = []; let n = 0; for await (const b of q) { n += b.length; if (n > max) throw new Bad(413, 'That’s too large.'); parts.push(b); } return Buffer.concat(parts); }
async function json(q) { let v; try { v = JSON.parse(await read(q, 100000)); } catch (e) { if (e.status) throw e; } if (!v || typeof v !== 'object') throw new Bad(400, 'Send JSON.'); return v; }
const known = id => { if (!me.chats().some(c => c.chat === id)) throw new Bad(404, 'There’s no such chat.'); return id; };
const routes = {
  'GET /me': () => ({ address: me.address, code: me.code, link: me.link, online: me.online }),
  'GET /chats': () => ({ chats: me.chats() }),
  'GET /messages': (q, u) => { const after = u.get('after'), all = me.messages(known(u.get('chat'))), i = after ? all.findIndex(m => m.id === after) : -1; if (after && i < 0) throw new Bad(404, 'There’s no such message.'); return { messages: (after ? all.slice(i + 1, i + 101) : all.slice(-100)).map(plain) }; },
  'POST /messages': async q => { const b = await json(q); return { message: plain(await me.send(b.to, b.text, { replyTo: b.replyTo })) }; },
  'POST /files': async (q, u) => ({ message: plain(await me.sendFile(u.get('to'), { name: u.get('name') || 'file', bytes: await read(q, 20 * 1024 * 1024) })) }),
  'GET /files': (q, u) => { const m = me.messages(known(u.get('chat'))).find(m => m.id === u.get('message')); if (!m?.file) throw new Bad(404, 'There’s no such file.'); return m.file.download(); },
  'POST /reactions': async q => { const b = await json(q), m = me.messages(known(b.chat)).find(m => m.id === b.message); if (!m) throw new Bad(404, 'There’s no such message.'); await m.react(b.emoji); return { ok: true }; },
  'POST /accept': async q => { await me.accept(known((await json(q)).chat)); return { ok: true }; },
  'POST /block': async q => { await me.block(known((await json(q)).chat)); return { ok: true }; },
};
const server = http.createServer(async (q, r) => {
  const send = (status, v) => { const raw = v instanceof Uint8Array; r.writeHead(status, { 'Content-Type': raw ? 'application/octet-stream' : 'application/json', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...(status === 413 && { Connection: 'close' }) }); r.end(raw ? v : JSON.stringify(v)); };
  try {
    if (!timingSafeEqual(digest(q.headers.authorization || ''), right)) throw new Bad(401, 'Send your SENDBLOC_TOKEN as "Authorization: Bearer …".');
    const u = new URL(q.url, 'http://x'), job = Object.hasOwn(routes, `${q.method} ${u.pathname}`) && routes[`${q.method} ${u.pathname}`]; if (!job) throw new Bad(404, 'There’s nothing at that address.');
    send(200, await job(q, u.searchParams));
  } catch (e) { send(e.status || 400, { error: e.message }); }
});
server.on('error', e => stop(e.message));
server.listen(+PORT, HOST, () => console.log(`SendBloc is ready on http://${HOST}:${server.address().port} as ${me.code}`));
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, async () => { server.close(); await Promise.race([me.close(), wait(8000)]); process.exit(); });
