// The screens for shared plans: cards in the chat, the pinned strip above it, their sheets, and the Calendar and Plans tabs.
// Names people gave their contacts are private, so the text that goes out with a card never contains any.
import { amountBox, example } from './amount.js';
import { UNIT } from './pay.js';
import { balances, byDay, debts, decimals, money, newKey, newOption, readKey, readMoney, REMIND, shares, startOf, googleUrl, toIcs } from './boards.js';

const KINDS = { l: 'Checklist', p: 'Poll', e: 'Event', b: 'Expense', s: 'Payment' };
const REGION = { GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', IN: 'INR', CH: 'CHF', BR: 'BRL', MX: 'MXN', NG: 'NGN', ZA: 'ZAR', KE: 'KES', GH: 'GHS', CN: 'CNY', KR: 'KRW', SG: 'SGD', HK: 'HKD', IL: 'ILS', PL: 'PLN', SE: 'SEK', NO: 'NOK', DK: 'DKK', TR: 'TRY', AE: 'AED', PH: 'PHP', ID: 'IDR', TH: 'THB', VN: 'VND', ...Object.fromEntries('DE FR ES IT NL BE AT IE PT FI GR'.split(' ').map(c => [c, 'EUR'])) };
const alike = (x, y) => ['f', 'o', 'a', 'c'].every(k => x[k] === y[k]); // two debts, or a debt and a payment
const pad = n => String(n).padStart(2, '0'), dayOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, dateOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const EARLY = ['When it starts', '10 minutes before', '1 hour before', '1 day before', '1 week before'];
const longDay = s => dateOf(s).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', ...(s.slice(0, 4) !== String(new Date().getFullYear()) && { year: 'numeric' }) });
const clockOf = t => { const [h, m] = t.split(':'); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
const when = x => longDay(x.d) + (x.h ? ', ' + clockOf(x.h) : ''), plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function makePlans(ui) {
  const { h, btn, icon, drawn, openSheet, closeSheet, ask, toast, personName, convName, form, field, saveAs, go, render, avatar } = ui;
  const ICONS = new Proxy({}, { get: (_, k) => ui.ICONS[k] }); // drawn later than this is set up
  const me = () => ui.chat.me.pub, board = conv => ui.chat.boards.view(conv), set = (conv, changes) => ui.chat.boards.set(conv, changes).catch(e => toast(e.message)), members = conv => [me(), ...ui.chat.audience(conv)];
  const alone = conv => conv === me(), nameOf = conv => alone(conv) ? 'Just me' : convName(conv);
  // A sheet that follows changes others make while it's open
  const live = build => { build.live = true; openSheet(build); };
  const gone = { title: 'Removed', body: [h('p', {}, 'This isn’t here any more.')] };
  const find = (conv, key) => { const b = board(conv), k = readKey(key)?.kind; return { l: b.lists, p: b.polls, e: b.events, b: b.bills, s: b.pays }[k]?.find(x => x.key === key); };
  async function create(conv, kind, changes, text) {
    const key = newKey(me(), kind); await ui.chat.boards.set(conv, changes(key));
    closeSheet(); if (alone(conv)) return toast('Saved. Only you can see it.');
    ui.chat.send(conv, text, { card: key }).catch(e => toast(e.message));
  }
  const remove = (conv, key, what) => btn(`Delete ${what}`, async () => { if (await ask(`Delete this ${what}?`, alone(conv) ? 'This can’t be undone.' : 'It will be deleted for everyone in this chat. This can’t be undone.', 'Delete', 'danger')) { closeSheet(); await set(conv, [[key, 'x', 1]]); } }, 'danger');
  const line = (path, title, sub, onclick, more) => h('button', { type: 'button', class: 'plan-row', onclick }, h('i', {}, typeof path === 'string' ? drawn(path, 20) : path), h('span', { class: 'grow' }, h('b', {}, title), h('small', {}, sub)), more);
  const leaf = d => h('span', { class: 'leaf', 'aria-hidden': 'true' }, h('small', {}, dateOf(d).toLocaleDateString([], { month: 'short' })), String(+d.slice(8)));

  const reminder = (r, own) => h('label', { class: 'field' }, h('span', {}, own ? 'Reminder' : 'Remind everyone'), h('select', { name: 'r' }, h('option', { value: '' }, 'No reminder'), REMIND.map((n, i) => h('option', { value: n, selected: n === r }, EARLY[i]))), h('small', {}, own ? 'Without a time, it counts from 9 AM. SendBloc can miss a reminder while it’s closed. For one you can count on, also add the event to your calendar app.' : 'Without a time, it counts from 9 AM. If SendBloc is closed, a reminder arrives only if alerts are on and someone in the chat has SendBloc open.'));
  const remindText = r => r === undefined ? 'No reminder' : 'Reminder ' + EARLY[REMIND.indexOf(r)].replace('When', 'when');

  // Checklists
  const tick = (conv, i) => h('label', { class: 'todo' + (i.done ? ' done' : '') }, h('input', { type: 'checkbox', checked: i.done, 'data-focus': i.key, onchange: e => set(conv, [[i.key, 'd', e.target.checked ? 1 : 0]]) }), h('span', {}, i.text));
  const addItem = (conv, list, text) => { const k = newKey(me(), 't'); return set(conv, [[k, 't', text], [k, 'l', list]]); };
  const showList = (conv, key) => live(() => {
    const l = find(conv, key); if (!l) return gone;
    return { title: l.title, cards: 1, body: [
      l.items.length ? h('div', { class: 'todos' }, l.items.map(i => h('div', { class: 'line' }, tick(conv, i), i.done && h('small', { class: 'muted by' }, personName(i.who)), icon(`Remove ${i.text}`, drawn(ICONS.close, 16), () => set(conv, [[i.key, 'x', 1]]))))) : h('p', { class: 'muted' }, 'Nothing on this list yet.'),
      h('form', { class: 'add', onsubmit: e => { e.preventDefault(); const box = e.target.elements.entry, t = box.value.trim(); if (t) { box.value = ''; addItem(conv, key, t); } } }, h('input', { name: 'entry', id: 'entry', 'data-focus': 'item', maxlength: 200, placeholder: 'Add an item', 'aria-label': 'Add an item', autocomplete: 'off', enterkeyhint: 'done' }), h('button', { class: 'btn primary', type: 'submit' }, 'Add')),
      h('p', { class: 'muted' }, alone(conv) ? 'Only you can see this list.' : 'Everyone here can add, tick off and remove items.'),
      h('hr'), btn('Rename', async () => { const t = await ask('Rename checklist', '', 'Save', 'primary', { value: l.title, maxlength: 80 }); if (t) await set(conv, [[key, 't', t.slice(0, 80)]]); }), remove(conv, key, 'checklist')] };
  });
  const newList = conv => openSheet(() => ({ title: 'New checklist', body: [form([field('Name', { name: 't', maxlength: 80, required: true, autocomplete: 'off', placeholder: 'Packing' }), field('Items', { name: 'items', rows: 5, placeholder: 'Tent\nSleeping bags' }, 'One on each line. You can add more later.')], 'Create checklist', async f => {
    const t = f.get('t').trim(), items = f.get('items').split('\n').map(x => x.trim().slice(0, 200)).filter(Boolean).slice(0, 50); if (!t) throw new Error('Give the checklist a name.');
    await create(conv, 'l', key => [[key, 't', t], ...items.flatMap(x => { const k = newKey(me(), 't'); return [[k, 't', x], [k, 'l', key]]; })], 'Checklist: ' + t);
  })] }));

  // Polls
  const optionName = (p, o) => p.w === 'date' ? when(o) : o.t;
  function vote(conv, p, o) { const mine = p.votes[me()] || [], had = mine.includes(o.i); set(conv, [[p.key, 'v.' + me(), had ? mine.filter(x => x !== o.i) : p.m ? [...mine, o.i] : [o.i]]]); }
  const options = (conv, p, names) => h('div', { class: 'options' }, p.o.map(o => { const mine = o.who.includes(me()), share = p.voters ? o.who.length / p.voters * 100 : 0, bar = h('i', {}); bar.style.width = share + '%';
    return [h('button', { type: 'button', class: 'option' + (mine ? ' mine-too' : '') + (p.closed && p.best.i === o.i ? ' won' : ''), 'aria-pressed': String(mine), disabled: p.closed, 'data-focus': p.key + o.i, onclick: () => vote(conv, p, o) }, bar, h('span', { class: 'grow' }, optionName(p, o)), mine && drawn(ICONS.tick, 16), h('b', {}, String(o.who.length))), names && o.who.length > 0 && h('small', { class: 'muted' }, o.who.map(personName).join(', '))]; }));
  const pollState = p => p.closed ? `Closed · ${optionName(p, p.best)}` : `${plural(p.voters, 'vote')}${p.m ? ' · pick any' : ''}`;
  const showPoll = (conv, key) => live(() => {
    const p = find(conv, key); if (!p) return gone; const own = p.by === me();
    return { title: p.t, cards: 1, body: [options(conv, p, true), h('p', { class: 'muted' }, pollState(p) + '. Everyone here can see who voted for what.' + (p.w === 'date' && !p.closed ? ' The leading date shows on the calendar.' : '') + (p.r !== undefined ? ` ${remindText(p.r)}.` : '')),
      own && h('hr'), own && !p.closed && p.best && btn(`Close with “${optionName(p, p.best)}”`, () => set(conv, [[key, 'c', p.best.i]]), 'primary'), own && p.closed && btn('Open again', () => set(conv, [[key, 'c', '']])), own && remove(conv, key, 'poll')] };
  });
  function newPoll(conv, kind = 'text') {
    const box = h('div', { class: 'choices' }), many = h('input', { type: 'checkbox', name: 'm' }), early = reminder(1440);
    const add = () => { const n = box.children.length + 1; if (n > 10) return toast('A poll can have up to 10 options.'); box.append(kind === 'date' ? h('div', { class: 'when' }, h('input', { type: 'date', 'aria-label': `Date ${n}`, class: 'd' }), h('input', { type: 'time', 'aria-label': `Time ${n}, optional`, class: 'h' })) : h('input', { class: 't', maxlength: 100, 'aria-label': `Option ${n}`, placeholder: `Option ${n}`, autocomplete: 'off' })); };
    const more = btn('', add), note = h('p', { class: 'muted' }), choose = k => { kind = k; box.replaceChildren(); add(); add(); if (k === 'text') add(); many.checked = k === 'date'; early.hidden = k !== 'date'; more.textContent = k === 'date' ? 'Add another date' : 'Add another option'; note.textContent = k === 'date' ? 'The leading date goes on this chat’s calendar while people vote. When you close the poll, the chosen date stays there.' : 'Everyone here can see who voted for what.'; };
    const type = (k, label) => h('label', {}, h('input', { type: 'radio', name: 'kind', value: k, checked: k === kind, onchange: () => choose(k) }), h('span', {}, label));
    choose(kind);
    openSheet(() => ({ title: 'New poll', body: [form([h('div', { class: 'pair chips', role: 'radiogroup', 'aria-label': 'Kind of poll' }, type('text', 'Options'), type('date', 'Find a date')), field('Question', { name: 't', maxlength: 200, required: true, autocomplete: 'off', placeholder: 'Where should we eat?' }), box, more, h('label', { class: 'opt' }, many, h('span', {}, 'People can pick more than one')), early, note], 'Create poll', async f => {
      const t = f.get('t').trim(), o = [...box.children].map(x => kind === 'date' ? { d: x.querySelector('.d').value, h: x.querySelector('.h').value } : { t: x.value.trim() }).filter(x => x.d || x.t).filter((x, i, l) => l.findIndex(y => y.t === x.t && y.d === x.d && y.h === x.h) === i);
      if (!t) throw new Error('Write a question.'); if (o.length < 2) throw new Error(kind === 'date' ? 'Add at least two different dates.' : 'Add at least two different options.');
      const remind = kind === 'date' && f.get('r') !== '' ? +f.get('r') : undefined, ids = new Set(); while (ids.size < o.length) ids.add(newOption());
      await create(conv, 'p', key => [[key, 'i', { t, w: kind, m: many.checked ? 1 : 0, ...(remind !== undefined && { r: remind }), o: [...ids].map((i, n) => ({ i, ...o[n], ...(remind !== undefined && { u: startOf(o[n].d, o[n].h) }) })) }]], 'Poll: ' + t);
    })] }));
  }

  // Events and the calendar
  const showEvent = (conv, key) => live(() => {
    const e = find(conv, key); if (!e) return gone;
    return { title: e.t, cards: 1, body: [h('div', { class: 'line' }, leaf(e.d), h('span', { class: 'grow' }, h('b', {}, when(e)), e.w && h('p', { class: 'muted' }, e.w))), h('p', { class: 'muted' }, alone(conv) ? 'Only you can see this event.' : `Last changed by ${e.last === me() ? 'you' : personName(e.last)}. Times are local to the event.`), h('p', { class: 'muted' }, remindText(e.r) + (e.r === undefined ? '.' : `, at ${new Date(e.u - e.r * 60000).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} on your clock. For one you can count on, add it to your calendar app.`)),
      toCalendar(e), h('hr'), btn('Change event', () => editEvent(conv, e)), remove(conv, key, 'event')] };
  });
  const toCalendar = e => [btn('Add to Google Calendar', () => window.open(googleUrl(e), '_blank', 'noopener,noreferrer')), btn('Add to another calendar app', () => saveAs(new TextEncoder().encode(toIcs(e)), 'event.ics', 'text/calendar')), h('p', { class: 'muted' }, 'Both put a copy outside SendBloc, where it isn’t encrypted by us. The second one makes a file: open it to add the event to Apple Calendar, Outlook or another app.')];
  // Chats that plans can be added to, most recent first
  const places = () => Object.keys(ui.chat.convs).filter(can).sort((a, b) => (ui.chat.msgs[b]?.at(-1)?.ts || 0) - (ui.chat.msgs[a]?.at(-1)?.ts || 0));
  const whose = (value, onchange) => h('label', { class: 'field' }, h('span', {}, 'Who’s it for?'), h('select', { name: 'conv', onchange }, [me(), ...places()].map(c => h('option', { value: c, selected: c === value }, alone(c) ? 'Just me' : 'Everyone in ' + (c.startsWith('g:') ? '' : 'my chat with ') + convName(c)))));
  // Without a conversation, the form asks who it's for
  const editEvent = (conv, e, day = '') => openSheet(() => ({ title: e ? 'Change event' : 'New event', body: [form([!conv && whose(me()), field('Name', { name: 't', maxlength: 100, required: true, autocomplete: 'off', placeholder: 'Camping trip', value: e?.t }), h('div', { class: 'when' }, field('Date', { name: 'd', type: 'date', required: true, value: e?.d || day }), field('Time (optional)', { name: 'h', type: 'time', value: e?.h })), field('Place (optional)', { name: 'w', maxlength: 200, autocomplete: 'off', value: e?.w }), reminder(e ? e.r : 60, !conv || alone(conv))], e ? 'Save' : 'Create event', async f => {
    const i = { t: f.get('t').trim(), d: f.get('d'), h: f.get('h'), w: f.get('w').trim() }; if (f.get('r') !== '') Object.assign(i, { r: +f.get('r'), u: startOf(i.d, i.h) }); if (!i.t) throw new Error('Give the event a name.');
    const to = conv || f.get('conv'); if (!conv) months.tab = i.d.slice(0, 7); // so that it's on screen afterwards
    if (e) { await ui.chat.boards.set(conv, [[e.key, 'i', i]]); closeSheet(); showEvent(conv, e.key); } else await create(to, 'e', key => [[key, 'i', i]], `Event: ${i.t}, ${i.d}${i.h ? ' ' + i.h : ''}`);
    if (!conv) { if (!alone(to)) toast(`Shared with ${convName(to)}`); render(); }
  })] }));
  const months = {}; // the Calendar tab and a chat's calendar each remember their own
  const dayLine = (x, named) => line(leaf(x.d), x.t, [when(x), x.w, x.kind === 'leading' && 'leading in the poll', named && nameOf(x.conv)].filter(Boolean).join(' · '), async () => { if (named && !alone(x.conv)) await go(x.conv); show(x.conv, x.key); });
  const showDay = (d, list, named, conv) => openSheet(() => ({ title: longDay(d), body: [h('div', { class: 'plan-rows' }, list.map(x => dayLine(x, named))), btn('New event', () => editEvent(conv, null, d), 'primary')] }));
  function calendar(list, again, named, conv) { // list: days with the conversation they're from
    const at = named ? 'tab' : 'chat', month = months[at] ||= dayOf(new Date()).slice(0, 7), first = dateOf(month + '-01'), move = n => () => { months[at] = dayOf(new Date(first.getFullYear(), first.getMonth() + n, 1)).slice(0, 7); again(); };
    let start = 7; try { const l = new Intl.Locale(navigator.language); start = (l.getWeekInfo?.() || l.weekInfo).firstDay; } catch {}
    const lead = (first.getDay() - start % 7 + 7) % 7, days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), today = dayOf(new Date()), here = list.filter(x => x.d.startsWith(month)).sort(byDay), busy = new Set(here.map(x => +x.d.slice(8)));
    return [h('div', { class: 'month-top' }, icon('Previous month', drawn(ICONS.back, 20), move(-1)), h('strong', { role: 'status' }, first.toLocaleDateString([], { month: 'long', year: 'numeric' })), icon('Next month', drawn(ICONS.back, 20), move(1), 'flip')),
      h('div', { class: 'month' }, Array.from({ length: 7 }, (_, i) => h('small', { 'aria-hidden': 'true' }, new Date(2023, 0, 1 + (start + i) % 7).toLocaleDateString([], { weekday: 'narrow' }))), Array.from({ length: lead }, () => h('span')), Array.from({ length: days }, (_, i) => { const d = `${month}-${pad(i + 1)}`, on = here.filter(x => x.d === d); return h('button', { type: 'button', class: (on.length ? 'busy' : '') + (d === today ? ' today' : ''), 'aria-label': longDay(d) + (on.length ? `, ${plural(on.length, 'event')}` : ''), onclick: () => on.length ? showDay(d, on, named, conv) : editEvent(conv, null, d) }, String(i + 1)); })),
      h('div', { class: 'plan-rows' }, here.length ? here.map(x => dayLine(x, named)) : h('p', { class: 'muted none' }, 'Nothing planned this month.'))];
  }
  const daysOf = conv => board(conv).days.map(d => ({ ...d, conv }));
  const showCalendar = conv => { const next = daysOf(conv).find(x => x.d >= dayOf(new Date())); months.chat = next?.d.slice(0, 7) || null; const build = () => ({ title: 'Calendar', cards: 1, body: [calendar(daysOf(conv), () => openSheet(build), false, conv), btn('New event', () => editEvent(conv), 'primary'), btn('Find a date with a poll', () => newPoll(conv, 'date'))] }); live(build); };

  // Expenses
  const debtText = d => d.f === me() ? `You owe ${personName(d.o)}` : d.o === me() ? `${personName(d.f)} owes you` : `${personName(d.f)} owes ${personName(d.o)}`;
  const standing = b => { const mine = debts(b).filter(d => d.f === me() || d.o === me()); if (!mine.length) return b.bills.length || b.pays.length ? (debts(b).length ? 'You’re settled up' : 'All settled up') : ''; const sum = {}; for (const d of mine) sum[d.c] = (sum[d.c] || 0) + (d.o === me() ? d.a : -d.a); return Object.entries(sum).filter(x => x[1]).map(([c, a]) => (a > 0 ? 'You’re owed ' : 'You owe ') + money(Math.abs(a), c)).join(' · ') || 'You’re even overall'; };
  async function settle(conv, d) {
    const mine = d.f === me();
    if (!await ask(mine ? `Did you pay ${money(d.a, d.c)}?` : `Did you get ${money(d.a, d.c)}?`, mine ? `This records that you paid ${personName(d.o)}. SendBloc doesn’t move any money.` : `This records that ${personName(d.f)} paid you.`, mine ? 'Yes, I paid' : 'Yes, I got it')) return;
    if (!debts(board(conv)).some(x => alike(x, d))) { showMoney(conv); return toast('The amounts have just changed. Check them again.'); }
    await create(conv, 's', key => [[key, 'i', { f: d.f, o: d.o, a: d.a, c: d.c }]], `Payment recorded: ${money(d.a, d.c)}`).catch(e => toast(e.message)); showMoney(conv);
  }
  const showMoney = conv => live(() => {
    const b = board(conv), owed = debts(b).sort((x, y) => [y.f, y.o].includes(me()) - [x.f, x.o].includes(me())), all = [...b.bills, ...b.pays].sort((x, y) => y.at - x.at);
    return { title: 'Expenses', cards: 1, body: [h('p', { class: 'standing' }, standing(b) || 'No expenses yet.'),
      owed.map(d => h('div', { class: 'line' }, h('span', { class: 'grow' }, debtText(d) + ' ', h('b', {}, money(d.a, d.c))), d.f === me() && d.c === 'USD' && ui.pays.payers(d.o).map(([name, send]) => btn(name, () => send(d.o, { a: d.a * UNIT, debt: { conv, d } }), 'small')), [d.f, d.o].includes(me()) && btn(d.f === me() ? 'I paid' : 'I got it', () => settle(conv, d), 'small'))),
      btn('Add an expense', () => newBill(conv), 'primary'), h('p', { class: 'muted' }, (ui.pays.real() ? 'SendBloc keeps count. Money moves only when you press Pay and confirm it.' : 'SendBloc keeps count. It doesn’t move any money.') + (ui.pays.test() ? ' Test payments use play money, but they do mark expenses as paid.' : '')),
      all.length > 0 && [h('h3', {}, 'History'), h('div', { class: 'plan-rows' }, all.map(x => line(ICONS.money, x.t || `${personName(x.f)} paid ${x.o === me() ? 'you' : personName(x.o)}`, x.t ? `${x.p === me() ? 'You' : personName(x.p)} paid · ${!Array.isArray(x.s) ? 'custom split' : x.s.length === 1 ? 'for 1 person' : `split ${x.s.length} ways`}` : 'Payment', () => show(conv, x.key), h('b', {}, money(x.a, x.c)))))]] };
  });
  const showBill = (conv, key) => live(() => {
    const x = find(conv, key); if (!x) return gone; const pay = readKey(key).kind === 's';
    return { title: pay ? 'Payment' : x.t, cards: 1, body: [h('p', { class: 'standing' }, money(x.a, x.c)), h('p', {}, pay ? `${personName(x.f)} paid ${x.o === me() ? 'you' : personName(x.o)}` : `Paid by ${x.p === me() ? 'you' : personName(x.p)}`),
      !pay && [h('h3', {}, 'Split between'), Object.entries(shares(x)).map(([p, n]) => h('div', { class: 'line' }, avatar(p), h('span', { class: 'grow' }, personName(p)), h('b', {}, money(n, x.c))))],
      h('hr'), btn('All expenses', () => showMoney(conv)), x.by === me() ? remove(conv, key, pay ? 'payment' : 'expense') : h('p', { class: 'muted' }, `Added by ${personName(x.by)}, who can delete it.`)] };
  });
  function newBill(conv) {
    const b = board(conv), list = members(conv), last = b.bills.at(-1)?.c || localStorage.money || REGION[(navigator.language.split('-')[1] || '').toUpperCase()] || 'USD';
    let codes = ['USD', 'EUR', 'GBP']; try { codes = Intl.supportedValuesOf('currency').filter(c => !/^X/.test(c)); } catch {} if (!codes.includes(last)) codes.unshift(last);
    let exact = false; const left = h('p', { class: 'muted', role: 'status' }), equal = list.map(p => h('label', { class: 'opt' }, h('input', { type: 'checkbox', name: 's', value: p, checked: true }), h('span', {}, personName(p))));
    const own = list.map(p => h('label', { class: 'line part' }, avatar(p), h('span', { class: 'grow' }, personName(p)), h('input', { inputmode: 'decimal', autocomplete: 'off', maxlength: 16, 'data-p': p, 'aria-label': `Amount for ${personName(p)}` })));
    const full = h('input', { name: 'a', required: true, inputmode: 'decimal', autocomplete: 'off', maxlength: 16 }), tip = h('p', { class: 'muted' });
    const pick = h('select', { name: 'c', onchange: () => { for (const f of again) f(); explain(); } }, codes.map(c => h('option', { value: c, selected: c === last }, c))), cur = () => pick.value || last;
    const again = [full, ...own.map(l => l.lastChild)].map(box => amountBox(box, cur)), explain = () => { const d = decimals(cur()); tip.hidden = !d; tip.textContent = `Just type the digits: 50${'0'.repeat(d)} is 50${example(cur()).slice(1)}`; }; explain();
    const sum = e => { e.currentTarget.querySelector('.error').textContent = ''; const f = e.currentTarget, c = f.elements.c.value, a = readMoney(f.elements.a.value, c), n = own.reduce((t, l) => t + (readMoney(l.lastChild.value, c) || 0), 0); left.textContent = !a ? 'Enter the full amount above.' : a === n ? 'That adds up.' : a > n ? `${money(a - n, c)} left to split.` : `${money(n - a, c)} too much.`; };
    const parts = h('div', { class: 'choices' }, equal), way = (k, label) => h('label', {}, h('input', { type: 'radio', name: 'way', checked: !k, onchange: () => { exact = k; parts.replaceChildren(...(k ? [...own, left] : equal)); } }), h('span', {}, label));
    openSheet(() => ({ title: 'New expense', body: [h('div', { oninput: e => sum({ currentTarget: e.currentTarget.querySelector('form') }), onchange: e => sum({ currentTarget: e.currentTarget.querySelector('form') }) }, form([field('What was it for?', { name: 't', maxlength: 100, required: true, autocomplete: 'off', placeholder: 'Dinner' }),
      h('div', { class: 'when' }, h('label', { class: 'field' }, h('span', {}, 'Amount'), full), h('label', { class: 'field' }, h('span', {}, 'Currency'), pick)), tip,
      h('label', { class: 'field' }, h('span', {}, 'Paid by'), h('select', { name: 'p' }, list.map(p => h('option', { value: p }, personName(p))))),
      h('fieldset', { class: 'plain' }, h('legend', {}, 'Split between'), h('div', { class: 'pair chips' }, way(false, 'Equally'), way(true, 'Custom amounts')), parts)], 'Add expense', async f => {
      const t = f.get('t').trim(), c = f.get('c'), a = readMoney(f.get('a'), c), s = exact ? {} : f.getAll('s'); if (!t) throw new Error('Say what it was for.'); if (!a) throw new Error(`Enter an amount, like ${decimals(c) ? '12.50' : '1200'}.`); if (exact) {
        for (const l of own) { const box = l.lastChild, n = readMoney(box.value, c); if (n) s[box.dataset.p] = n; else if (/[^0.,]/.test(box.value.trim())) throw new Error(`Check the amount for ${personName(box.dataset.p)}.`); }
        const n = Object.values(s).reduce((x, y) => x + y, 0); if (n !== a) throw new Error(`The amounts add up to ${money(n, c)}, not ${money(a, c)}.`);
      } else if (!s.length) throw new Error('Choose who to split it between.');
      localStorage.money = c; await create(conv, 'b', key => [[key, 'i', { t, a, c, p: f.get('p'), s }]], `Expense: ${t}, ${money(a, c)}`);
    }))] }));
  }

  const show = (conv, key) => ({ l: showList, p: showPoll, e: showEvent, b: showBill, s: showBill })[readKey(key)?.kind]?.(conv, key);
  const can = conv => ui.chat.boards.usable(conv);
  const tools = conv => [['Checklist', ICONS.list, () => newList(conv)], ['Poll', ICONS.poll, () => newPoll(conv)], ['Event', ICONS.calendar, () => editEvent(conv)], ['Expense', ICONS.money, () => newBill(conv)]];
  const tiles = list => h('div', { class: 'tiles' }, list.map(([name, path, act]) => h('button', { type: 'button', onclick: act }, h('i', {}, drawn(path, 24)), name)));

  function newPlan() {
    let conv = me(); const box = h('div', {}), draw = () => box.replaceChildren(tiles(tools(conv).filter(([name]) => !alone(conv) || ['Checklist', 'Event'].includes(name))));
    draw(); openSheet(() => ({ title: 'New plan', body: [whose(conv, e => { conv = e.target.value; draw(); }), box, h('p', { class: 'muted' }, 'Polls and expenses need a chat with someone else.')] }));
  }
  // One line each for what's going on in a conversation
  function rows(conv, done) {
    const b = board(conv), owe = standing(b);
    return [b.lists.filter(l => done || !l.items.length || l.done < l.items.length).map(l => line(ICONS.list, l.title, l.items.length ? `${l.done} of ${l.items.length} done` : 'Empty', () => show(conv, l.key))),
      b.polls.filter(p => done || !p.closed).map(p => line(ICONS.poll, p.t, pollState(p) + (!p.closed && !p.votes[me()] ? ' · you haven’t voted' : ''), () => show(conv, p.key))), owe && line(ICONS.money, 'Expenses', owe, () => showMoney(conv))].flat().filter(Boolean);
  }
  return {
    can, show, when, newPlan, newEvent: () => editEvent(),
    // Under the header of a chat
    strip(conv) {
      if (!can(conv)) return null; const b = board(conv), next = b.days.find(d => d.d >= dayOf(new Date())), owe = standing(b);
      if (![b.lists, b.polls, b.days, b.bills, b.pays].some(x => x.length)) return null;
      const chip = (path, text, act) => h('button', { type: 'button', onclick: act }, drawn(path, 16), h('span', {}, text));
      return h('nav', { class: 'strip', 'aria-label': 'Pinned plans' }, next && chip(ICONS.calendar, `${next.t} · ${longDay(next.d)}`, () => showCalendar(conv)), b.polls.filter(p => !p.closed).map(p => chip(ICONS.poll, p.t, () => show(conv, p.key))),
        b.lists.filter(l => !l.items.length || l.done < l.items.length).map(l => chip(ICONS.list, `${l.title} ${l.done}/${l.items.length}`, () => show(conv, l.key))), owe && chip(ICONS.money, owe, () => showMoney(conv)), chip(ICONS.down, 'All plans', () => this.sheet(conv)));
    },
    sheet(conv) { live(() => { const all = rows(conv, true); return { title: 'Plans', cards: 1, body: [all.length ? h('div', { class: 'plan-rows' }, all) : h('p', { class: 'muted' }, 'Nothing planned here yet.'), btn('Calendar', () => showCalendar(conv)), h('h3', {}, 'Add'), tiles(tools(conv))] }; }); },
    add(conv, file) { openSheet(() => ({ title: 'Add', body: [tiles([['Photo or file', ICONS.clip, () => { closeSheet(); file(); }], ...tools(conv), ...ui.pays.tools(conv)]), h('p', { class: 'muted' }, 'Everyone in this chat sees plans and can take part. They’re end-to-end encrypted, like your messages.')] })); },
    // A debt as it's about to be paid, or null if it has changed. n: how many payments like it were recorded before
    owed(chat, { conv, d }) { const b = chat.boards.view(conv); return debts(b).some(x => alike(x, d)) ? { conv, d, n: b.pays.filter(x => alike(x, d)).length, at: Math.min(...b.bills.filter(x => x.c === d.c).map(x => x.at)) } : null; }, // at: since when it can have been owed
    // After a debt was paid. It's recorded even if the amounts changed meanwhile, because the money has moved, but not if the
    // other person recorded it first. Named after the payment, so that it can't be recorded twice.
    async settled(chat, { conv, d, n = 0 }, { tx, at }) {
      const key = chat.me.pub + 's' + at.toString(16).padStart(12, '0') + tx.slice(2, 10), { e = {} } = chat.boards.all[conv] || {};
      if (!chat.convs[conv] || e[key] || chat.boards.view(conv).pays.filter(x => alike(x, d)).length > n) return;
      await chat.boards.set(conv, [[key, 'i', { f: d.f, o: d.o, a: d.a, c: d.c }]]); await chat.send(conv, `Payment recorded: ${money(d.a, d.c)}`, { card: key });
    },
    // In place of the message that announced it
    card(m) {
      const conv = m.conv, kind = readKey(m.card).kind, x = can(conv) && find(conv, m.card);
      const box = (path, title, sub, ...rest) => h('div', { class: 'plan' }, h('button', { type: 'button', class: 'plan-top', onclick: () => show(conv, m.card) }, h('i', {}, drawn(path, 20)), h('span', {}, h('b', {}, title), h('small', {}, sub))), rest);
      if (!x) return h('div', { class: 'plan' }, h('span', { class: 'plan-top' }, h('span', {}, h('b', {}, m.text), can(conv) && h('small', {}, `${KINDS[kind]} not here. It may have been deleted.`))));
      if (kind === 'l') { const first = [...x.items].sort((a, b) => a.done - b.done).slice(0, 5), some = x.items.filter(i => first.includes(i)); // what's left to do comes first
        return box(ICONS.list, x.title, x.items.length ? `${x.done} of ${x.items.length} done` : 'Checklist', some.length > 0 && h('div', { class: 'todos' }, some.map(i => tick(conv, i))), btn(x.items.length > some.length ? `Show all ${x.items.length}` : 'Add items', () => show(conv, m.card))); }
      if (kind === 'p') return box(ICONS.poll, x.t, pollState(x), options(conv, x));
      if (kind === 'e') return box(ICONS.calendar, x.t, [when(x), x.w].filter(Boolean).join(' · '), btn('Open calendar', () => showCalendar(conv)));
      if (kind === 's') return box(ICONS.money, money(x.a, x.c), `${personName(x.f)} paid ${x.o === me() ? 'you' : personName(x.o)}`);
      const mine = shares(x)[me()] || 0; return box(ICONS.money, x.t, `${money(x.a, x.c)} · paid by ${x.p === me() ? 'you' : personName(x.p)}`, h('span', { class: 'your' }, mine ? ['Your share ', h('b', {}, money(mine, x.c))] : 'You’re not part of this one'), btn('See who owes what', () => showMoney(conv)));
    },
    // The tabs, for all chats together
    calendarTab() { const all = Object.keys(ui.chat.boards.all).filter(can).flatMap(daysOf); return h('div', { class: 'tab-page' }, h('div', { class: 'box' }, calendar(all, render, true)), !all.length && h('p', { class: 'muted none' }, 'Tap a day to add something, for just you or for a chat. Events from all your chats show up here too.')); },
    plansTab() {
      const all = Object.keys(ui.chat.boards.all).filter(can).map(c => [c, rows(c)]).filter(x => x[1].length);
      return h('div', { class: 'tab-page' }, all.length ? all.map(([c, list]) => h('section', {}, h('h3', {}, alone(c) ? 'Just me' : h('button', { type: 'button', onclick: () => go(c) }, convName(c))), h('div', { class: 'plan-rows' }, list))) : h('p', { class: 'muted none' }, 'Checklists, polls and expenses from all your chats show up here. Tap + to add one.'));
    },
  };
}
