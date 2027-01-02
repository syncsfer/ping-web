// Payments in USDC on Arc: with real money, or on Arc's test network, where the money is worth nothing.
// Everything happens between this device and the network: SendBloc holds no money and has no server for it.
// Payments are public, so each wallet has a second address just for them, which is only given out in encrypted messages.
import { secp256k1 } from '@noble/curves/secp256k1';
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha2';
import { keccak_256 } from '@noble/hashes/sha3';
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import * as C from './crypto.js';
import { isExtension } from './platform.js';
import { CASH_TEST, allowCall, burnCall, delivered, delivery } from './cash.js';
export const FAUCET = 'https://faucet.circle.com';
// The master switch. While it's off, nothing in SendBloc can connect to the real network. Turn it on in scripts/build.mjs.
export const REAL = !isExtension && (typeof __REAL__ === 'undefined' ? false : __REAL__);
// The two never mix: each has its own chain, messages, signed words, stored payment and limits. Amounts are in millionths of
// a dollar. most: for one payment to a person. day: for all of those in 24 hours.
// nodes: the network's own connection, then ones run by other companies (docs.arc.io lists them) for when that one fails.
const nodes = list => list.split(',').filter(Boolean);
export const TEST = { key: 'test', wire: '', flag: 'testPay', chain: 5042002n, nodes: nodes(typeof __ARC__ === 'undefined' ? 'wss://rpc.testnet.arc.io,wss://rpc.quicknode.testnet.arc.io,wss://rpc.blockdaemon.testnet.arc.io/websocket' : __ARC__), site: 'https://explorer.testnet.arc.io/tx/', slot: 'paying', words: 'SendBloc test payment', most: 100_000_000, day: Infinity };
export const ARC = { key: 'real', wire: 'arc:', flag: 'realPay', chain: 5042n, nodes: nodes(typeof __REAL__ === 'undefined' || !__REAL__ ? '' : typeof __ARC_REAL__ === 'undefined' ? 'wss://rpc.mainnet.arc.io,wss://rpc.quicknode.mainnet.arc.io,wss://rpc.blockdaemon.mainnet.arc.io/websocket' : __ARC_REAL__), site: 'https://explorer.arc.io/tx/', slot: 'paying-real', words: 'SendBloc payment', most: 20_000_000, day: 50_000_000, real: true };
const USDC = '0x3600000000000000000000000000000000000000', MOVED = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'; // Transfer(address,address,uint256)
export const UNIT = 10_000; // a cent
const READ = 1_000_000_000, DAY = 86400000; // the largest amount believed in a message
const GWEI = 10n ** 9n, TINY = 10n ** 12n; // the network counts fees and balances with 18 decimals, and payments with 6
export const payOn = net => !isExtension && (!net.real || REAL) && localStorage[net.flag] === '1';
const isAddress = a => typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a) && !/^0x0{40}$/.test(a), isTx = t => typeof t === 'string' && /^0x[0-9a-f]{64}$/.test(t), isSum = a => Number.isSafeInteger(a) && a > 0;
const isId = s => typeof s === 'string' && /^[0-9a-f]{16,64}$/.test(s);

// An address someone typed or pasted. If it has both small and capital letters, they must be right.
export function readAddress(t) { t = String(t).trim(); const a = t.toLowerCase(); return isAddress(a) && (t === a || t.slice(2) === a.slice(2).toUpperCase() || t === C.spelled(a.slice(2))) ? a : null; }

// What a payment QR code holds: just the address, or a request for an amount that other wallets can read too (EIP-681).
export const payCode = (net, shown, a) => a ? `ethereum:${USDC}@${net.chain}/transfer?address=${shown}&uint256=${a}` : shown;
// Reads one. Returns { to, a? }, or null if it isn't about a payment. Throws if it's for another network or another coin,
// because money sent there would be lost.
export function readCode(net, text) {
  text = String(text).trim(); const plain = readAddress(text); if (plain) return { to: plain };
  const m = text.match(/^ethereum:(?:pay-)?(0x[0-9a-fA-F]{40})(?:@(\d{1,20}))?(?:\/(\w+))?(?:\?(.*))?$/i); if (!m) { if (/^(0x[0-9a-f]{40}|ethereum:|bitcoin:|solana:|tron:|litecoin:)/i.test(text)) throw new Error('SendBloc can’t pay this code. It needs an address for USDC on Arc.'); return null; }
  const [, target, chain, what, rest] = m, q = new URLSearchParams(rest || ''); if (chain && BigInt(chain) !== net.chain) throw new Error('This code is for another network. SendBloc pays only on Arc.');
  if (!what) { const to = readAddress(target); if (!to || to === USDC || [...q.keys()].length) throw new Error('SendBloc can’t pay this code. It needs an address for USDC on Arc.'); return { to }; }
  const to = readAddress(q.get('address') || ''), a = Number(q.get('uint256'));
  if (what !== 'transfer' || target.toLowerCase() !== USDC || !chain || !to) throw new Error('This code asks for another coin. SendBloc pays only in USDC on Arc.');
  if (q.has('uint256') && (!/^\d{1,15}$/.test(q.get('uint256')) || !isSum(a) || a % UNIT)) throw new Error('The amount in this code isn’t right.');
  return q.has('uint256') ? { to, a } : { to };
}

