// Cashing out: moving USDC from Arc to a wallet on another network, with Circle's own transfer contract (CCTP). The USDC is
// destroyed on Arc, and Circle creates the same amount on the other network and delivers it, for a fee taken from the amount.
// SendBloc never holds it. Circle sees the transfer, which is public, and the IP address that asks about it.
import { hexToBytes } from '@noble/hashes/utils';
const CIRCLE = typeof __CIRCLE__ === 'undefined' ? 'https://iris-api-sandbox.circle.com' : __CIRCLE__;
// From developers.circle.com/cctp/references/contract-addresses. usdc: where money sent by mistake would be lost.
export const CASH_TEST = { api: CIRCLE, from: 26, bridge: '0x8fe6b999dc680ccfdd5bf7eb0974218be2542daa', places: {
  base: { name: 'Base', domain: 6, usdc: '0x036cbd53842c5426634e7929541ec2318f3dcf7e', site: 'https://sepolia.basescan.org/tx/' },
  arbitrum: { name: 'Arbitrum', domain: 3, usdc: '0x75faf114eafb1bdbe2f0316df893fd58ce46aa4d', site: 'https://sepolia.arbiscan.io/tx/' },
  ethereum: { name: 'Ethereum', domain: 0, usdc: '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238', site: 'https://sepolia.etherscan.io/tx/' } } };

const num = n => BigInt(n).toString(16).padStart(64, '0'), adr = a => a.slice(2).padStart(64, '0');
export const allowCall = (bridge, a) => hexToBytes('095ea7b3' + adr(bridge) + num(a)); // approve(address,uint256), for exactly this much
// depositForBurnWithHook(...), with the note that asks Circle to deliver it: "cctp-forward", version 0, nothing more
const NOTE = '636374702d666f72776172640000000000000000000000000000000000000000';
export const burnCall = ({ a, domain, to, usdc, cost, speed }) => hexToBytes('779b432d' + [num(a), num(domain), adr(to), adr(usdc), num(0), num(cost), num(speed), num(256), num(32), NOTE].join(''));

async function ask(cash, path) {
  let r; try { r = await fetch(cash.api + path, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(10000) }); } catch { throw Object.assign(new Error('Couldn’t reach Circle’s transfer service. Try again in a moment.'), { lost: true }); }
  if (r.status === 404) return null; if (!r.ok) throw Object.assign(new Error('Circle’s transfer service isn’t answering. Try again in a moment.'), { lost: true });
  return r.json().catch(() => null);
}
// What delivery costs now, in millionths of a dollar, with a tenth more in case the other network gets busier meanwhile.
export async function delivery(cash, place, a) {
  const l = await ask(cash, `/v2/burn/USDC/fees/${cash.from}/${place.domain}?forward=true`), x = Array.isArray(l) && (l.find(x => x?.finalityThreshold === 1000) || l.find(x => x?.finalityThreshold === 2000)), med = x?.forwardFee?.med, rate = x?.minimumFee;
  if (!Number.isSafeInteger(med) || med <= 0 || typeof rate !== 'number' || !(rate >= 0 && rate <= 100)) throw new Error('Circle’s transfer service gave no fee. Try again in a moment.');
  const cost = Math.ceil(med * 1.1) + Math.ceil(a * rate / 10000); if (cost > 5_000_000) throw new Error(`Delivery to ${place.name} is unusually expensive right now. Try again later.`);
  return { cost, speed: x.finalityThreshold };
}
// Whether it has been delivered: the payment on the other network, or null if not yet. What Circle says is compared with what was sent.
export async function delivered(cash, { tx, a, to, out }) {
  const r = await ask(cash, `/v2/messages/${cash.from}?transactionHash=${tx}`), m = r?.messages?.[0], b = m?.decodedMessage?.decodedMessageBody, hash = m?.destinationMintTxHash || m?.forwardTxHash;
  if (!m || m.forwardState !== 'COMPLETE' || !/^0x[0-9a-f]{64}$/i.test(hash)) return null;
  if (String(b?.amount) !== String(a) || String(b?.mintRecipient).toLowerCase() !== to || String(m.decodedMessage.destinationDomain) !== String(cash.places[out.place]?.domain)) return null;
  const took = Number(b.feeExecuted); return { hash: hash.toLowerCase(), gets: Number.isSafeInteger(took) && took >= 0 && took < a ? a - took : out.gets };
}
