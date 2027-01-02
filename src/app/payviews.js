// The screens for payments: the wallet, sending, asking, and what the messages about them look like. The same ones serve real
// and test money, with different words and with stricter rules for real money.
import { amountBox } from './amount.js';
import { readMoney } from './boards.js';
import { ARC, FAUCET, Pay, payCode, payOn, readAddress, readCode, REAL, TEST, UNIT, usd } from './pay.js';
import * as C from './crypto.js';
import { openVault, vaultMode } from './vault.js';
// The links that offer payments. Not in pay.js, because that is also part of the public library and the trial is private.
const HASH = { test: '#test-payments', real: '#payments' };

const WORDS = {
  test: { title: 'Test payments', money: 'test money', send: 'Send test money', ask: 'Ask for test money', tag: 'Test money', pay: 'Pay (test)', note: 'Test money on Arc’s test network. It isn’t real and can’t be spent.', cell: 'Play money',
    want: l => `I’d like to send you test money. It isn’t real money. To try it, open ${l}`, addr: 'Here’s my payment address for test money.', please: (a, l) => `Can you send me ${a} in test money? It isn’t real money. To try it, open ${l}` },
  real: { title: 'SendBloc Pay', money: 'money', send: 'Send money', ask: 'Ask for money', tag: 'USDC on Arc', pay: 'Pay', note: 'This is real money: USDC on the Arc network.', cell: 'Trial',
    want: l => `I’d like to send you money with SendBloc. To get it, open ${l}`, addr: 'Here’s my payment address. It takes USDC on the Arc network only.', please: (a, l) => `Can you send me ${a} in USDC? To pay with SendBloc, open ${l}` },
};
export function makePay(ui) {
  const kinds = [makeKind(ui, ARC), makeKind(ui, TEST)], live = () => kinds.filter(k => k.on()), kindOf = p => kinds[p.real ? 0 : 1];
  return {
    can: conv => kinds.some(k => k.can(conv)), on: () => live().length > 0, real: () => kinds[0].on(), test: () => kinds[1].on(), open: key => (key === 'real' ? kinds[0] : kinds[1]).open(), of: (chat, key = 'test') => kinds[key === 'real' ? 0 : 1].of(chat),
    shows: m => !!m.pay && kindOf(m.pay).can(m.conv), card: m => kindOf(m.pay).card(m), resume: chat => kinds.forEach(k => k.resume(chat)),
    tools: conv => kinds.flatMap(k => k.tools(conv)), cells: cell => live().map(k => cell(ui.ICONS.money, k.net.real ? 'green' : 'gray', k.T.title, () => k.open(), k.T.cell)),
    tab: () => kinds[0].tab(), scanned: text => kinds[0].on() && kinds[0].scanned(text),
    payers: conv => kinds.filter(k => k.can(conv)).map(k => [k.T.pay, k.send]),
  };
}
function makeKind(ui, net) {
  const { h, btn, drawn, openSheet, closeSheet, ask, toast, personName, form, copy } = ui, T = WORDS[net.key], NOTE = T.note;
  const of = chat => (chat.payers ||= {})[net.key] ||= Object.assign(new Pay(chat, net), { onDebt: (d, p) => ui.settled(chat, d, p), onEnd: e => toast(e ? e.message : 'Your payment arrived') }), pay = () => of(ui.chat), me = () => ui.chat.me.pub, link = () => ui.SITE + '/app/' + HASH[net.key];
  // Real money only where it can't be lost by clearing a browser or reaching the end of a temporary identity
  const on = () => payOn(net) && (!net.real || !ui.account());
  const can = conv => on() && /^0[23]/.test(conv) && conv !== me() && ui.chat.convs[conv]?.state === 'ok';
  const row = (name, value) => h('div', { class: 'line' }, h('span', { class: 'grow muted' }, name), h('b', {}, value)), out = (text, href, cls = '') => h('a', { class: 'btn ' + cls, href, target: '_blank', rel: 'noopener noreferrer' }, text);
  const say = (conv, text, p) => pay().say(conv, text, p).catch(e => toast(e.message));

  const open = () => !net.real ? openSheet(wallet) : ui.account() || vaultMode() === 'device' || !on() ? openSheet(start) : ui.goPay();
  // What someone agrees to before real money is turned on
  const start = () => {
    const stop = ui.account() || (vaultMode() === 'device' ? 'Set a password, or a fingerprint or face, for SendBloc first. Without one, anyone holding this device could send your money.' : '');
    return { title: 'Turn on SendBloc Pay', cards: 1, body: [h('p', {}, h('b', {}, 'This is an early trial with real money. Only put in what you could afford to lose.')),
      h('h3', {}, 'Before you start'), h('ul', { class: 'facts' }, ['Payments are in USDC, a digital dollar, on the Arc network. They’re final: nobody can undo or refund one, including SendBloc.', 'Your 12 words are the only key to your money. Anyone who has them can take it, and without them it’s gone if you lose this device.', 'Payments are public. Anyone can see the amount and both addresses, for good.', 'This feature hasn’t been checked by independent security experts yet.', `You can send people up to ${usd(net.most)} at a time and ${usd(net.day)} in 24 hours, from all your devices together.`].map(t => h('li', {}, t))),
      stop ? [h('p', { class: 'error' }, stop), !ui.account() && btn('Sign-in settings', () => openSheet(ui.signIn), 'primary')]
        : form([h('label', { class: 'agree' }, h('input', { type: 'checkbox', name: 'ok', required: true }), h('span', {}, 'I’m 18 or older, I’ve saved my 12 words, and I accept the ', h('a', { href: ui.SITE + '/terms.html', target: '_blank', rel: 'noopener noreferrer' }, 'Terms'), '.'))], 'Turn on payments', async f => { if (!f.get('ok')) throw new Error('Tick the box first.'); localStorage[net.flag] = '1'; closeSheet(); ui.goPay(); })] };
  };
  const wallet = () => {
    const own = pay(), sum = h('p', { class: 'standing', role: 'status' }, 'Looking…'), look = () => { if (net.real) return; sum.textContent = 'Looking…'; own.balance().then(a => { sum.textContent = usd(a); }, e => { sum.textContent = e.message; }); }; look();
    if (net.real) return { title: 'About SendBloc Pay', cards: 1, body: [h('p', {}, h('b', {}, NOTE)),
      h('h3', {}, 'Good to know'), h('p', { class: 'muted' }, `Payments are public, so this address is separate from your SendBloc one, and people get it only when you share it. The network’s computers can see your IP address while you use this. Your 12 words open this money in other wallet apps too, as the second account. You can send people up to ${usd(net.most)} at a time and ${usd(net.day)} in 24 hours, from all your devices together.`),
      btn('Turn off payments', async () => { if (!await ask('Turn off payments?', 'Any money stays at your payment address. You can turn payments on again to use it.', 'Turn off')) return; localStorage.removeItem(net.flag); closeSheet(); ui.render(); })] };
    return { title: T.title, cards: 1, body: [h('p', {}, h('b', {}, NOTE)), sum, btn('Check again', look),
      h('h3', {}, 'Get test money'), h('p', { class: 'muted' }, 'Copy your payment address, open Circle’s site, choose USDC and Arc Testnet, and paste it there. It’s free.'), h('p', { class: 'addr' }, own.me.shown), btn('Copy address', () => copy(own.me.shown, 'Address'), 'primary'), out('Open Circle’s site', FAUCET),
      h('h3', {}, 'Try it'), h('p', { class: 'muted' }, 'Open a chat, tap + and choose “Send test money”. The other person turns this on with the same link.'), btn('Copy the link for them', () => copy(link(), 'Link')),
      own.cash && [h('h3', {}, 'Cash out'), h('p', { class: 'muted' }, 'Move test money from Arc to a wallet on another network.'), btn('Cash out to another network', () => openSheet(cashOut)), cashed()],
      h('h3', {}, 'Good to know'), h('p', { class: 'muted' }, 'Payments on this network are public: anyone can see the amount and both addresses. So this address is separate from your SendBloc one, and people get it only when you share it. The network’s computers can see your IP address while you use this. Payments can’t be undone.'),
      btn('Turn off test payments', () => { localStorage.removeItem(net.flag); closeSheet(); ui.render(); })] };
  };
  const amount = (title, label, note, next) => openSheet(() => { const box = h('input', { name: 'a', required: true, inputmode: 'decimal', autocomplete: 'off', maxlength: 16 }); amountBox(box, () => 'USD');
    return { title, body: [form([h('label', { class: 'field' }, h('span', {}, 'Amount in dollars'), box), h('p', { class: 'muted' }, note)], label, async f => { const a = (readMoney(f.get('a'), 'USD') || 0) * UNIT; if (!a) throw new Error('Enter an amount.'); if (a > net.most) throw new Error(`You can send up to ${usd(net.most)} at a time.`); await next(a); })] }; });

  // what: { a, id, debt, to }. Without an amount it's asked for first; without an address, the other person is asked for theirs.
  async function send(conv, what = {}) {
    const to = what.to || pay().addressOf(conv), name = personName(conv);
    if (!to) { if (await ask(`Ask ${name} for a payment address?`, `You need it once, before you can send ${T.money}. They choose whether to share it.`, 'Ask')) { closeSheet(); say(conv, T.want(link()), { k: 'want' }); } return; }
    if (!what.a) return amount(T.send, 'Continue', `To ${name}. ${NOTE}`, a => review(conv, { ...what, a, to }));
    try { await review(conv, { ...what, to }); } catch (e) { toast(e.message); }
  }
  // Everyone confirms each payment with their password, fingerprint or face. Real money can't be sent without one.
  const confirmPay = (q, title, rows, note, done, what, conv, sent = `${usd(q.a)} sent`) => {
    const own = pay(), mode = vaultMode();
    openSheet(() => ({ title, body: [rows, row('Network fee', 'about ' + usd(q.fee)), row('You have', usd(q.have)), h('p', { class: 'muted' }, NOTE + ' ' + note),
      form([mode === 'password' && h('label', { class: 'field' }, h('span', {}, 'Password'), h('input', { name: 'pw', type: 'password', required: true, autocomplete: 'current-password' }))], `Send ${usd(q.a)}`, async f => {
        if (mode !== 'device') await openVault(f.get('pw')); else if (net.real) throw new Error('Set a password for SendBloc first, in Settings.');
        const debt = what.debt && ui.owed(own.chat, what.debt); if (what.debt && !debt) throw new Error('This expense has just changed. Close this and look at the amounts again.');
        const r = await own.pay(conv, q, { ...what, debt }); closeSheet(); toast(r === 'paid' ? sent : done);
      })] }));
  };
  const halves = a => h('p', { class: 'addr' }, a);
  async function review(conv, what) {
    const own = pay(), debt = what.debt && ui.owed(own.chat, what.debt); await own.unpaid(conv, what.id); if (what.debt && !debt) throw new Error('This expense has just changed. Look at the amounts again.'); const q = await own.quote(what.to, what.a, false, { conv, id: what.id, debt }); if (pay() !== own) return;
    const before = net.real && ui.chat.msgs[conv]?.filter(m => m.from === conv && m.pay?.real && m.pay.to).some(m => m.pay.to !== q.to);
    confirmPay(q, `Send ${usd(q.a)}?`, [row('To', personName(conv)), net.real ? halves(C.spelled(q.to.slice(2))) : row('Address', `${q.to.slice(0, 8)}…${q.to.slice(-6)}`), before && h('p', { class: 'error' }, `${personName(conv)} has used a different payment address before. If that surprises you, call them and ask.`)],
      'The amount and both addresses are public. Payments can’t be undone.' + (what.debt ? ' This also marks the expense as paid.' : ''), 'It’s on its way. SendBloc will tell them when it arrives.', what, conv);
  }
  // Paying an address, typed or scanned. If it belongs to someone we know, they're told in their chat as usual.
  // Anyone can say that an address is theirs, so when two people do, neither is believed.
  const ownersOf = to => Object.keys(ui.chat.convs).filter(c => can(c) && pay().addressOf(c) === to), ownerOf = to => { const l = ownersOf(to); return l.length === 1 ? l[0] : null; };
  const sendTo = (to = '', a = 0) => {
    const box = h('input', { name: 'a', required: true, inputmode: 'decimal', autocomplete: 'off', maxlength: 16 }), known = to && ownerOf(to); amountBox(box, () => 'USD'); if (a) { box.value = (a / 1e6).toFixed(2); box.dispatchEvent(new Event('input')); }
    return { title: known ? `Send to ${personName(known)}` : 'Send to an address', body: [!to && btn('Scan a QR code', ui.scan), form([h('label', { class: 'field' }, h('span', {}, 'Their address'), h('input', { name: 'to', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, maxlength: 60, placeholder: '0x…', value: to ? C.spelled(to.slice(2)) : '' })), h('label', { class: 'field' }, h('span', {}, 'Amount in dollars'), box),
      h('p', { class: 'muted' }, 'It must accept USDC on the Arc network. Money sent to the wrong place can’t be brought back.')], 'Continue', async f => {
      const to = readAddress(f.get('to')), a = (readMoney(f.get('a'), 'USD') || 0) * UNIT; if (!to) throw new Error('That address isn’t right. Copy it again.'); if (!a) throw new Error('Enter an amount.');
      const who = ownerOf(to); if (who) return review(who, { to, a });
      const own = pay(), q = await own.quote(to, a); if (pay() !== own) return;
      confirmPay(q, `Send ${usd(q.a)}?`, [row('To', ownersOf(to).length ? 'More than one of your contacts gave this address' : 'Nobody in your chats'), halves(C.spelled(to.slice(2)))], 'Check the whole address. The amount and both addresses are public. Payments can’t be undone.', 'It’s on its way.', {}, null);
    })] };
  };
  const people = (title, note, pick, more) => () => { const l = Object.keys(ui.chat.convs).filter(can).sort((x, y) => (ui.chat.msgs[y]?.at(-1)?.ts || 0) - (ui.chat.msgs[x]?.at(-1)?.ts || 0));
    return { title, body: [more, l.length ? h('div', { class: 'who-list' }, l.map(c => h('button', { type: 'button', class: 'conv who-row', onclick: () => pick(c) }, ui.avatar(c), h('span', { class: 'conv-main' }, h('b', {}, personName(c)))))) : h('p', { class: 'muted' }, 'You don’t have any contacts yet. Add someone in Chats first.'), note && h('p', { class: 'muted' }, note)] }; };
  const sendSheet = people('Send money', '', c => send(c), btn('To an address or QR code', () => openSheet(() => sendTo())));
  const receive = () => {
    const own = pay(), cv = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR code with your payment address' }), box = h('input', { inputmode: 'decimal', autocomplete: 'off', maxlength: 16, 'aria-label': 'Amount in dollars (optional)' }), state = h('p', { class: 'muted', role: 'status' }, 'Waiting for a payment…'); amountBox(box, () => 'USD');
    const draw = () => ui.qr(cv, payCode(net, own.me.shown, (readMoney(box.value, 'USD') || 0) * UNIT)); box.addEventListener('input', draw); draw();
    let last = null; const watch = async () => { const a = await own.balance().catch(() => null); if (!cv.isConnected || pay() !== own) return; if (a !== null) { if (last !== null && a > last) { state.textContent = `${usd(a - last)} arrived`; state.className = 'standing'; ui.render(); } last = a; } setTimeout(() => cv.isConnected && watch(), 4000); }; setTimeout(watch, 0);
    return { title: 'Receive money', body: [cv, state, h('p', { class: 'addr middle' }, own.me.shown), btn('Copy address', () => copy(own.me.shown, 'Address'), 'primary'), btn('Ask someone in a chat', () => openSheet(people('Ask for money', 'They get your payment address with it.', c => request(c)))),
      h('label', { class: 'field' }, h('span', {}, 'Amount in dollars (optional)'), box), h('p', { class: 'muted' }, 'Only send USDC on the Arc network to this address. Money sent on another network may be lost.')] };
  };
  // What the camera saw. Returns whether it was about a payment.
  const scanned = text => { const c = readCode(net, text); if (!c) return false; if (c.to === pay().me.address) throw new Error('That’s your own payment code.'); openSheet(() => sendTo(c.to, c.a)); toast('Code scanned'); return true; };
  const tab = () => {
    const own = pay(), all = own.history(), day = t => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }); own.refresh();
    const line = x => h('a', { class: 'plan-row', href: net.site + x.tx, target: '_blank', rel: 'noopener noreferrer' }, x.who ? ui.avatar(x.who) : h('i', {}, drawn(ui.ICONS.money, 20)), h('span', { class: 'grow' }, h('b', {}, x.who ? personName(x.who) : x.own ? 'Your other wallet' : `${x.to.slice(0, 8)}…${x.to.slice(-6)}`), h('small', {}, `${x.in ? 'Received' : 'Sent'} · ${day(x.at)}`)), h('b', { class: 'sum' + (x.in ? ' in' : '') }, (x.in ? '+' : '−') + usd(x.a)));
    return h('div', { class: 'tab-page' },
      h('section', { class: 'purse' }, h('small', {}, 'Balance'), h('p', { class: 'big-sum', role: 'status' }, own.have === undefined ? own.trouble ? '—' : '…' : usd(own.have)), h('small', {}, own.trouble || 'USDC on Arc · real money'), h('button', { type: 'button', class: 'again', onclick: () => { own.refresh(0); toast('Checking…'); } }, 'Refresh')),
      h('div', { class: 'tiles' }, [['Send', ui.ICONS.send, () => openSheet(sendSheet)], ['Receive', ui.ICONS.qr, () => openSheet(receive)], ['Scan', ui.ICONS.scan, ui.scan]].map(([n, path, f]) => h('button', { type: 'button', 'aria-label': n, onclick: f }, h('i', {}, drawn(path, 22)), n))),
      own.busy && h('p', { class: 'offline', role: 'status' }, 'A payment is on its way…'),
      h('section', {}, h('h3', {}, 'Recent'), all.length ? h('div', { class: 'plan-rows' }, all.slice(0, 30).map(line)) : h('p', { class: 'muted none' }, 'Payments you send and receive in chats appear here.')),
      h('div', { class: 'cells' }, ui.cell(ui.ICONS.down, 'green', 'Add money', () => openSheet(addMoney)), ui.cell(ui.ICONS.next, 'orange', 'Take money out', () => openSheet(takeOut)), ui.cell(ui.ICONS.globe, 'gray', 'See everything on the network', () => window.open(net.site.replace('/tx/', '/address/') + own.me.shown, '_blank', 'noopener')), ui.cell(ui.ICONS.lock, 'blue', 'About SendBloc Pay', () => openSheet(wallet))));
  };
  const addMoney = () => ({ title: 'Add money', body: [h('ol', { class: 'steps' }, ['Open an exchange or wallet that has USDC and supports Arc.', 'Choose to send or withdraw USDC, and pick the Arc network. Money sent on any other network may be lost.', 'Paste your payment address, or scan its code. Try a small amount first.'].map(t => h('li', {}, t))), h('p', { class: 'addr' }, pay().me.shown), btn('Copy address', () => copy(pay().me.shown, 'Address'), 'primary'), btn('Show my QR code', () => openSheet(receive))] });
  const takeOut = () => {
    const box = h('input', { name: 'a', inputmode: 'decimal', autocomplete: 'off', maxlength: 16 }); amountBox(box, () => 'USD');
    return { title: 'Take money out', body: [form([h('label', { class: 'field' }, h('span', {}, 'Address of your wallet'), h('input', { name: 'to', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, maxlength: 60, placeholder: '0x…' })), h('label', { class: 'field' }, h('span', {}, 'Amount in dollars'), box),
      h('label', { class: 'agree' }, h('input', { type: 'checkbox', name: 'all' }), h('span', {}, 'Send everything')), h('p', { class: 'muted' }, 'It must accept USDC on the Arc network. If you’re not sure, send a small amount first: money sent to the wrong place can’t be brought back.')], 'Continue', async f => {
      const to = readAddress(f.get('to')), a = f.get('all') ? 'all' : (readMoney(f.get('a') || '', 'USD') || 0) * UNIT; if (!to) throw new Error('That address isn’t right. Copy it again from your wallet.'); if (!a) throw new Error('Enter an amount.');
      const own = pay(), q = await own.quote(to, a, true); if (pay() !== own) return;
      confirmPay(q, `Send ${usd(q.a)}?`, [row('To', 'Another wallet'), halves(C.spelled(to.slice(2)))], 'Check the whole address. Payments can’t be undone.', 'It’s on its way.', {}, null);
    })] };
  };
  // To a wallet on another network, delivered by Circle
  const cashOut = () => {
    const { places } = pay().cash, box = h('input', { name: 'a', required: true, inputmode: 'decimal', autocomplete: 'off', maxlength: 16 }); amountBox(box, () => 'USD');
    return { title: 'Cash out', body: [form([h('label', { class: 'field' }, h('span', {}, 'Network'), h('select', { name: 'net' }, Object.entries(places).map(([k, p]) => h('option', { value: k }, p.name + (net.real ? '' : ' (test network)'))))),
      h('label', { class: 'field' }, h('span', {}, 'Address of your wallet'), h('input', { name: 'to', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, maxlength: 60, placeholder: '0x…' })), h('label', { class: 'field' }, h('span', {}, 'Amount in dollars'), box),
      h('p', { class: 'muted' }, 'Use a wallet of your own, not an exchange: some exchanges don’t credit money that arrives this way. The delivery fee is taken from the amount.')], 'Continue', async f => {
      const to = readAddress(f.get('to')), a = (readMoney(f.get('a') || '', 'USD') || 0) * UNIT, key = f.get('net'), name = places[key]?.name; if (!to) throw new Error('That address isn’t right. Copy it again from your wallet.'); if (!a) throw new Error('Enter an amount.');
      const own = pay(), q = await own.quoteOut(to, a, key); if (pay() !== own) return;
      confirmPay(q, `Cash out ${usd(a)}?`, [row('To', `Your wallet on ${name}`), halves(C.spelled(to.slice(2))), row('Delivery fee', usd(q.out.cost)), row('You’ll get', 'about ' + usd(q.out.gets))], `Check the whole address, and that the wallet works on ${name}. Circle makes the delivery. This can’t be undone.`, 'It’s on its way. Look under Test payments to see when it arrives.', {}, null, `On its way to ${name}`);
    })] };
  };
  // Where each one is. Asks again every few seconds while it's on the screen.
  const cashed = () => {
    const own = pay(), list = h('div', { class: 'plan-rows', role: 'status' });
    const line = x => { const p = own.cash.places[x.out.place] || {}, late = Date.now() - x.at > 1800000; return h('a', { class: 'plan-row', href: x.out.tx ? p.site + x.out.tx : net.site + x.tx, target: '_blank', rel: 'noopener noreferrer' }, h('i', {}, drawn(ui.ICONS.next, 20)), h('span', { class: 'grow' }, h('b', {}, `${p.name} · ${x.to.slice(0, 6)}…${x.to.slice(-4)}`), h('small', {}, x.out.tx ? `Arrived: ${usd(x.out.gets)}` : late ? 'Taking longer than usual. It left Arc, and Circle still has to deliver it.' : 'On its way…')), h('b', { class: 'sum' }, '−' + usd(x.a))); };
    const look = async () => { const l = await own.outs().catch(() => null); if (!list.isConnected || pay() !== own) return; if (l) list.replaceChildren(...[own.busy && h('p', { class: 'muted' }, 'A payment is on its way…'), ...l.slice(0, 10).map(line)].filter(Boolean)); setTimeout(() => list.isConnected && look(), 4000); };
    setTimeout(look, 0); return list;
  };
  const request = conv => amount(T.ask, 'Ask', `${personName(conv)} gets your payment address with it. ${NOTE}`, async a => { closeSheet(); say(conv, T.please(usd(a), link()), { k: 'ask', to: pay().me.address, a, id: C.newId() }); });

  return {
    net, T, can, send, open, of, on, tab, scanned,
    tools: conv => can(conv) ? [[T.send, ui.ICONS.money, () => send(conv)], [T.ask, ui.ICONS.down, () => request(conv)]] : [],
    // Finishes a payment that was under way when the app closed
    resume(chat) { if (net.real ? REAL : on()) of(chat).pending().then(p => p && of(chat).keepOn()).catch(() => {}); },
    card(m) {
      const p = m.pay, mine = m.from === me(), conv = m.conv, name = personName(conv), on = can(conv), own = pay();
      const box = (title, sub, ...rest) => h('div', { class: 'plan' }, h('span', { class: 'plan-top' }, h('i', {}, drawn(ui.ICONS.money, 20)), h('span', {}, h('b', {}, title), h('small', {}, sub))), rest);
      if (p.k === 'want') return box(mine ? 'You asked for a payment address' : `${name} wants to send you ${T.money}`, mine ? 'To send ' + T.money : 'They need your payment address first.', !mine && on && btn('Share my payment address', () => say(conv, T.addr, { k: 'addr', to: own.me.address }), 'small'));
      if (p.k === 'addr') return box(mine ? 'You shared your payment address' : `${name} shared a payment address`, `${p.to.slice(0, 8)}…${p.to.slice(-6)} · ${net.real ? T.tag : T.money}`, !mine && on && btn(T.send, () => send(conv), 'small'));
      if (p.k === 'ask') { const done = own.paid(m); return box(mine ? `You asked for ${usd(p.a)}` : `${name} asks for ${usd(p.a)}`, net.real ? (done ? 'Paid · ' : '') + T.tag : done ? 'Paid · test money' : 'Test money, not real', !mine && !done && on && (own.busy ? h('p', { class: 'muted', role: 'status' }, 'A payment is on its way…') : btn(`Send ${usd(p.a)}`, () => send(conv, { a: p.a, id: p.id, to: p.to }), 'small'))); }
      if (!mine) own.check(m);
      return box(mine ? `You sent ${usd(p.a)}` : p.ok === 1 ? `You received ${usd(p.a)}` : p.ok === -2 ? 'This payment wasn’t found' : p.ok ? 'This payment isn’t real' : `Checking a payment of ${usd(p.a)}…`, mine || p.ok === 1 ? T.tag + ' · final' : p.ok ? 'The network has no such payment from them to you.' : 'Looking it up on the network', out('See it on the network', net.site + p.tx, 'small'));
    },
  };
}
// Which kind of payments a link turns on, if any
export const wantsPay = hash => hash === HASH.test ? 'test' : REAL && hash === HASH.real ? 'real' : null;