// What a message about a payment can say: want (may I have your address?), addr (here it is), ask (please pay me) or sent.
// Only these fields are kept, so a message can't claim to have been checked. Ones about real money are named apart, so that
// a version that only knows test money can't mistake them for it.
export function readPay(p) {
  if (!p || typeof p !== 'object' || typeof p.k !== 'string') return null;
  const real = p.k.startsWith('arc:'), k = real ? p.k.slice(4) : p.k, out = x => ({ k, ...x, ...(real && { real: 1 }) }), sum = isSum(p.a) && p.a <= READ;
  if (k === 'want') return out({});
  if (k === 'addr' && isAddress(p.to)) return out({ to: p.to });
  if (k === 'ask' && isAddress(p.to) && sum && isId(p.id)) return out({ to: p.to, a: p.a, id: p.id });
  if (k === 'sent' && sum && isTx(p.tx) && typeof p.sig === 'string' && /^0x[0-9a-f]{130}$/.test(p.sig) && (p.id === undefined || isId(p.id))) return out({ a: p.a, tx: p.tx, sig: p.sig, ...(p.id && { id: p.id }) });
  return null;
}
// The same, as it's sent
export function packPay(p) { const { real, ok, ...x } = p, w = real ? { ...x, k: 'arc:' + x.k } : x; return readPay(w) ? w : undefined; }

const hex = n => '0x' + n.toString(16), word = a => a.slice(2).padStart(64, '0');
const bare = n => { if (!n) return new Uint8Array(); const s = n.toString(16); return hexToBytes(s.length % 2 ? '0' + s : s); };
const head = (n, base) => { if (n < 56) return Uint8Array.of(base + n); const l = bare(BigInt(n)); return concatBytes(Uint8Array.of(base + 55 + l.length), l); };
function rlp(x) {
  if (Array.isArray(x)) { const all = concatBytes(...x.map(rlp)); return concatBytes(head(all.length, 0xc0), all); }
  const b = typeof x === 'bigint' ? bare(x) : x; return b.length === 1 && b[0] < 128 ? b : concatBytes(head(b.length, 0x80), b);
}
// A signed transfer of USDC, ready to send (EIP-1559)
export const signTransfer = (priv, { to, a, ...x }) => signCall(priv, { ...x, to: USDC, call: hexToBytes('a9059cbb' + word(to) + word(hex(BigInt(a)))) });
function signCall(priv, { chain = TEST.chain, nonce, tip, max, gas, to, call }) {
  const parts = [chain, nonce, tip, max, gas, hexToBytes(to.slice(2)), 0n, call, []], kind = Uint8Array.of(2);
  const s = secp256k1.sign(keccak_256(concatBytes(kind, rlp(parts))), priv), raw = concatBytes(kind, rlp([...parts, BigInt(s.recovery), s.r, s.s]));
  return { raw: '0x' + bytesToHex(raw), tx: '0x' + bytesToHex(keccak_256(raw)) };
}

