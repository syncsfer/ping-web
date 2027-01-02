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
const ART = {
  up: 'M11 20V7.800l-5.600 5.600L4 12l8-8 8 8-1.400 1.400L13 7.800V20z', down: 'M13 4v12.200l5.600-5.600L20 12l-8 8-8-8 1.400-1.400 5.600 5.600V4z', out: 'M4 11h12.200l-5.600-5.600L12 4l8 8-8 8-1.400-1.400 5.600-5.600H4z',
  eye: 'M12 4.500C7 4.500 2.730 7.610 1 12c1.730 4.390 6 7.500 11 7.500s9.270-3.110 11-7.500c-1.730-4.390-6-7.500-11-7.500zM12 17c-2.760 0-5-2.240-5-5s2.240-5 5-5 5 2.240 5 5-2.240 5-5 5zm0-8c-1.660 0-3 1.340-3 3s1.340 3 3 3 3-1.340 3-3-1.340-3-3-3z',
  again: 'M17.650 6.350A8 8 0 1 0 19.730 14h-2.080A6 6 0 1 1 12 6c1.660 0 3.140.690 4.220 1.780L13 11h7V4z', bolt: 'M13 2 4 14h6l-1 8 9-12h-6z', check: 'M9.500 18.200 3.800 12.500l1.900-1.900 3.800 3.800 8.800-8.800 1.900 1.900z',
  share: 'M11 15V6.800L8.400 9.400 7 8l5-5 5 5-1.400 1.400L13 6.800V15zM5 11h3v2H7v6h10v-6h-1v-2h3v10H5z', copy: 'M8 3h12v13h-3v5H4V8h4zm2 2v3h7v6h1V5zM6 10v9h9v-9z', clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3h2v5.200l3.700 2.200-1 1.700L11 13.300z',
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
  const short = a => `${a.slice(0, 6)}…${a.slice(-4)}`, lines = (...l) => h('div', { class: 'facts-card' }, l), fact = (name, value, cls = '') => h('div', { class: 'fact ' + cls }, h('span', {}, name), h('b', {}, value));
  const copies = (text, what) => h('button', { type: 'button', class: 'mini', 'aria-label': 'Copy ' + what, onclick: () => copy(text, 'Address') }, drawn(ART.copy, 16));
  // $5.24 with the cents smaller, like a price tag
  const price = a => { const t = usd(a), m = t.match(/^(.+?)([.,]\d+)$/); return m ? [m[1], h('span', { class: 'cents' }, m[2])] : [t]; };
  const coin = (size = 44) => { const el = h('span', { class: 'coin', 'aria-hidden': 'true' }, '$'); el.style.width = el.style.height = size + 'px'; return el; };
  // Slide to send. A tap isn't enough, so a payment can't be made by brushing the screen. Under the slider is a real button, for
  // keyboards and screen readers, and it's shown instead if the slide couldn't bring up the fingerprint or face question.
  const slider = (fields, label, submit) => {
    const err = h('p', { class: 'error', role: 'alert' }), words = h('span', {}, 'Slide to send'), knob = h('i', {}, drawn(ART.out, 22)), track = h('div', { class: 'track', 'aria-hidden': 'true' }, words, knob), go = h('button', { type: 'submit', class: 'btn primary' }, label), box = h('div', { class: 'slide' }, go, track);
    let from = null, at = 0, busy = false; const room = () => track.clientWidth - knob.offsetWidth - 8, move = x => { at = Math.max(0, Math.min(room(), x)); knob.style.transform = `translateX(${at}px)`; words.style.opacity = String(Math.max(0, 1 - at / room() * 1.6)); };
    const back = () => { track.classList.remove('held'); move(0); }, f = h('form', { onsubmit: async e => {
      e.preventDefault(); if (busy) return; busy = true; err.textContent = ''; go.disabled = true; box.classList.add('busy'); move(0); words.textContent = 'One moment…'; words.style.opacity = '1';
      try { await submit(new FormData(f), f); } catch (x) { err.textContent = x.message; if (vaultMode() === 'passkey') box.classList.add('plain'); }
      busy = false; go.disabled = false; box.classList.remove('busy'); words.textContent = 'Slide to send'; back();
    } }, fields, err, box);
    f.addEventListener('invalid', back, true);
    knob.addEventListener('pointerdown', e => { if (busy || e.button) return; e.preventDefault(); from = e.clientX; knob.setPointerCapture(e.pointerId); track.classList.add('held'); });
    knob.addEventListener('pointermove', e => { if (from !== null) move(e.clientX - from); });
    knob.addEventListener('pointerup', () => { if (from === null) return; from = null; if (at < room() * .92) { const tapped = at < 6; back(); if (tapped) { track.classList.remove('nudge'); void track.offsetWidth; track.classList.add('nudge'); } } else { track.classList.remove('held'); f.requestSubmit(go); } });
    knob.addEventListener('pointercancel', () => { from = null; back(); });
    return f;
  };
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
    if (net.real) return { title: 'About SendBloc Pay', look: 'pay', cards: 1, body: [h('p', {}, h('b', {}, NOTE)),
      h('h3', {}, 'Good to know'), h('p', { class: 'muted' }, `Payments are public, so this address is separate from your SendBloc one, and people get it only when you share it. The network’s computers can see your IP address while you use this. Your 12 words open this money in other wallet apps too, as the second account. You can send people up to ${usd(net.most)} at a time and ${usd(net.day)} in 24 hours, from all your devices together.`),
      btn('Turn off payments', async () => { if (!await ask('Turn off payments?', 'Any money stays at your payment address. You can turn payments on again to use it.', 'Turn off')) return; localStorage.removeItem(net.flag); closeSheet(); ui.render(); })] };
    return { title: T.title, look: 'pay', cards: 1, body: [h('p', {}, h('b', {}, NOTE)), sum, btn('Check again', look),
      h('h3', {}, 'Get test money'), h('p', { class: 'muted' }, 'Copy your payment address, open Circle’s site, choose USDC and Arc Testnet, and paste it there. It’s free.'), h('p', { class: 'addr' }, own.me.shown), btn('Copy address', () => copy(own.me.shown, 'Address'), 'primary'), out('Open Circle’s site', FAUCET),
      h('h3', {}, 'Try it'), h('p', { class: 'muted' }, 'Open a chat, tap + and choose “Send test money”. The other person turns this on with the same link.'), btn('Copy the link for them', () => copy(link(), 'Link')),
      own.cash && [h('h3', {}, 'Cash out'), h('p', { class: 'muted' }, 'Move test money from Arc to a wallet on another network.'), btn('Cash out to another network', () => openSheet(cashOut)), cashed()],
      h('h3', {}, 'Good to know'), h('p', { class: 'muted' }, 'Payments on this network are public: anyone can see the amount and both addresses. So this address is separate from your SendBloc one, and people get it only when you share it. The network’s computers can see your IP address while you use this. Payments can’t be undone.'),
      btn('Turn off test payments', () => { localStorage.removeItem(net.flag); closeSheet(); ui.render(); })] };
  };
  // Where an amount is entered, large, with whatever else is needed below it. Coming back to it finds it as it was left.
  const entry = o => {
    const build = () => {
      const own = pay(), was = o.was || {}, box = h('input', { name: 'a', required: !o.all, inputmode: 'decimal', autocomplete: 'off', maxlength: 16, 'aria-label': 'Amount in dollars' }), fit = () => { box.style.width = `calc(${Math.max(4, box.value.length)}ch + .1em)`; box.parentNode?.classList.toggle('long', box.value.length > 7); };
      amountBox(box, () => 'USD'); const start = was.a ?? (o.a ? (o.a / 1e6).toFixed(2) : ''); if (start) { box.value = start; box.dispatchEvent(new Event('input')); } box.addEventListener('input', fit); fit();
      const have = h('p', { class: 'muted middle' }), tell = () => { if (own.have !== undefined && !localStorage.hideSum) have.textContent = `You have ${usd(own.have)}`; }; if (!o.ask) { tell(); own.balance().then(tell, () => {}); }
      const f = form([o.conv && h('div', { class: 'whom' }, ui.avatar(o.conv), h('b', {}, personName(o.conv))), h('div', { class: 'enter' }, h('span', { 'aria-hidden': 'true' }, '$'), box), have,
        o.before?.(was), o.address && h('label', { class: 'field' }, h('span', {}, o.address), h('input', { name: 'to', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, maxlength: 60, placeholder: '0x…', value: was.to ?? o.to ?? '' })),
        o.all && h('label', { class: 'agree' }, h('input', { type: 'checkbox', name: 'all', checked: !!was.all }), h('span', {}, 'Send everything')), h('p', { class: 'muted middle' }, o.note)], o.label || 'Continue', async f => {
        o.was = Object.fromEntries(f); const to = o.address && readAddress(f.get('to')), a = o.all && f.get('all') ? 'all' : (readMoney(f.get('a') || '', 'USD') || 0) * UNIT;
        if (o.address && !to) throw new Error(o.wrong || 'That address isn’t right. Copy it again from your wallet.'); if (!a) throw new Error('Enter an amount.'); if (o.most && a > o.most) throw new Error(`You can send up to ${usd(o.most)} at a time.`);
        await o.next({ a, to, f, back: () => openSheet(build) });
      });
      return { title: o.title, look: 'pay', back: o.back, body: [f] };
    };
    return build;
  };

  // what: { a, id, debt, to }. Without an amount it's asked for first; without an address, the other person is asked for theirs.
  async function send(conv, what = {}) {
    const to = what.to || pay().addressOf(conv), name = personName(conv);
    if (!to) { if (await ask(`Ask ${name} for a payment address?`, `You need it once, before you can send ${T.money}. They choose whether to share it.`, 'Ask')) { closeSheet(); say(conv, T.want(link()), { k: 'want' }); } return; }
    if (!what.a) return openSheet(entry({ title: T.send, conv, note: NOTE, most: net.most, next: ({ a, back }) => review(conv, { ...what, a, to }, back) }));
    try { await review(conv, { ...what, to }); } catch (e) { toast(e.message); }
  }
  // Everyone confirms each payment with their password, fingerprint or face. Real money can't be sent without one.
  // x: who: their name, pic, address, warn, note, facts: more lines, back, what, conv, and whether it's for another network
  const confirmPay = (q, x) => {
    const own = pay(), mode = vaultMode(), what = x.what || {}, total = usd(q.a + q.fee);
    openSheet(() => ({ title: x.title || 'Review', look: 'pay', back: x.back, body: [
      h('div', { class: 'grand' }, h('p', {}, h('b', {}, usd(q.a)), h('span', {}, 'USDC')), h('small', {}, net.real ? 'Real money, on the Arc network' : 'Test money, not real')),
      h('div', { class: 'route', 'aria-hidden': 'true' }, h('span', {}, ui.avatar(me()), h('small', {}, 'You')), h('i'), coin(), h('i'), h('span', {}, x.pic || h('span', { class: 'avatar plainpic' }, drawn(ui.ICONS.money, 24)), h('small', {}, x.who === 'your wallet' ? 'Your wallet' : x.who))),
      x.warn && h('p', { class: 'error' }, x.warn),
      lines(x.to && fact('To', x.to), h('div', { class: 'fact tall' }, h('span', {}, 'Address'), h('p', { class: 'addr' }, C.spelled(q.to.slice(2)))), x.facts, fact('Network fee', 'about ' + usd(q.fee)), !x.away && fact('Arrives', [drawn(ART.bolt, 15), 'In about a second']), fact('Total', 'about ' + total, 'total')),
      h('p', { class: 'muted middle' }, x.note),
      slider([mode === 'password' && h('label', { class: 'field' }, h('span', {}, 'Password'), h('input', { name: 'pw', type: 'password', required: true, autocomplete: 'current-password' }))], `Send ${usd(q.a)}`, async (f, el) => {
        if (mode !== 'device') await openVault(f.get('pw')); else if (net.real) throw new Error('Set a password for SendBloc first, in Settings.');
        const debt = what.debt && ui.owed(own.chat, what.debt); if (what.debt && !debt) throw new Error('This expense has just changed. Close this and look at the amounts again.');
        const from = performance.now(), r = await own.pay(x.conv || null, q, { ...what, debt }), took = performance.now() - from, done = r === 'paid', text = x.away ? `On its way to ${x.away}` : done ? 'Sent' : 'On its way';
        if (!el.isConnected || pay() !== own) return toast(done && !x.away ? `${usd(q.a)} sent` : text); // closed meanwhile
        openSheet(() => sent(q, x, done, text, took, total));
      })] }));
  };
  const sent = (q, x, done, text, took, total) => { const good = done && !x.away, url = net.site + q.tx;
    const receipt = async () => { const t = `${usd(q.a)} in ${net.real ? 'USDC on Arc' : 'test money'} to ${x.who}`; if (!navigator.share) return copy(`${t}\n${url}`, 'Receipt'); try { await navigator.share({ title: 'Payment receipt', text: t, url }); } catch (e) { if (e.name !== 'AbortError') copy(`${t}\n${url}`, 'Receipt'); } };
    return { title: text, look: 'pay sent', body: [h('div', { class: 'badge' + (good ? '' : ' soon'), 'aria-hidden': 'true' }, drawn(good ? ART.check : ART.clock, 46)), h('p', { class: 'headline', role: 'status' }, text), h('p', { class: 'middle under' }, `${usd(q.a)} to ${x.who}`),
      !done ? h('p', { class: 'muted middle' }, 'The network is slow to answer. SendBloc finishes this by itself and tells you when it has arrived.') : x.away && h('p', { class: 'muted middle' }, 'Look under Test payments to see when it arrives.'),
      lines(fact('Address', [short(C.spelled(q.to.slice(2))), copies(C.spelled(q.to.slice(2)), 'address')]), fact('Transaction', h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, short(q.tx), drawn(ui.ICONS.next, 15))), good && fact('Confirmed in', [drawn(ART.bolt, 15), `${(Math.max(took, 100) / 1000).toFixed(1)} seconds`], 'fast'), fact('Total', 'about ' + total, 'total')),
      h('button', { type: 'button', class: 'textual', onclick: receipt }, drawn(ART.share, 18), 'Share receipt'), btn('Done', () => closeSheet(), 'primary')] }; };
  async function review(conv, what, back) {
    const own = pay(), debt = what.debt && ui.owed(own.chat, what.debt); await own.unpaid(conv, what.id); if (what.debt && !debt) throw new Error('This expense has just changed. Look at the amounts again.'); const q = await own.quote(what.to, what.a, false, { conv, id: what.id, debt }); if (pay() !== own) return;
    const last = net.real && await own.chat.db.get(`payto-${net.key}${conv}`), before = net.real && (last && last !== q.to || ui.chat.msgs[conv]?.filter(m => m.from === conv && m.pay?.real && m.pay.to).some(m => m.pay.to !== q.to));
    confirmPay(q, { who: personName(conv), pic: ui.avatar(conv), conv, what, back, warn: before && `${personName(conv)} has used a different payment address before. If that surprises you, call them and ask.`,
      note: 'Payments are public and final.' + (what.debt ? ' This also marks the expense as paid.' : '') });
  }
  // Paying an address, typed or scanned. If it belongs to someone we know, they're told in their chat as usual.
  // Anyone can say that an address is theirs, so when two people do, neither is believed.
  const ownersOf = to => Object.keys(ui.chat.convs).filter(c => can(c) && pay().addressOf(c) === to), ownerOf = to => { const l = ownersOf(to); return l.length === 1 ? l[0] : null; };
  const sendTo = (to = '', a = 0, back) => { const known = to && ownerOf(to);
    return entry({ title: known ? `Send to ${personName(known)}` : 'Send to an address', conv: known, a, back, address: !known && 'Their address', to: to && C.spelled(to.slice(2)), wrong: 'That address isn’t right. Copy it again.', note: 'It must accept USDC on the Arc network. Money sent to the wrong place can’t be brought back.', next: async x => {
      const at = known ? to : x.to, who = ownerOf(at); if (who) return review(who, { to: at, a: x.a }, x.back);
      const own = pay(), q = await own.quote(at, x.a); if (pay() !== own) return; const many = ownersOf(at).length;
      confirmPay(q, { who: short(C.spelled(at.slice(2))), to: many ? 'Unknown' : 'Nobody in your chats', warn: many > 0 && 'More than one of your contacts gave this address, so SendBloc can’t tell whose it is.', back: x.back, note: 'Check the whole address. Payments are public and final.' });
    } })();
  };
  const contacts = () => Object.keys(ui.chat.convs).filter(can).sort((x, y) => (ui.chat.msgs[y]?.at(-1)?.ts || 0) - (ui.chat.msgs[x]?.at(-1)?.ts || 0));
  const people = (title, note, pick, more) => () => { const l = contacts();
    return { title, look: 'pay', body: [more, l.length ? h('div', { class: 'who-list' }, l.map(c => h('button', { type: 'button', class: 'conv who-row', onclick: () => pick(c) }, ui.avatar(c), h('span', { class: 'conv-main' }, h('b', {}, personName(c)))))) : h('p', { class: 'muted' }, 'You don’t have any contacts yet. Add someone in Chats first.'), note && h('p', { class: 'muted' }, note)] }; };
  const day = t => { const d = new Date(t), n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1); return d.toDateString() === n.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(d.getFullYear() !== n.getFullYear() && { year: 'numeric' }) }); };
  const sendSheet = () => {
    const all = contacts(), again = () => openSheet(sendSheet), to = a => openSheet(() => sendTo(a, 0, again)), list = h('div', { class: 'found-list' }), box = h('input', { type: 'search', placeholder: 'Name or address', 'aria-label': 'Name or address', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, maxlength: 60 });
    const line = (pic, name, sub, when, f) => h('button', { type: 'button', class: 'pay-row', onclick: f }, pic, h('span', { class: 'grow' }, h('b', {}, name), sub && h('small', {}, sub)), when && h('small', {}, when)), blank = () => h('span', { class: 'avatar plainpic' }, drawn(ui.ICONS.money, 20)), group = (name, l) => l.length > 0 && h('section', {}, h('h3', {}, name), h('div', { class: 'facts-card' }, l));
    const person = (c, when) => { const a = pay().addressOf(c); return line(ui.avatar(c), personName(c), a ? short(C.spelled(a.slice(2))) : 'No payment address yet', when, () => send(c)); };
    const draw = () => { const t = box.value.trim(), at = readAddress(t);
      if (at) return list.replaceChildren(group('Address', [line(blank(), short(C.spelled(at.slice(2))), ownerOf(at) ? personName(ownerOf(at)) : 'Send to this address', '', () => to(at))]));
      if (t) { const l = all.filter(c => personName(c).toLowerCase().includes(t.toLowerCase())); return list.replaceChildren(group('People', l.map(c => person(c))) || h('p', { class: 'muted middle' }, /^0x/i.test(t) ? 'That address isn’t complete, or has a mistake in it.' : 'Nobody by that name.')); }
      const seen = new Set(), past = pay().history().filter(x => !x.in && !x.out && (x.who ? can(x.who) : x.to) && !seen.has(x.who || x.to) && seen.add(x.who || x.to)).slice(0, 6);
      list.replaceChildren(...[all.length ? h('div', { class: 'bubbles' }, all.map(c => h('button', { type: 'button', class: 'bubble', onclick: () => send(c) }, ui.avatar(c), h('span', {}, personName(c))))) : h('p', { class: 'muted middle' }, 'You don’t have any contacts yet. Add someone in Chats, or enter an address.'),
        group('Recent', past.map(x => x.who ? person(x.who, day(x.at)) : line(blank(), short(C.spelled(x.to.slice(2))), x.own ? 'Your other wallet' : 'Address', day(x.at), () => to(x.to))))].filter(Boolean)); };
    box.addEventListener('input', draw); draw();
    const paste = h('button', { type: 'button', class: 'paste', onclick: async () => { try { box.value = (await navigator.clipboard.readText()).trim().slice(0, 60); draw(); } catch { box.focus(); toast('Press and hold in the box to paste.'); } } }, 'Paste');
    return { title: 'Send', look: 'pay', extra: h('button', { type: 'button', class: 'icon', 'aria-label': 'Scan a QR code', onclick: ui.scan }, drawn(ui.ICONS.scan)), body: [h('div', { class: 'find' }, drawn(ui.ICONS.search, 18), box, paste), list] };
  };
  const receive = () => {
    const own = pay(), cv = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR code with your payment address' }), box = h('input', { inputmode: 'decimal', autocomplete: 'off', maxlength: 16, 'aria-label': 'Amount in dollars (optional)' }), state = h('p', { class: 'muted middle', role: 'status' }, 'Waiting for a payment…'); amountBox(box, () => 'USD');
    const draw = () => ui.qr(cv, payCode(net, own.me.shown, (readMoney(box.value, 'USD') || 0) * UNIT)); box.addEventListener('input', draw); draw();
    let last = null; const watch = async () => { const a = await own.balance().catch(() => null); if (!cv.isConnected || pay() !== own) return; if (a !== null) { if (last !== null && a > last) { state.textContent = `${usd(a - last)} arrived`; state.className = 'standing middle'; ui.render(); } last = a; } setTimeout(() => cv.isConnected && watch(), 4000); }; setTimeout(watch, 0);
    return { title: 'Receive', look: 'pay', body: [cv, state, h('p', { class: 'addr middle' }, own.me.shown), btn('Copy address', () => copy(own.me.shown, 'Address'), 'primary'), btn('Ask someone in a chat', () => openSheet(people('Ask for money', 'They get your payment address with it.', c => request(c)))),
      h('label', { class: 'field' }, h('span', {}, 'Amount in dollars (optional)'), box), h('p', { class: 'muted' }, 'Only send USDC on the Arc network to this address. Money sent on another network may be lost.')] };
  };
  // What the camera saw. Returns whether it was about a payment.
  const scanned = text => { const c = readCode(net, text); if (!c) return false; if (c.to === pay().me.address) throw new Error('That’s your own payment code.'); openSheet(() => sendTo(c.to, c.a)); toast('Code scanned'); return true; };
  let shown = { a: undefined, was: '', at: 0 };
  // The balance, whose digits roll when they change
  const balance = own => {
    if (localStorage.hideSum) return '••••••'; if (own.have === undefined) return own.trouble ? '—' : '…'; if (shown.own !== own) shown = { own, a: own.have, was: '', at: 0 }; else if (shown.a !== own.have) shown = { own, a: own.have, was: usd(shown.a), at: Date.now() };
    const t = usd(own.have), rolling = shown.was && Date.now() - shown.at < 700, cents = t.search(/[.,]\d\d$/), old = shown.was.padStart(t.length).slice(-t.length); return [...t].map((c, i) => h('span', { class: (cents >= 0 && i >= cents ? 'cents' : '') + (rolling && old[i] !== c ? ' roll' : '') }, c));
  };
  const tab = () => {
    const own = pay(), all = own.history(), hide = !!localStorage.hideSum; own.refresh();
    const line = x => h('a', { class: 'pay-row', 'data-key': x.tx, href: net.site + x.tx, target: '_blank', rel: 'noopener noreferrer' }, x.who ? ui.avatar(x.who) : h('span', { class: 'avatar plainpic' }, drawn(ui.ICONS.money, 20)), h('span', { class: 'grow' }, h('b', {}, x.who ? personName(x.who) : x.own ? 'Your other wallet' : short(C.spelled(x.to.slice(2)))), h('small', {}, `${x.in ? 'Received' : 'Sent'} · ${day(x.at)}`)), h('b', { class: 'sum' + (x.in ? ' in' : '') }, hide ? '••••' : (x.in ? '+' : '−') + usd(x.a)));
    return h('div', { class: 'tab-page pay-page' },
      h('section', { class: 'purse' }, h('div', { class: 'purse-top' }, h('span', {}, 'Total balance'), h('button', { type: 'button', class: 'mini', 'aria-label': 'Hide amounts', 'aria-pressed': String(hide), onclick: () => { if (hide) localStorage.removeItem('hideSum'); else localStorage.hideSum = '1'; ui.render(); } }, drawn(ART.eye, 18)), h('button', { type: 'button', class: 'mini', 'aria-label': 'Refresh', onclick: () => { own.refresh(0); toast('Checking…'); } }, drawn(ART.again, 18))),
        h('p', { class: 'big-sum', role: 'status' }, balance(own)), h('small', {}, own.trouble || 'USDC on Arc · real money')),
      h('div', { class: 'rounds' }, [['Send', ART.up, () => openSheet(sendSheet)], ['Receive', ART.down, () => openSheet(receive)], ['Add', ui.ICONS.plus, () => openSheet(addMoney), 'Add money'], ['Take out', ART.out, () => openSheet(takeOut), 'Take money out']].map(([n, path, f, label]) => h('button', { type: 'button', 'aria-label': label || n, onclick: f }, h('i', {}, drawn(path, 24)), n))),
      own.busy && h('p', { class: 'offline', role: 'status' }, 'A payment is on its way…'),
      h('section', {}, h('h3', {}, 'Recent'), all.length ? h('div', { class: 'facts-card' }, all.slice(0, 30).map(line)) : h('p', { class: 'muted none' }, 'Payments you send and receive in chats appear here.')),
      h('div', { class: 'cells' }, ui.cell(ui.ICONS.globe, 'gray', 'See everything on the network', () => window.open(net.site.replace('/tx/', '/address/') + own.me.shown, '_blank', 'noopener')), ui.cell(ui.ICONS.lock, 'blue', 'About SendBloc Pay', () => openSheet(wallet))));
  };
  const addMoney = () => ({ title: 'Add money', look: 'pay', body: [h('ol', { class: 'steps' }, ['Open an exchange or wallet that has USDC and supports Arc.', 'Choose to send or withdraw USDC, and pick the Arc network. Money sent on any other network may be lost.', 'Paste your payment address, or scan its code. Try a small amount first.'].map(t => h('li', {}, t))), h('p', { class: 'addr' }, pay().me.shown), btn('Copy address', () => copy(pay().me.shown, 'Address'), 'primary'), btn('Show my QR code', () => openSheet(receive))] });
  const takeOut = () => entry({ title: 'Take money out', address: 'Address of your wallet', all: true, note: 'It must accept USDC on the Arc network. If you’re not sure, send a small amount first: money sent to the wrong place can’t be brought back.', next: async ({ to, a, back }) => {
    const own = pay(), q = await own.quote(to, a, true); if (pay() !== own) return; confirmPay(q, { who: 'your wallet', to: 'Your other wallet', back, note: 'Check the whole address. Payments can’t be undone.' });
  } })();
  // To a wallet on another network, delivered by Circle
  const cashOut = () => { const { places } = pay().cash;
    return entry({ title: 'Cash out', address: 'Address of your wallet', before: was => h('label', { class: 'field' }, h('span', {}, 'Network'), h('select', { name: 'net' }, Object.entries(places).map(([k, p]) => h('option', { value: k, selected: k === was.net }, p.name + (net.real ? '' : ' (test network)'))))),
      note: 'Use a wallet of your own, not an exchange: some exchanges don’t credit money that arrives this way. The delivery fee is taken from the amount.', next: async ({ to, a, f, back }) => {
      const own = pay(), key = f.get('net'), name = places[key]?.name, q = await own.quoteOut(to, a, key); if (pay() !== own) return;
      confirmPay(q, { title: `Cash out ${usd(a)}?`, who: 'your wallet', to: `Your wallet on ${name}`, away: name, back, facts: [fact('Delivery fee', usd(q.out.cost)), fact('You’ll get', 'about ' + usd(q.out.gets))], note: `Check the whole address, and that the wallet works on ${name}. Circle makes the delivery. This can’t be undone.` });
    } })(); };
  // Where each one is. Asks again every few seconds while it's on the screen.
  const cashed = () => {
    const own = pay(), list = h('div', { class: 'plan-rows', role: 'status' });
    const line = x => { const p = own.cash.places[x.out.place] || {}, late = Date.now() - x.at > 1800000; return h('a', { class: 'plan-row', href: x.out.tx ? p.site + x.out.tx : net.site + x.tx, target: '_blank', rel: 'noopener noreferrer' }, h('i', {}, drawn(ui.ICONS.next, 20)), h('span', { class: 'grow' }, h('b', {}, `${p.name} · ${x.to.slice(0, 6)}…${x.to.slice(-4)}`), h('small', {}, x.out.tx ? `Arrived: ${usd(x.out.gets)}` : late ? 'Taking longer than usual. It left Arc, and Circle still has to deliver it.' : 'On its way…')), h('b', { class: 'sum' }, '−' + usd(x.a))); };
    const look = async () => { const l = await own.outs().catch(() => null); if (!list.isConnected || pay() !== own) return; if (l) list.replaceChildren(...[own.busy && h('p', { class: 'muted' }, 'A payment is on its way…'), ...l.slice(0, 10).map(line)].filter(Boolean)); setTimeout(() => list.isConnected && look(), 4000); };
    setTimeout(look, 0); return list;
  };
  const request = conv => openSheet(entry({ title: T.ask, conv, ask: true, most: net.most, label: 'Ask', note: `${personName(conv)} gets your payment address with it. ${NOTE}`, next: ({ a }) => { closeSheet(); say(conv, T.please(usd(a), link()), { k: 'ask', to: pay().me.address, a, id: C.newId() }); } }));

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
