// The screens for test payments: the wallet, sending, asking, and what the messages about them look like.
import { amountBox } from './amount.js';
import { readMoney } from './boards.js';
import { FAUCET, MOST, Pay, payOn, receiptUrl, UNIT, usd } from './pay.js';
import { newId } from './crypto.js';
import { openVault, vaultMode } from './vault.js';

export function makePay(ui) {
  const { h, btn, drawn, openSheet, closeSheet, ask, toast, personName, form, copy } = ui, TEST = 'Test money on Arc’s test network. It isn’t real and can’t be spent.';
  const of = chat => chat.pay ||= Object.assign(new Pay(chat), { onDebt: d => ui.settled(chat, d), onEnd: e => toast(e ? e.message : 'Your payment arrived') }), pay = () => of(ui.chat), me = () => ui.chat.me.pub, link = () => `${ui.SITE}/app/#test-payments`;
  const can = conv => payOn() && /^0[23]/.test(conv) && conv !== me() && ui.chat.convs[conv]?.state === 'ok';
  const row = (name, value) => h('div', { class: 'line' }, h('span', { class: 'grow muted' }, name), h('b', {}, value)), out = (text, href, cls = '') => h('a', { class: 'btn ' + cls, href, target: '_blank', rel: 'noopener noreferrer' }, text);
  const say = (conv, text, p) => pay().say(conv, text, p).catch(e => toast(e.message));

  const wallet = () => {
    const own = pay(), sum = h('p', { class: 'standing', role: 'status' }, 'Looking…'), look = () => { sum.textContent = 'Looking…'; own.balance().then(a => { sum.textContent = usd(a); }, e => { sum.textContent = e.message; }); }; look();
    return { title: 'Test payments', cards: 1, body: [h('p', {}, h('b', {}, TEST)), sum, btn('Check again', look),
      h('h3', {}, 'Get test money'), h('p', { class: 'muted' }, 'Copy your payment address, open Circle’s site, choose USDC and Arc Testnet, and paste it there. It’s free.'), h('p', { class: 'addr' }, own.me.shown), btn('Copy address', () => copy(own.me.shown, 'Address'), 'primary'), out('Open Circle’s site', FAUCET),
      h('h3', {}, 'Try it'), h('p', { class: 'muted' }, 'Open a chat, tap + and choose “Send test money”. The other person turns this on with the same link.'), btn('Copy the link for them', () => copy(link(), 'Link')),
      h('h3', {}, 'Good to know'), h('p', { class: 'muted' }, 'Payments on this network are public: anyone can see the amount and both addresses. So this address is separate from your SendBloc one, and people get it only when you share it. The network’s computers can see your IP address while you use this. Payments can’t be undone.'),
      btn('Turn off test payments', () => { localStorage.removeItem('testPay'); closeSheet(); ui.render(); })] };
  };
  const amount = (title, label, note, next) => openSheet(() => { const box = h('input', { name: 'a', required: true, inputmode: 'decimal', autocomplete: 'off', maxlength: 16 }); amountBox(box, () => 'USD');
    return { title, body: [form([h('label', { class: 'field' }, h('span', {}, 'Amount in dollars'), box), h('p', { class: 'muted' }, note)], label, async f => { const a = (readMoney(f.get('a'), 'USD') || 0) * UNIT; if (!a) throw new Error('Enter an amount.'); if (a > MOST) throw new Error(`You can send up to ${usd(MOST)} at a time.`); await next(a); })] }; });

  // what: { a, id, debt, to }. Without an amount it's asked for first; without an address, the other person is asked for theirs.
  async function send(conv, what = {}) {
    const to = what.to || pay().addressOf(conv), name = personName(conv);
    if (!to) { if (await ask(`Ask ${name} for a payment address?`, 'You need it once, before you can send test money. They choose whether to share it.', 'Ask')) { closeSheet(); say(conv, `I’d like to send you test money. It isn’t real money. To try it, open ${link()}`, { k: 'want' }); } return; }
    if (!what.a) return amount('Send test money', 'Continue', `To ${name}. ${TEST}`, a => review(conv, { ...what, a, to }));
    try { await review(conv, { ...what, to }); } catch (e) { toast(e.message); }
  }
  async function review(conv, what) {
    const own = pay(), q = await own.quote(what.to, what.a), mode = vaultMode(); if (pay() !== own) return;
    openSheet(() => ({ title: `Send ${usd(q.a)}?`, body: [row('To', personName(conv)), row('Address', `${q.to.slice(0, 8)}…${q.to.slice(-6)}`), row('Network fee', 'about ' + usd(q.fee)), row('You have', usd(q.have)),
      h('p', { class: 'muted' }, TEST + ' The amount and both addresses are public. Payments can’t be undone.' + (what.debt ? ' This also marks the expense as paid.' : '')),
      form([mode === 'password' && h('label', { class: 'field' }, h('span', {}, 'Password'), h('input', { name: 'pw', type: 'password', required: true, autocomplete: 'current-password' }))], `Send ${usd(q.a)}`, async f => {
        if (mode !== 'device') await openVault(f.get('pw')); // their password, fingerprint or face, for every payment
        const r = await own.pay(conv, q, what); closeSheet(); toast(r === 'paid' ? `${usd(q.a)} sent` : 'It’s on its way. SendBloc will tell them when it arrives.');
      })] }));
  }
  const request = conv => amount('Ask for test money', 'Ask', `${personName(conv)} gets your payment address with it. ${TEST}`, async a => { closeSheet(); say(conv, `Can you send me ${usd(a)} in test money? It isn’t real money. To try it, open ${link()}`, { k: 'ask', to: pay().me.address, a, id: newId() }); });

  return {
    can, send, wallet, of, on: payOn,
    tools: conv => can(conv) ? [['Send test money', ui.ICONS.money, () => send(conv)], ['Ask for test money', ui.ICONS.down, () => request(conv)]] : [],
    // Finishes a payment that was under way when the app closed
    resume(chat) { if (payOn()) of(chat).pending().then(p => p && of(chat).keepOn()).catch(() => {}); },
    card(m) {
      const p = m.pay, mine = m.from === me(), conv = m.conv, name = personName(conv), on = can(conv), own = pay();
      const box = (title, sub, ...rest) => h('div', { class: 'plan' }, h('span', { class: 'plan-top' }, h('i', {}, drawn(ui.ICONS.money, 20)), h('span', {}, h('b', {}, title), h('small', {}, sub))), rest);
      if (p.k === 'want') return box(mine ? 'You asked for a payment address' : `${name} wants to send you test money`, mine ? 'To send test money' : 'They need your payment address first.', !mine && on && btn('Share my payment address', () => say(conv, 'Here’s my payment address for test money.', { k: 'addr', to: own.me.address }), 'small'));
      if (p.k === 'addr') return box(mine ? 'You shared your payment address' : `${name} shared a payment address`, `${p.to.slice(0, 8)}…${p.to.slice(-6)} · test money`, !mine && on && btn('Send test money', () => send(conv), 'small'));
      if (p.k === 'ask') { const done = own.paid(m); return box(mine ? `You asked for ${usd(p.a)}` : `${name} asks for ${usd(p.a)}`, done ? 'Paid · test money' : 'Test money, not real', !mine && !done && on && (own.busy ? h('p', { class: 'muted', role: 'status' }, 'A payment is on its way…') : btn(`Send ${usd(p.a)}`, () => send(conv, { a: p.a, id: p.id, to: p.to }), 'small'))); }
      if (!mine) own.check(m);
      return box(mine ? `You sent ${usd(p.a)}` : p.ok === 1 ? `You received ${usd(p.a)}` : p.ok ? 'This payment isn’t real' : `Checking a payment of ${usd(p.a)}…`, mine || p.ok === 1 ? 'Test money · final' : p.ok ? 'The network has no such payment from them to you.' : 'Looking it up on the network', out('See it on the network', receiptUrl(p.tx), 'small'));
    },
  };
}
export const wantsPay = hash => hash === '#test-payments';