const lost = () => Object.assign(new Error('Couldn’t reach the payment network. Check your connection and try again.'), { lost: true });
// One connection to a network, opened when it's needed and closed when it's quiet
function line(url, slow) { // slow: how long to wait for it, in milliseconds
  let ws = null, count = 0, quiet; const waiting = new Map();
  function connect() {
    if (ws) return ws.ready;
    const own = ws = new WebSocket(url), end = () => { if (ws !== own) return; ws = null; for (const w of waiting.values()) w.no(lost()); waiting.clear(); own.close(); };
    own.ready = new Promise((ok, no) => { own.onopen = () => ok(own); own.onclose = own.onerror = () => { no(lost()); end(); }; setTimeout(() => { no(lost()); if (own.readyState !== 1) end(); }, slow); }); own.ready.catch(() => {});
    own.end = end;
    own.onmessage = e => { let r; try { r = JSON.parse(e.data); } catch { return; } const w = waiting.get(r?.id); if (!w) return; waiting.delete(r.id); r.error ? w.no(Object.assign(new Error(String(r.error.message).slice(0, 200)), { refused: true, code: r.error.code })) : w.ok(r.result); };
    return own.ready;
  }
  return async (method, ...params) => {
    const s = await connect(), id = ++count; clearTimeout(quiet); quiet = setTimeout(() => ws?.end(), 30000);
    return new Promise((ok, no) => { const t = setTimeout(() => { waiting.delete(id); no(lost()); s.end(); }, slow * 1.2), done = f => v => { clearTimeout(t); f(v); }; waiting.set(id, { ok: done(ok), no: done(no) }); s.send(JSON.stringify({ jsonrpc: '2.0', id, method, params })); });
  };
}
const busy = e => e.refused && ([-32005, -32014, -32016, 429, 4444].includes(e.code) || /rate limit|too many requests|capacity|pruned/i.test(e.message));
// The connections to one network, used one at a time: the next only when one can't be reached or is too busy. Sending the same
// signed payment to two of them is harmless, as it can only happen once.
function several(net) {
  const all = net.nodes.map(u => line(u, net.nodes.length > 1 ? 6000 : 10000)), right = new Set(); let at = 0, moved = 0;
  const on = async (n, x) => { if (n && !right.has(n)) { if (BigInt(await all[n]('eth_chainId')) !== net.chain) throw lost(); right.add(n); } return all[n](...x); };
  return {
    async call(...x) {
      if (at && Date.now() - moved > 300000) at = 0; // back to the usual one after a while
      const from = at; let why;
      for (let i = 0; i < all.length; i++) { const n = (from + i) % all.length; try { const r = await on(n, x); if (n !== at) { at = n; moved = Date.now(); } return r; } catch (e) { if (!e.lost && !busy(e)) throw e; why ||= e; } }
      throw why || lost();
    },
    // What the others say, until one says enough. Ones that can't be reached are left out.
    async others(enough, ...x) { const now = at, said = []; for (let n = 0; n < all.length; n++) if (n !== now) try { said.push(await on(n, x)); if (enough(said.at(-1))) break; } catch {} return said; },
  };
}
const lines = {}, linesOf = net => { if (net.real && !REAL) throw new Error('Payments aren’t available.'); return lines[net.key] ||= several(net); };
const ceiling = base => (base * 2n > 20n * GWEI ? base * 2n : 20n * GWEI) + GWEI; // the most to pay the network for each unit of work
const wait = ms => new Promise(r => setTimeout(r, ms));
const BURN = 250000n, CUT = 'Cashing out was interrupted before any money left. Nothing was sent.'; // BURN: room for the second step, which takes about half of it
const claim = (net, tx, pub) => `${net.words}\n${tx}\n${pub}`; // ties a payment, which anyone can see, to the person who made it

