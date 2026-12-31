// The SendBloc library for Node. It runs the same code as the app, so a program is a SendBloc user like any other: it has
// its own wallet, and its messages are encrypted and opened where it runs. SendBloc has no server that takes part in this.
import path from 'node:path'; import fs from 'node:fs/promises';
import * as C from '../app/crypto.js';
import * as F from '../app/files.js';
import { Chat } from '../app/chat.js';
import { isEmoji } from '../app/emoji.js';
import { folders } from './store.js';
const wait = ms => new Promise(r => setTimeout(r, ms)), isGroup = id => id.startsWith('g:');

export class SendBloc {
  static newWallet() { return C.newPhrase(); }
  // words: the 12 words. folder: where its encrypted history is kept. username: gives it a short code. accept: true lets
  // anyone start a chat, otherwise "request" is fired. history: also hand over messages from before this folder existed.
  static async open({ words, folder = './sendbloc-data', username, accept = false, history = false } = {}) {
    if (typeof words !== 'string' || !C.validPhrase(words)) throw new Error('Those aren’t 12 valid words. Make some with SendBloc.newWallet().');
    const u = username?.trim().replace(/^@/, '').toLowerCase(); if (u && !C.validName(u)) throw new Error('A username has 3 to 20 letters, numbers or _, starting with a letter.');
    const me = new SendBloc(words, path.resolve(folder), accept, history); await me.#start(u); return me;
  }
  #chat; #on = {}; #accept; #history; #first; #turns = new Map(); #sending = Promise.resolve(); #asked = new Set(); #closed = false; #ready = false;
  constructor(words, folder, accept, history) {
    const chat = this.#chat = new Chat(words, () => {}); this.#accept = accept; this.#history = history; folders.set(chat.me.pub, folder);
    chat.collectFiles = () => {}; // files are fetched only when the program asks
    const keep = chat.keep.bind(chat); chat.keep = async (m, sent) => { await keep(m, sent); this.#arrived(m); };
  }
  async #start(u) {
    const chat = this.#chat;
    try { await chat.start(); } catch (e) { chat.stop(); throw e; }
    this.#first = await chat.db.get('sdk:first'); if (!this.#first) { this.#first = Date.now(); await chat.db.put('sdk:first', this.#first); }
    if (u && u !== chat.username) await chat.setProfile({ u });
    for (let i = 0; i < 75 && !chat.online; i++) await wait(200);
    for (let i = 0; i < 75 && chat.online && chat.username && !chat.invite.at; i++) await wait(200); // the short code works from here on
  }
  get online() { return this.#chat.online; }
  get address() { return C.address(this.#chat.me.pub); }
  // What others type in to reach this wallet: the short code if there's a username, otherwise the long one.
  get code() { const { invite, username } = this.#chat; return username && invite.at ? C.showInvite(invite) : C.toCode(this.#chat.me.pub); }
  get link() { return __SITE__ + '/app/#add=' + this.code; }

  // "message": someone wrote. Counts as done when the handler has finished, and is handed over again if the program stopped before.
  // "request": someone new wants to chat. "error": a handler failed.
  on(name, fn) {
    if (!['message', 'request', 'error'].includes(name)) throw new Error(`There is no "${name}" event.`);
    (this.#on[name] ||= []).push(fn);
    // What came in while nobody was listening, once the program has had a chance to add all its handlers
    if (!this.#ready) { this.#ready = true; setImmediate(() => { for (const l of Object.values(this.#chat.msgs)) for (const m of [...l]) this.#arrived(m); }); }
    return () => { this.#on[name] = this.#on[name].filter(f => f !== fn); };
  }
  async #fire(name, v) { for (const f of this.#on[name] || []) await f(v); }
  async #failed(e) { if (this.#on.error?.length) try { return await this.#fire('error', e); } catch {} console.error('SendBloc: a handler failed.', e); }
  #arrived(m) { // messages of one chat are handled in order, one by one
    if (!this.#ready || m.from === this.#chat.me.pub || m.notice || m.got || m.id === undefined) return;
    const p = (this.#turns.get(m.conv) || Promise.resolve()).then(() => this.#handle(m)).catch(e => this.#failed(e)); this.#turns.set(m.conv, p);
    p.then(() => { if (this.#turns.get(m.conv) === p) this.#turns.delete(m.conv); });
  }
  async #handle(m) {
    const chat = this.#chat, c = chat.convs[m.conv]; if (this.#closed || m.got || m.deleted || !c) return;
    if (c.state === 'request') {
      if (!this.#accept) { if (this.#asked.has(m.conv) || !this.#on.request?.length) return; this.#asked.add(m.conv); return this.#fire('request', { ...this.#chatOf(m.conv), from: this.#person(m.from), text: m.text, accept: () => this.accept(m.conv), block: () => this.block(m.conv) }); }
      await chat.update(m.conv, { state: 'ok' });
    }
    if (chat.convs[m.conv]?.state !== 'ok') return;
    if (!this.#on.message?.length) return;
    if (this.#history || m.ts > this.#first - 120000) try { await this.#fire('message', this.#message(m)); } catch (e) { await this.#failed(e); }
    if (this.#closed) return;
    m.got = 1; if (chat.msgs[m.conv]?.includes(m)) await chat.db.put('m:' + m.from + m.id, m);
  }
  #person(pub) { return { id: pub, address: C.address(pub), username: this.#chat.avatars[pub]?.u || '' }; }
  #chatOf(id) { const c = this.#chat.convs[id]; return { chat: id, group: isGroup(id) ? c.name : null, state: c.state === 'ok' ? 'open' : c.state }; }
  #message(m) {
    const pub = this.#chat.me.pub, file = m.file && { name: m.file.n || F.ending(m.file), kind: m.file.kind, size: m.file.s, download: async () => m.from === pub && await this.#chat.db.getFile(m.from + m.id) || F.download(this.#chat.pool, m.file, () => {}) };
    return { id: m.id, chat: m.conv, group: isGroup(m.conv) ? this.#chat.convs[m.conv].name : null, from: this.#person(m.from), mine: m.from === pub, text: m.deleted ? '' : m.text, time: new Date(m.ts), file: file || null, replyTo: m.re?.id || null,
      reply: text => this.send(m.conv, text, { replyTo: m.id }), react: e => this.#react(m, e) };
  }
  async #react(m, e) { if (!isEmoji(e)) throw new Error('A reaction is a single emoji.'); if (m.rx?.[this.#chat.me.pub]?.e !== e) await this.#chat.react(m, e); }

  // to: a contact code, an invite link, or the chat of a message. Gives the chat.
  async #find(to) {
    const chat = this.#chat; if (typeof to !== 'string' || !to) throw new Error('Say who it’s for: a contact code, an invite link or a chat.');
    let id = to.trim(); if (!chat.convs[id]) { if (isGroup(id)) throw new Error('This wallet isn’t in that group.'); id = C.isPub(id) ? id : await chat.resolve(id); }
    const c = chat.convs[id]; if (c && c.state !== 'ok' && c.state !== 'request') throw new Error(c.state === 'blocked' ? 'You’ve blocked them.' : 'That chat is over.');
    if (!c) await chat.addContact(id); else if (c.state === 'request') await this.accept(id); return id;
  }
  // One at a time, so a busy program doesn't run into the limits of the relays.
  #inLine(job) { if (this.#closed) return Promise.reject(new Error('It’s closed.')); const p = this.#sending.then(job); this.#sending = p.catch(() => {}); return p; }
  async #out(id, job) {
    const chat = this.#chat; await job(); const m = chat.find(chat.me.pub, id); if (!m) throw new Error('It wasn’t sent.');
    for (const s of [2, 5, 10]) { if (m.status !== 'failed' || this.#closed) break; await wait(s * 1000); await chat.deliver(m); }
    if (m.status === 'failed') { const why = m.error; await chat.deleteForMe(m).catch(() => {}); throw new Error(why || 'It wasn’t sent.'); }
    return this.#message(m);
  }
  // Resolves once a relay has it for everyone in the chat.
  send(to, text, { replyTo } = {}) {
    return this.#inLine(async () => {
      if (typeof text !== 'string' || !text.trim()) throw new Error('There’s nothing to send.');
      const chat = this.#chat, conv = await this.#find(to), re = replyTo && chat.msgs[conv]?.find(m => m.id === replyTo), id = C.newId();
      if (replyTo && !re) throw new Error('The message you’re replying to isn’t in this chat.');
      return this.#out(id, () => chat.send(conv, text, { id, ...(re && { re: { id: re.id, of: re.from } }) }));
    });
  }
  // file: { name, bytes } or { path }. Up to 20 MB.
  sendFile(to, file) {
    return this.#inLine(async () => {
      const bytes = file?.bytes ? new Uint8Array(file.bytes) : file?.path ? new Uint8Array(await fs.readFile(file.path)) : null; if (!bytes) throw new Error('Give it { name, bytes } or { path }.');
      const chat = this.#chat, conv = await this.#find(to), had = new Set((chat.msgs[conv] || []).map(m => m.id)); let id;
      const add = () => { id = chat.msgs[conv]?.find(m => m.from === chat.me.pub && !had.has(m.id))?.id; };
      await chat.sendFile(conv, 'file', bytes, { n: F.fileName(file.name || path.basename(file.path || 'file')) }); add(); return this.#out(id, () => {});
    });
  }
  async createGroup(name, people) { return this.#inLine(async () => { const ids = []; for (const p of people) ids.push(await this.#find(p)); return this.#chat.addGroup(name, ids); }); }
  async accept(id) {
    const c = this.#chat.convs[id]; if (!c) throw new Error('There’s no such chat.'); if (c.state !== 'request') return;
    await this.#chat.update(id, { state: 'ok' }); this.#asked.delete(id); for (const m of [...this.#chat.msgs[id] || []]) this.#arrived(m);
  }
  async block(id) { if (!this.#chat.convs[id]) throw new Error('There’s no such chat.'); await this.#chat.block(id); }
  chats() { return Object.entries(this.#chat.convs).filter(([id]) => C.isPub(id) || isGroup(id)).map(([id]) => ({ ...this.#chatOf(id), ...(isGroup(id) ? {} : { with: this.#person(id) }) })); }
  messages(id) { return (this.#chat.msgs[id] || []).filter(m => !m.notice).map(m => this.#message(m)); }
  // Removes a chat's messages from this folder.
  async clear(id) { await this.#chat.clear(id); }
  // Waits for what's being sent, stores everything and disconnects.
  async close() {
    if (this.#closed) return; await this.#sending; this.#closed = true; const chat = this.#chat;
    await chat.queue; await chat.save().catch(() => {}); chat.stop(); await chat.db.close();
  }
}
