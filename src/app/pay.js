// Payments in USDC on Arc's TEST network, where the money is worth nothing. Off until someone opens #test-payments.
// Everything happens between this device and the network: SendBloc holds no money and has no server for it.
// Payments are public, so each wallet has a second address just for them, which is only given out in encrypted messages.
import { secp256k1 } from '@noble/curves/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils';
import * as C from './crypto.js';
import { isExtension } from './platform.js';
export const FAUCET = 'https://faucet.circle.com', receiptUrl = tx => 'https://explorer.testnet.arc.io/tx/' + tx;
const NODE = typeof __ARC__ === 'undefined' ? 'wss://rpc.testnet.arc.io' : __ARC__, CHAIN = 5042002n; // never the real network
const USDC = '0x3600000000000000000000000000000000000000', MOVED = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'; // Transfer(address,address,uint256)
export const MOST = 100_000_000, UNIT = 10_000; // amounts are in millionths of a dollar; UNIT is a cent
const GWEI = 10n ** 9n, TINY = 10n ** 12n; // the network counts fees and balances with 18 decimals, and payments with 6
export const payOn = () => !isExtension && localStorage.testPay === '1';
const isAddress = a => typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a) && !/^0x0{40}$/.test(a), isTx = t => typeof t === 'string' && /^0x[0-9a-f]{64}$/.test(t), isSum = a => Number.isSafeInteger(a) && a > 0 && a <= MOST;
const isId = s => typeof s === 'string' && /^[0-9a-f]{16,64}$/.test(s);

// What a message about a payment can say: want (may I have your address?), addr (here it is), ask (please pay me) or sent.
// Only these fields are kept, so a message can't claim to have been checked.
export function readPay(p) {
  if (!p || typeof p !== 'object') return null;
  if (p.k === 'want') return { k: 'want' };
  if (p.k === 'addr' && isAddress(p.to)) return { k: 'addr', to: p.to };
  if (p.k === 'ask' && isAddress(p.to) && isSum(p.a) && isId(p.id)) return { k: 'ask', to: p.to, a: p.a, id: p.id };
  if (p.k === 'sent' && isSum(p.a) && isTx(p.tx) && typeof p.sig === 'string' && /^0x[0-9a-f]{130}$/.test(p.sig) && (p.id === undefined || isId(p.id))) return { k: 'sent', a: p.a, tx: p.tx, sig: p.sig, ...(p.id && { id: p.id }) };
  return null;
}

const hex = n => '0x' + n.toString(16), word = a => a.slice(2).padStart(64, '0');
const bare = n => { if (!n) return new Uint8Array(); const s = n.toString(16); return hexToBytes(s.length % 2 ? '0' + s : s); };
const head = (n, base) => { if (n < 56) return Uint8Array.of(base + n); const l = bare(BigInt(n)); return concatBytes(Uint8Array.of(base + 55 + l.length), l); };
function rlp(x) {
  if (Array.isArray(x)) { const all = concatBytes(...x.map(rlp)); return concatBytes(head(all.length, 0xc0), all); }
  const b = typeof x === 'bigint' ? bare(x) : x; return b.length === 1 && b[0] < 128 ? b : concatBytes(head(b.length, 0x80), b);
}
// A signed transfer of USDC, ready to send (EIP-1559)
export function signTransfer(priv, { nonce, tip, max, gas, to, a }) {
  const call = hexToBytes('a9059cbb' + word(to) + word(hex(BigInt(a)))), parts = [CHAIN, nonce, tip, max, gas, hexToBytes(USDC.slice(2)), 0n, call, []], kind = Uint8Array.of(2);
  const s = secp256k1.sign(keccak_256(concatBytes(kind, rlp(parts))), priv), raw = concatBytes(kind, rlp([...parts, BigInt(s.recovery), s.r, s.s]));
  return { raw: '0x' + bytesToHex(raw), tx: '0x' + bytesToHex(keccak_256(raw)) };
}

