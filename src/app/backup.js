// A backup is one file that only this account's 12 words can open. It holds chats, names, blocks and, if asked, files.
// Secret chats and rooms are never included. The file is a list of parts, each encrypted and tied to its place and to this backup,
// so parts can't be swapped, dropped or mixed, and a file that was cut short is refused.
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { concatBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils';
import * as C from './crypto.js';
import { isSecret } from './secret.js';

// Version 1 had a key made from the wallet key, which a quantum computer could work out from a contact code. Those still open.
const MAGIC1 = utf8ToBytes('SendBloc backup 1\n'), MAGIC = utf8ToBytes('SendBloc backup 2\n'), HEAD = MAGIC.length + 16, u32 = n => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; }, num = b => new DataView(b.buffer, b.byteOffset).getUint32(0);
const oldKey = me => hkdf(sha256, me.localKey, undefined, 'sendbloc/backup/v1', 32), json = v => utf8ToBytes(JSON.stringify(v)), parse = b => JSON.parse(new TextDecoder().decode(b));

export async function makeBackup(chat, files, moved = () => {}) {
  const key = chat.me.backupKey, id = randomBytes(16), out = [MAGIC, id]; let n = 0;
  const add = async (type, bytes) => { const box = await C.encrypt(key, concatBytes(new Uint8Array([type]), bytes), concatBytes(id, u32(n++))); out.push(new Blob([u32(box.length), box])); };
  const skip = k => isSecret(k) || chat.roomEnd(k), plain = o => Object.fromEntries(Object.entries(o).filter(([k]) => !skip(k)));
  const msgs = Object.entries(chat.msgs).filter(([c]) => !skip(c)).flatMap(x => x[1]);
  await add(0, json({ meta: { convs: plain(chat.convs), reads: plain(chat.reads), told: plain(chat.told), wiped: chat.wiped, boards: plain(chat.boards.all), ids: chat.aliases?.(), links: chat.linkList }, avatars: chat.avatars, at: Date.now() }));
  for (let i = 0; i < msgs.length; i += 200) await add(0, json({ msgs: msgs.slice(i, i + 200).map(({ sent, box, ...m }) => m) }));
  const held = files ? msgs.filter(m => m.file?.have) : [];
  for (const [i, m] of held.entries()) { const name = m.from + m.id, bytes = await chat.db.getFile(name).catch(() => null); if (bytes) { const k = utf8ToBytes(name); await add(1, concatBytes(new Uint8Array([k.length]), k, bytes)); } moved((i + 1) / held.length); }
  await add(2, u32(n));
  return new Blob(out, { type: 'application/octet-stream' });
}
async function* parts(me, blob) {
  const read = async (a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer()), head = await read(0, HEAD);
  const is = magic => head.length === HEAD && magic.every((x, i) => head[i] === x), old = is(MAGIC1);
  if (!old && !is(MAGIC)) throw new Error(new TextDecoder().decode(head).startsWith('SendBloc backup ') ? 'This backup was made by a newer SendBloc. Update this one first.' : 'That isn’t a SendBloc backup.');
  const key = old ? oldKey(me) : me.backupKey, id = head.slice(MAGIC.length); let at = HEAD, n = 0;
  while (at < blob.size) {
    const size = num(await read(at, at + 4).then(b => b.length === 4 ? b : u32(0)));
    let b; try { b = await C.decrypt(key, await read(at + 4, at + 4 + size), concatBytes(id, u32(n))); } catch { throw new Error(n ? 'This backup is damaged.' : 'This backup belongs to a different account. Log in with that account’s 12 words first.'); }
    at += 4 + size;
    if (b[0] === 2) { if (num(b.slice(1)) !== n || at !== blob.size) break; return; }
    n++; yield [b[0], b.slice(1)];
  }
  throw new Error('This backup is incomplete.');
}
// Adds what's missing. Nothing already here is replaced or removed. The whole file is checked before anything is changed.
export async function restoreBackup(chat, blob) {
  let first; const msgs = [], files = new Set();
  for await (const [type, b] of parts(chat.me, blob)) if (type === 0) { const v = parse(b); if (v.meta) first = v; else msgs.push(...v.msgs); } else if (type === 1) files.add(new TextDecoder().decode(b.slice(1, 1 + b[0])));
  if (!first) throw new Error('This backup is damaged.');
  const { convs, reads, told, wiped, boards, ids, links } = first.meta;
  for (const [id, c] of Object.entries(convs)) {
    const here = chat.convs[id];
    if (!here) { chat.convs[id] = { ...c, unread: 0 }; continue; }
    here.name ||= c.name; if (here.state === 'request' && ['ok', 'blocked'].includes(c.state)) here.state = c.state;
  }
  chat.wiped = { ...wiped, ...chat.wiped };
  for (const [mine, theirs] of [[chat.reads, reads], [chat.told, told]]) for (const [conv, who] of Object.entries(theirs || {})) for (const [p, t] of Object.entries(who)) { const x = mine[conv] ||= {}; if (!(x[p] >= t)) x[p] = t; }
  for (const [p, v] of Object.entries(first.avatars || {})) if (!chat.avatars[p]) { chat.avatars[p] = v; await chat.db.put('av:' + p, v); }
  await chat.save(); await chat.boards.restore(boards); await chat.onIds?.(ids); await chat.links.take(links);
  let added = 0; const want = new Set();
  for (const m of msgs) {
    const key = m.from + m.id; if (chat.seen.has(key) || chat.wiped[key] && !m.deleted || !chat.convs[m.conv]) continue;
    if (m.status === 'sending') m.status = 'failed';
    if (m.file) { delete m.file.have; if (files.has(key)) want.add(key); }
    chat.index(m); await chat.db.put('m:' + key, m); added++;
  }
  const all = new Map(Object.values(chat.msgs).flat().map(m => [m.from + m.id, m])); for (const k of files) if (all.get(k)?.file && !all.get(k).file.have) want.add(k);
  if (want.size) for await (const [type, b] of parts(chat.me, blob)) if (type === 1) {
    const key = new TextDecoder().decode(b.slice(1, 1 + b[0])), m = all.get(key); if (!want.has(key) || !m) continue;
    await chat.db.putFile(key, b.slice(1 + b[0])); m.file.have = 1; await chat.db.put('m:' + key, m);
  }
  for (const list of Object.values(chat.msgs)) list.sort((a, b) => a.ts - b.ts);
  chat.watchPeople(); chat.onChange(); chat.collectFiles();
  return added;
}