export class Pay {
  constructor(chat, net) { this.chat = chat; this.net = net; this.me = chat.me.pay; this.busy = null; this.looked = {}; }
  async call(...x) { return linesOf(this.net).call(...x); }
  others(...x) { return linesOf(this.net).others(...x); }
  async right() { if (BigInt(await this.call('eth_chainId')) !== this.net.chain) throw new Error(`This isn’t the ${this.net.real ? 'right' : 'test'} network, so nothing was sent.`); }
  is(p) { return !!p && !p.real === !this.net.real; } // about this kind of money
  async balance() { await this.right(); const a = Number(BigInt(await this.call('eth_getBalance', this.me.address, 'latest')) / TINY); this.have = a; return a; }
  // For a screen that's drawn often: what we knew last, looked up again when that's getting old
  refresh(every = 20000) {
    if (this.looking || Date.now() - (this.lookedAt || 0) < every) return; this.looking = true;
    Promise.all([this.balance(), this.chat.db.get('moves-' + this.net.key)]).then(([, l]) => { this.moves = l || []; this.trouble = ''; }, e => { this.trouble = e.message; }).finally(() => { this.looking = false; this.lookedAt = Date.now(); this.chat.onChange(); });
  }
  // Everything paid and received that this device knows of, newest first
  history() {
    const me = this.chat.me.pub, l = Object.values(this.chat.msgs).flat().filter(m => m.pay?.k === 'sent' && this.is(m.pay) && !m.deleted);
    for (const m of l.filter(m => m.from !== me).sort((x, y) => y.ts - x.ts)) this.check(m);
    return [...l.filter(m => m.from === me || m.pay.ok === 1 && this.chat.convs[m.conv]?.state !== 'request').map(m => ({ at: m.ts, a: m.pay.a, tx: m.pay.tx, who: m.conv, in: m.from !== me })), ...this.moves || []].sort((x, y) => y.at - x.at);
  } // rounded down
  // What the last message from this person gave as their address
  addressOf(conv) { return this.chat.msgs[conv]?.findLast(m => m.from === conv && !m.deleted && this.is(m.pay) && m.pay.to)?.pay.to || null; }
  // Whether a request has been paid: by us, or by them once it's been checked
  paid(m) { return (this.chat.msgs[m.conv] || []).some(x => x.pay?.k === 'sent' && this.is(x.pay) && x.pay.id === m.pay.id && x.pay.a >= m.pay.a && x.from !== m.from && (x.from === this.chat.me.pub || x.pay.ok === 1)); }
  // The same, before paying one. Kept apart too, because the message about it can be removed.
  async unpaid(conv, id) { if (id && (await this.chat.db.get(`gave-${this.net.key}${conv}${id}`) || this.chat.msgs[conv]?.some(x => x.from === this.chat.me.pub && x.pay?.k === 'sent' && this.is(x.pay) && x.pay.id === id))) throw new Error('You’ve already paid this request.'); }
  say(conv, text, pay) { return this.chat.send(conv, text, { pay: { ...pay, ...(this.net.real && { real: 1 }) } }); }
  get name() { return this.net.real ? 'USDC on Arc' : 'test money'; }
  // What was sent to people in the last 24 hours, for the daily limit
  async today() { return ((await this.chat.db.get('paid-' + this.net.key)) || []).filter(x => x.at > Date.now() - DAY); }
  // The network's public connections turn away many questions at once, so for the long answers below they're asked one by one,
  // and again if they're busy
  async ask(...x) { for (let i = 0; ; i++) try { return await this.call(...x); } catch (e) { if (!busy(e) || i === 3) throw e; await wait(1000 * (i + 1)); } }
  async block(n) { const b = await this.ask('eth_getBlockByNumber', n === undefined ? 'latest' : hex(n), false); if (!b) throw lost(); return { n: Number(b.number), at: Number(b.timestamp) }; }
  async count(n) { return Number(BigInt(await this.ask('eth_getTransactionCount', this.me.address, hex(n)))); }
  // The latest block, once it has every payment we made before this. Connections can be a moment behind each other.
  async newest(made) { for (let i = 0; i < 10; i++) { const b = await this.block(); if (await this.count(b.n) >= made) return b; await wait(300); } throw lost(); }
  // The last block from before a time, in seconds, or one not much earlier
  async blockAt(at, last) {
    const back = Math.min(last.n, 100000), pace = back && (last.at - (await this.block(last.n - back)).at) / back || 1;
    for (let i = 1; i < 12; i++) { const n = Math.max(0, Math.floor(last.n - (last.at - at) / pace * 1.02 ** i - 20)); if (!n || (await this.block(n)).at <= at) return n; }
    throw new Error('No such block');
  }
  // What we paid after one block, up to another, by every device of ours. Every payment raises the count of them, so stretches
  // where it stays the same are skipped, and only those with a payment are read.
  async paidIn(from, to) {
    const out = new Map(), mine = '0x' + word(this.me.address);
    const walk = async (a, b, was, now) => {
      if (now <= was || a >= b) return; await wait(60);
      if (b - a > 9999) { const mid = Math.floor((a + b) / 2), n = await this.count(mid); await walk(a, mid, was, n); return walk(mid, b, n, now); }
      for (const x of await this.ask('eth_getLogs', { address: USDC, topics: [MOVED, mine], fromBlock: hex(a + 1), toBlock: hex(b) })) {
        const n = Number(BigInt(x.data)); if (!n || x.address.toLowerCase() !== USDC || x.topics[0] !== MOVED || x.topics[1] !== mine || !isTx(x.transactionHash)) continue; // anyone can make one of nothing
        out.set(x.transactionHash, { tx: x.transactionHash, a: n, at: x.blockTimestamp ? Number(x.blockTimestamp) : (await this.block(Number(x.blockNumber))).at });
      }
    };
    await walk(from, to, await this.count(from), await this.count(to)); return [...out.values()];
  }
  // The same from the network itself, which also knows what this person's other devices sent, and doesn't go by this device's
  // clock. Blocks that were read before aren't read again. It can't tell which payments another device made to a wallet of their
  // own, so those count too.
  async sent(last) {
    const key = 'sent-' + this.net.key, since = last.at - DAY / 1000, was = await this.chat.db.get(key), known = was && was.at > since && was.n <= last.n;
    const l = new Map((was?.l || []).map(x => [x.tx, x])); for (const x of await this.paidIn(known ? Math.max(0, was.n - 20) : await this.blockAt(since, last), last.n)) l.set(x.tx, x);
    const out = [...l.values()].filter(x => x.at > since); if (!this.chat.stopped) await this.chat.db.put(key, { n: last.n, at: last.at, l: out }); return out;
  }
  // A payment for a request or an expense carries a mark that only our own devices can make or recognize, as the last digits of
  // its fee limit, which don't affect the fee. So each of them can tell from the network that another one has paid it, even if
  // the message about it hasn't arrived here yet.
  mark(conv, { id, debt } = {}) {
    const d = debt?.d, what = id ? ['ask', conv, id] : debt ? ['debt', debt.conv, d.f, d.o, d.a, d.c, debt.n || 0] : null;
    return what && BigInt('0x' + bytesToHex(hmac(sha256, this.me.priv, utf8ToBytes('sendbloc/paid/v1/' + what.join('/')))).slice(0, 16)) % (GWEI - 1n) + 1n;
  }
  async marked(mark, at, last) {
    for (const x of await this.paidIn(await this.blockAt(at / 1000 - 3600, last), last.n)) { const t = await this.ask('eth_getTransactionByHash', x.tx); if (!t) throw lost(); if (BigInt(t.maxFeePerGas || 0) % GWEI === mark) return true; }
    return false;
  }
  async left(last) {
    const here = await this.today(), own = ((await this.chat.db.get('moves-' + this.net.key)) || []).filter(x => x.own).map(x => x.tx), known = new Set([...here.map(x => x.tx), ...own]);
    let sent; try { sent = await this.sent(last || await this.newest(0)); } catch (e) { throw e.lost ? e : new Error('Couldn’t check your daily limit. Try again in a moment.'); }
    return this.net.day - [...here, ...sent.filter(x => !known.has(x.tx))].reduce((n, x) => n + x.a, 0);
  }