// One connection to the network, opened when it's needed and closed when it's quiet
let ws = null, count = 0, quiet; const waiting = new Map();
const lost = () => Object.assign(new Error('Couldn’t reach the payment network. Check your connection and try again.'), { lost: true });
function connect() {
  if (ws) return ws.ready;
  const own = ws = new WebSocket(NODE), end = () => { if (ws !== own) return; ws = null; for (const w of waiting.values()) w.no(lost()); waiting.clear(); own.close(); };
  own.ready = new Promise((ok, no) => { own.onopen = () => ok(own); own.onclose = own.onerror = () => { no(lost()); end(); }; setTimeout(() => { no(lost()); if (own.readyState !== 1) end(); }, 10000); }); own.ready.catch(() => {});
  own.end = end;
  own.onmessage = e => { let r; try { r = JSON.parse(e.data); } catch { return; } const w = waiting.get(r?.id); if (!w) return; waiting.delete(r.id); r.error ? w.no(Object.assign(new Error(String(r.error.message).slice(0, 200)), { refused: true })) : w.ok(r.result); };
  return own.ready;
}
async function call(method, ...params) {
  const s = await connect(), id = ++count; clearTimeout(quiet); quiet = setTimeout(() => ws?.end(), 30000);
  return new Promise((ok, no) => { const t = setTimeout(() => { waiting.delete(id); no(lost()); s.end(); }, 12000), done = f => v => { clearTimeout(t); f(v); }; waiting.set(id, { ok: done(ok), no: done(no) }); s.send(JSON.stringify({ jsonrpc: '2.0', id, method, params })); });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const claim = (tx, pub) => `SendBloc test payment\n${tx}\n${pub}`; // ties a payment, which anyone can see, to the person who made it
async function right() { if (BigInt(await call('eth_chainId')) !== CHAIN) throw new Error('This isn’t the test network, so nothing was sent.'); }

export class Pay {
  constructor(chat) { this.chat = chat; this.me = chat.me.pay; this.busy = null; this.looked = {}; }
  async balance() { await right(); return Number(BigInt(await call('eth_getBalance', this.me.address, 'latest')) / TINY); } // rounded down
  // What the last message from this person gave as their address
  addressOf(conv) { return this.chat.msgs[conv]?.findLast(m => m.from === conv && !m.deleted && m.pay?.to)?.pay.to || null; }
  // Whether a request has been paid: by us, or by them once it's been checked
  paid(m) { return (this.chat.msgs[m.conv] || []).some(x => x.pay?.k === 'sent' && x.pay.id === m.pay.id && x.pay.a >= m.pay.a && x.from !== m.from && (x.from === this.chat.me.pub || x.pay.ok === 1)); }
  say(conv, text, pay) { return this.chat.send(conv, text, { pay }); }

  // Everything needed to show what a payment will cost before it's agreed to
  async quote(to, a) {
    if (!isAddress(to) || !isSum(a)) throw new Error('That amount or address isn’t right.');
    if (to === this.me.address) throw new Error('That’s your own payment address.');
    if (await this.pending()) throw new Error('Your last payment is still on its way. Wait for it to finish.');
    await right();
    const [have, block, nonce] = await Promise.all([call('eth_getBalance', this.me.address, 'latest'), call('eth_getBlockByNumber', 'latest', false), call('eth_getTransactionCount', this.me.address, 'pending')]);
    const base = BigInt(block.baseFeePerGas), tip = GWEI, max = (base * 2n > 20n * GWEI ? base * 2n : 20n * GWEI) + tip, full = BigInt(have);
    if (full < BigInt(a) * TINY) throw new Error(`You don’t have enough test money. You have ${usd(Number(full / TINY))}.`);
    let used; try { used = BigInt(await call('eth_estimateGas', { from: this.me.address, to: USDC, data: '0xa9059cbb' + word(to) + word(hex(BigInt(a))) })); } catch (e) { throw e.lost ? e : new Error('The network won’t allow this payment.'); }
    const gas = used * 3n / 2n; if (gas > 500000n || max > 10000n * GWEI) throw new Error('The network’s fee is unusually high right now. Try again later.');
    if (full < BigInt(a) * TINY + gas * max) throw new Error('You need a little more test money to cover the network’s fee.');
    return { to, a, nonce: BigInt(nonce), tip, max, gas, fee: Number(used * (base + tip) / TINY), have: Number(full / TINY) };
  }
  // The signed payment is stored before it's sent. If the app closes midway, sending the same one again can't pay twice.
  async pay(conv, q, { id, debt } = {}) {
    if (this.busy || await this.pending()) throw new Error('Your last payment is still on its way. Wait for it to finish.');
    const { raw, tx } = signTransfer(this.me.priv, q); await this.chat.db.put('paying', { raw, tx, conv, a: q.a, nonce: Number(q.nonce), at: Date.now(), ...(id && { id }), ...(debt && { debt }) });
    const r = await this.finish(); if (r === 'waiting') this.later(); return r;
  }
  // Keeps trying in the background, and says how it ended
  later() { clearTimeout(this.timer); this.timer = setTimeout(() => this.chat.stopped || this.keepOn(), 20000); }
  keepOn() { return this.finish().then(r => { if (r === 'waiting') this.later(); else this.onEnd?.(null); }, e => this.onEnd?.(e)); }
  pending() { return this.chat.db.get('paying'); }
  // Resolves to 'paid', or 'waiting' if the network hasn't answered yet. Throws if the payment won't happen.
  finish() { return this.busy ||= this.follow().finally(() => { this.busy = null; this.chat.onChange(); }); }
  async follow() {
    const p = await this.pending(); if (!p) return 'paid'; this.chat.onChange();
    const drop = async why => { await this.chat.db.del('paying'); throw new Error(why); };
    try {
      await right(); let r = await call('eth_getTransactionReceipt', p.tx), refused;
      if (!r) try { await call('eth_sendRawTransaction', p.raw); } catch (e) { if (!e.refused) throw e; if (!/already|known/i.test(e.message)) refused = e; }
      // Only a clear no ends it. After anything else it might still go through, and giving up could lead to paying twice.
      const no = refused && /insufficient|nonce|underpriced|fee|gas|block|invalid|revert/i.test(refused.message);
      for (let i = 0; !r && i < (refused ? 3 : 40) && !this.chat.stopped; i++) { await wait(500); r = await call('eth_getTransactionReceipt', p.tx); }
      if (!r && no) return await drop('The network didn’t accept the payment. Nothing was sent.');
      if (!r) return 'waiting';
      if (BigInt(r.status) !== 1n) return await drop('The payment failed, and only the network’s fee was charged. The other address may be blocked.');
    } catch (e) { if (e.lost) return 'waiting'; throw e; }
    if (!this.chat.msgs[p.conv]?.some(m => m.pay?.tx === p.tx)) await this.say(p.conv, `I sent you ${usd(p.a)} in test money. It isn’t real money.`, { k: 'sent', a: p.a, tx: p.tx, sig: this.me.sign(claim(p.tx, this.chat.me.pub)), ...(p.id && { id: p.id }) });
    await this.chat.db.del('paying'); if (p.debt) await this.onDebt?.(p.debt);
    return 'paid';
  }
  // Looks a payment up on the network instead of believing the message: it must have worked, be to us, be for that amount,
  // come from the sender, and not have been counted already.
  check(m) {
    const key = m.from + m.id, last = this.looked[key]; if (m.pay.ok || last === 'now' || Date.now() - last < 15000) return; this.looked[key] = 'now';
    (async () => {
      const { tx, a, sig } = m.pay; await right(); const r = await call('eth_getTransactionReceipt', tx);
      if (!r) { if (Date.now() - m.ts > 600000) m.pay.ok = -1; return; }
      const from = C.signerOf(claim(tx, m.from), sig), log = BigInt(r.status) === 1n && from && r.logs.find(l => l.address.toLowerCase() === USDC && l.topics[0] === MOVED && l.topics[1] === '0x' + word(from) && l.topics[2] === '0x' + word(this.me.address) && BigInt(l.data) === BigInt(a));
      const again = Object.values(this.chat.msgs).flat().some(x => x !== m && x.pay?.tx === tx && x.pay.ok === 1);
      m.pay.ok = log && !again ? 1 : -1; if (!m.deleted) await this.chat.db.put('m:' + key, m);
    })().catch(() => {}).finally(() => { this.looked[key] = Date.now(); this.chat.onChange(); if (!m.pay.ok && !this.chat.stopped) setTimeout(() => this.chat.onChange(), 15500); });
  }
}
export const usd = a => new Intl.NumberFormat([], { style: 'currency', currency: 'USD', maximumFractionDigits: a && a < UNIT ? 4 : 2 }).format(a < UNIT ? a / 1e6 : Math.floor(a / UNIT) / 100);