  // Where things stand, for a new payment
  async begin() {
    if (await this.pending()) { if (!this.busy) this.keepOn(); throw new Error('Your last payment is still on its way. Wait for it to finish.'); }
    await this.right();
    const [have, block, nonce, made] = await Promise.all([this.call('eth_getBalance', this.me.address, 'latest'), this.call('eth_getBlockByNumber', 'latest', false), this.call('eth_getTransactionCount', this.me.address, 'pending'), this.call('eth_getTransactionCount', this.me.address, 'latest')]);
    if (BigInt(nonce) > BigInt(made)) throw new Error('A payment from another of your devices is still on its way. Try again in a moment.');
    return { full: BigInt(have), base: BigInt(block.baseFeePerGas), nonce, made };
  }
  // Everything needed to show what a payment will cost before it's agreed to
  // own: to another wallet of theirs, where the limits for paying people don't apply. a can then be 'all'.
  // what: the request or expense it's for, if any: { conv, id, debt }
  async quote(to, a, own, what) {
    if (!isAddress(to) || !isSum(a) && !(own && a === 'all')) throw new Error('That amount or address isn’t right.');
    if (to === USDC) throw new Error('That’s the address of USDC itself. Money sent there would be lost.');
    if (to === this.me.address) throw new Error('That’s your own payment address.');
    if (!own && a > this.net.most) throw new Error(`You can send up to ${usd(this.net.most)} at a time.`);
    const { full, base, nonce, made } = await this.begin();
    // After the nonce, which only one payment can use: if another device pays from here on, this payment can't go through
    const mark = this.mark(what?.conv, what), last = (mark || !own && this.net.real) && await this.newest(Number(BigInt(made)));
    if (mark) {
      const at = what.id ? this.chat.msgs[what.conv]?.find(m => m.pay?.k === 'ask' && m.pay.id === what.id)?.ts : what.debt.at; let was;
      try { was = await this.marked(mark, Math.min(at || Infinity, last.at * 1000 - DAY / 24), last); } catch (e) { throw e.lost ? e : new Error('Couldn’t check whether another of your devices has already paid this. Try again in a moment.'); }
      if (was) { if (what.id) await this.chat.db.put(`gave-${this.net.key}${what.conv}${what.id}`, 'elsewhere'); throw new Error('You’ve already paid this from another device. It will show here when your messages arrive.'); }
    }
    if (!own && this.net.real) { const left = await this.left(last); if (a > left) throw new Error(`You can send up to ${usd(this.net.day)} in 24 hours, from all your devices together. You have ${usd(Math.max(0, left))} left.`); }
    const tip = GWEI, most = ceiling(base), max = mark ? (most / GWEI + 1n) * GWEI + mark : most;
    if (a === 'all') { a = Math.floor(Number((full - 120000n * max) / TINY) / UNIT) * UNIT; if (a <= 0) throw new Error('There isn’t enough to send after the network’s fee.'); }
    if (full < BigInt(a) * TINY) throw new Error(`You don’t have enough${this.net.real ? '' : ' test money'}. You have ${usd(Number(full / TINY))}.`);
    let used; try { used = BigInt(await this.call('eth_estimateGas', { from: this.me.address, to: USDC, data: '0xa9059cbb' + word(to) + word(hex(BigInt(a))) })); } catch (e) { throw e.lost ? e : new Error('The network won’t allow this payment.'); }
    const gas = used * 3n / 2n; if (gas > 500000n || max > 10000n * GWEI) throw new Error('The network’s fee is unusually high right now. Try again later.');
    if (full < BigInt(a) * TINY + gas * max) throw new Error(`You need a little more ${this.name} to cover the network’s fee.`);
    return { chain: this.net.chain, own: !!own, to, a, nonce: BigInt(nonce), tip, max, gas, fee: Number(used * (base + tip) / TINY), have: Number(full / TINY) };
  }
  get cash() { return this.net.real ? null : CASH_TEST; } // cashing out works with test money only, for now
  // The same for cashing out to another network. a: what leaves the balance; the delivery fee is taken from it.
  async quoteOut(to, a, key) {
    const { cash } = this, place = cash?.places[key]; if (!place) throw new Error('Choose a network.');
    if (!isAddress(to) || !isSum(a)) throw new Error('That amount or address isn’t right.');
    if ([USDC, cash.bridge, ...Object.values(cash.places).map(p => p.usdc)].includes(to)) throw new Error('That’s the address of a contract, not of a wallet. Money sent there would be lost.');
    if (to === this.me.address) throw new Error(`That’s your SendBloc payment address. SendBloc can’t show or send money on ${place.name}.`);
    const { full, base, nonce } = await this.begin(), { cost, speed } = await delivery(cash, place, a), max = ceiling(base);
    if (a - cost < UNIT) throw new Error(`Delivery to ${place.name} costs about ${usd(cost)}. Enter more than that.`);
    if (full < BigInt(a) * TINY) throw new Error(`You don’t have enough${this.net.real ? '' : ' test money'}. You have ${usd(Number(full / TINY))}.`);
    let used; try { used = BigInt(await this.call('eth_estimateGas', { from: this.me.address, to: USDC, data: '0x' + bytesToHex(allowCall(cash.bridge, a)) })); } catch (e) { throw e.lost ? e : new Error('The network won’t allow this payment.'); }
    const gas = used * 3n / 2n; if (gas > 500000n || max > 10000n * GWEI) throw new Error('The network’s fee is unusually high right now. Try again later.');
    if (full < BigInt(a) * TINY + (gas + BURN) * max) throw new Error(`You need a little more ${this.name} to cover the network’s fee.`);
    return { chain: this.net.chain, own: true, to, a, nonce: BigInt(nonce), tip: GWEI, max, gas, fee: Number((used + BURN / 2n) * (base + GWEI) / TINY), have: Number(full / TINY), speed, out: { place: key, cost, gets: a - cost } };
  }
  // Two steps, both signed when it's agreed to: letting Circle's contract take exactly this amount, then having it do so
  signOut(q) {
    const { cash } = this, { chain, tip, max, nonce } = q, { domain } = cash.places[q.out.place];
    return { ...signCall(this.me.priv, { chain, tip, max, nonce, gas: q.gas, to: USDC, call: allowCall(cash.bridge, q.a) }), nonce: Number(nonce), next: { ...signCall(this.me.priv, { chain, tip, max, nonce: nonce + 1n, gas: BURN, to: cash.bridge, call: burnCall({ a: q.a, domain, to: q.to, usdc: USDC, cost: q.out.cost, speed: q.speed }) }), nonce: Number(nonce) + 1 } };
  }
  // One change to the history at a time, or one could undo another
  inTurn(f) { return this.turn = (this.turn || Promise.resolve()).catch(() => {}).then(f); }
  // The ones so far, newest first, after asking about those that haven't arrived
  async outs() {
    const key = 'moves-' + this.net.key, read = async () => (await this.chat.db.get(key)) || [], wait = (await read()).filter(x => x.out && !x.out.tx).slice(0, 5);
    const news = new Map(); await Promise.all(wait.map(async x => { const r = await delivered(this.cash, x).catch(() => null); if (r) news.set(x.tx, r); }));
    if (news.size) await this.inTurn(async () => { const l = await read(); for (const x of l) { const r = news.get(x.tx); if (r) Object.assign(x.out, { tx: r.hash, gets: r.gets }); } if (!this.chat.stopped) await this.chat.db.put(key, this.moves = l); });
    return (await read()).filter(x => x.out);
  }
  // The signed payment is stored before it's sent. If the app closes midway, sending the same one again can't pay twice.
  async pay(...x) {
    if (this.paying) throw new Error('Your last payment is still on its way. Wait for it to finish.');
    this.paying = true; try { return await this.start(...x); } finally { this.paying = false; }
  }
  async start(conv, q, { id, debt } = {}) {
    if (this.busy || await this.pending()) throw new Error('Your last payment is still on its way. Wait for it to finish.');
    if (this.chat.stopped) throw new Error('SendBloc is open in another window.');
    await this.unpaid(conv, id);
    if (q.chain !== this.net.chain) throw new Error('That payment was for another network.');
    const signed = q.out ? this.signOut(q) : { ...signTransfer(this.me.priv, q), nonce: Number(q.nonce) }, { tx } = signed; q.tx = (signed.next || signed).tx; await this.chat.db.put(this.net.slot, { ...signed, conv, to: q.to, a: q.a, at: Date.now(), ...(q.out && { out: q.out }), ...(q.own && { own: 1 }), ...(id && { id }), ...(debt && { debt }) });
    if (!q.own) await this.chat.db.put('paid-' + this.net.key, [...await this.today(), { at: Date.now(), a: q.a, tx }]);
    const r = await this.finish(); if (r === 'waiting') this.later(); return r;
  }
  // Keeps trying in the background, and says how it ended
  later() { clearTimeout(this.timer); this.timer = setTimeout(() => this.chat.stopped || this.keepOn(), 20000); }
  keepOn() { clearTimeout(this.timer); return this.finish().then(r => { if (r === 'waiting') this.later(); else this.onEnd?.(null); }, e => this.onEnd?.(e)); }
  pending() { return this.chat.db.get(this.net.slot); }
  // Resolves to 'paid', or 'waiting' if the network hasn't answered yet. Throws if the payment won't happen.
  finish() { return this.busy ||= this.follow().finally(() => { this.busy = null; this.chat.onChange(); }); }
  async follow() {
    const p = await this.pending(); if (!p) return 'paid'; this.chat.onChange();
    const drop = async why => { if (this.chat.stopped) return 'waiting'; await this.chat.db.del(this.net.slot); await this.chat.db.put('paid-' + this.net.key, (await this.today()).filter(x => x.tx !== p.tx)); throw Object.assign(new Error(why), { over: true }); };
    // Apart from that, nothing that goes wrong here says the payment didn't happen: a busy or broken network, or no space left
    try {
      await this.right(); let r = await this.call('eth_getTransactionReceipt', p.tx), refused;
      // Cashing out isn't picked up again much later, when the delivery fee may have changed, unless it has already been sent
      if (!r && p.out && Date.now() - p.at > 600000 && !await this.call('eth_getTransactionByHash', p.tx) && !(await this.others(x => x, 'eth_getTransactionByHash', p.tx)).some(Boolean) && BigInt(await this.call('eth_getTransactionCount', this.me.address, 'latest')) <= BigInt(p.nonce)) return await drop(CUT);
      if (!r) try { await this.call('eth_sendRawTransaction', p.raw); } catch (e) { if (!e.refused) throw e; refused = e; }
      // Only a clear no ends it. After anything else it might still go through, and giving up could lead to paying twice.
      const has = refused && /already|\bknown/i.test(refused.message), no = refused && !has && /insufficient|nonce|underpriced|fee|gas|block|invalid|revert/i.test(refused.message) || refused && Date.now() - p.at > 600000; // or ten minutes of any other no: the next payment takes the same turn, so only one of them can go through
      for (let i = 0; !r && i < (refused && !has ? 3 : 40) && !this.chat.stopped; i++) { await wait(500); r = await this.call('eth_getTransactionReceipt', p.tx); }
      // And even then only if the network doesn't know this payment. If its turn has been used, it may be this one that used it,
      // just not listed yet, so that is given a while. A payment made later in the same turn can never go through as well.
      if (!r && no && !await this.call('eth_getTransactionByHash', p.tx)) {
        if (BigInt(await this.call('eth_getTransactionCount', this.me.address, 'latest')) > BigInt(p.nonce)) { for (let i = 0; !r && i < 40 && !this.chat.stopped; i++) { await wait(500); r = await this.call('eth_getTransactionReceipt', p.tx); } if (this.chat.stopped) return 'waiting'; }
        if (!r && (await this.others(x => x, 'eth_getTransactionByHash', p.tx)).some(Boolean)) return 'waiting'; // another connection knows it
        if (!r) return await drop('The network didn’t accept the payment. Nothing was sent.');
      }
      if (!r) return 'waiting';
      if (BigInt(r.status) !== 1n) return await drop('The payment failed, and only the network’s fee was charged. The other address may be blocked.');
      if (this.chat.stopped) return 'waiting'; // another window has taken over, and finishes it
      if (p.next) { // the first of the two steps of cashing out
        if (Date.now() - p.at > 600000) return await drop(CUT);
        const { next, ...rest } = p; for (let i = 0; i < 20 && BigInt(await this.call('eth_getTransactionCount', this.me.address, 'latest')) < BigInt(next.nonce); i++) await wait(300); // connections can be a moment behind each other
        if (this.chat.stopped) return 'waiting'; await this.chat.db.put(this.net.slot, { ...rest, ...next }); return await this.follow();
      }
      // To an address, or someone who was blocked or removed meanwhile
      if (this.chat.convs[p.conv]?.state !== 'ok') await this.inTurn(async () => { const k = 'moves-' + this.net.key, l = (await this.chat.db.get(k)) || []; if (!l.some(x => x.tx === p.tx)) await this.chat.db.put(k, this.moves = [{ at: p.at, a: p.a, tx: p.tx, to: p.to, ...(p.own && { own: 1 }), ...(p.out && { out: p.out }) }, ...l].slice(0, 300)); });
      else if (!this.chat.msgs[p.conv]?.some(m => m.pay?.tx === p.tx)) await this.say(p.conv, this.net.real ? `I sent you ${usd(p.a)} in USDC on Arc.` : `I sent you ${usd(p.a)} in test money. It isn’t real money.`, { k: 'sent', a: p.a, tx: p.tx, sig: this.me.sign(claim(this.net, p.tx, this.chat.me.pub)), ...(p.id && { id: p.id }) });
      if (p.debt) await Promise.resolve(this.onDebt?.(p.debt, p)).catch(() => {}); // before it's forgotten here, or closing the app now would leave the expense unpaid
      if (this.chat.convs[p.conv]?.state === 'ok') await this.chat.db.put(`payto-${this.net.key}${p.conv}`, p.to); // to notice later if they give another address
      if (p.id) await this.chat.db.put(`gave-${this.net.key}${p.conv}${p.id}`, p.tx);
      await this.chat.db.del(this.net.slot); this.lookedAt = 0;
      return 'paid';
    } catch (e) { if (e.over) throw e; return 'waiting'; }
  }
  // Looks a payment up on the network instead of believing the message: it must have worked, be to us, be for that amount,
  // come from the sender, and not have been counted already.
  check(m) {
    // Only for people who were accepted, a few at a time for each of them, and less often each time it isn't found. Otherwise
    // someone could send many false claims and keep the connection too busy for real payments.
    const key = m.from + m.id, last = this.looked[key], run = this.running ||= {}; if (m.pay.ok === 1 || m.pay.ok === -1 || this.chat.convs[m.conv]?.state !== 'ok' || last === 'now' || last?.next > Date.now() || run[m.conv] >= 3) return;
    this.looked[key] = 'now'; run[m.conv] = (run[m.conv] || 0) + 1; const gap = last ? Math.min(last.gap * 2, 3600000) : 15000;
    (async () => {
      const { tx, a, sig } = m.pay; await this.right(); const r = await this.call('eth_getTransactionReceipt', tx);
      if (!r) { if (Date.now() - m.ts > 600000) m.pay.ok = -2; return; } // not final, as the network may be behind or no longer list old ones
      const from = C.signerOf(claim(this.net, tx, m.from), sig), find = r => BigInt(r.status) === 1n && from && r.logs.find(l => l.address.toLowerCase() === USDC && l.topics[0] === MOVED && l.topics[1] === '0x' + word(from) && l.topics[2] === '0x' + word(this.me.address) && BigInt(l.data) === BigInt(a)), log = find(r);
      // One connection alone isn't believed about money that came in, unless no other can be reached
      if (log) { const said = await this.others(r => r && find(r), 'eth_getTransactionReceipt', tx); if (said.length && !said.some(r => r && find(r))) { if (Date.now() - m.ts > 600000) m.pay.ok = -2; return; } }
      const known = 'got-' + this.net.key + tx, was = await this.chat.db.get(known); // kept apart from the messages, which can be removed
      const again = was && was !== key || Object.values(this.chat.msgs).flat().some(x => x !== m && x.pay?.tx === tx && x.pay.ok === 1);
      m.pay.ok = log && !again ? 1 : -1; if (m.pay.ok === 1) await this.chat.db.put(known, key); this.lookedAt = 0; if (!m.deleted && this.chat.msgs[m.conv]?.includes(m)) await this.chat.db.put('m:' + key, m);
    })().catch(() => {}).finally(() => {
      this.looked[key] = { next: Date.now() + gap, gap }; this.chat.onChange(); setTimeout(() => { run[m.conv]--; if (!this.chat.stopped) this.chat.onChange(); }, 300);
      if (!m.pay.ok && !this.chat.stopped && !this.soon) this.soon = setTimeout(() => { this.soon = null; this.chat.onChange(); }, gap + 500);
    });
  }
}
export const usd = a => new Intl.NumberFormat([], { style: 'currency', currency: 'USD', maximumFractionDigits: a && a < UNIT ? 4 : 2 }).format(a < UNIT ? a / 1e6 : Math.floor(a / UNIT) / 100);
