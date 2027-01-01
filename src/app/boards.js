// Shared plans in a conversation: checklists, polls, events and expenses. There is no shared document anywhere. Each
// member's app keeps its own copy and sends small encrypted changes to the others. A change sets one field of one entry,
// and the newest one wins, so every copy ends up the same whatever order changes arrive in.
//
// An entry's name is its maker's public key, then its kind (one letter), the time it was made and some random digits.
// Kinds: l checklist, t item on a checklist, p poll, e event, b expense, s payment between two members.
import * as C from './crypto.js';
import { isSecret } from './secret.js';

const DAY = 86400000, MAX_ENTRIES = 3000, AGAIN = 20 * DAY; // relays drop messages after 30 days
const KEY = /^([0-9a-f]{66})([ltpebs])([0-9a-f]{12})([0-9a-f]{8})$/, OPTION = /^[0-9a-f]{4}$/;
export const readKey = k => { const m = typeof k === 'string' && KEY.exec(k); return m && C.isPub(m[1]) ? { by: m[1], kind: m[2], at: parseInt(m[3], 16) } : null; };
export const newKey = (pub, kind) => pub + kind + Date.now().toString(16).padStart(12, '0') + C.newId().slice(0, 8);
export const newOption = () => C.newId().slice(0, 4);

const text = (s, n) => typeof s === 'string' && !!s.trim() && s.length <= n, plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
export const isDate = s => { if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return false; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
const isTime = s => typeof s === 'string' && (s === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(s)), isMoney = a => Number.isSafeInteger(a) && a > 0 && a <= 1e11, isCurrency = c => typeof c === 'string' && /^[A-Z]{3}$/.test(c);
const people = s => Array.isArray(s) && s.length > 0 && s.length <= C.MAX_GROUP && s.every(C.isPub) && new Set(s).size === s.length;
// Who an expense is split between: a list to split it equally, or person -> exact amount, which must add up to the whole.
const split = i => Array.isArray(i.s) ? people(i.s) : plain(i.s) && people(Object.keys(i.s)) && Object.values(i.s).every(isMoney) && Object.values(i.s).reduce((a, b) => a + b, 0) === i.a;
// Reminders: r is how many minutes before, u the moment it starts, worked out on the device that saved it.
export const REMIND = [0, 10, 60, 1440, 10080]; const reminds = i => i.r === undefined || REMIND.includes(i.r) && Number.isSafeInteger(i.u);
export const startOf = (d, h) => { const [y, m, n] = d.split('-').map(Number), [a, b] = (h || '09:00').split(':'); return new Date(y, m - 1, n, a, b).getTime(); };
const INFO = {
  e: i => text(i.t, 100) && isDate(i.d) && isTime(i.h) && (i.w === '' || text(i.w, 200)) && reminds(i),
  p: i => text(i.t, 200) && ['text', 'date'].includes(i.w) && [0, 1].includes(i.m) && Array.isArray(i.o) && i.o.length > 1 && i.o.length <= 10 && new Set(i.o.map(o => o?.i)).size === i.o.length && i.o.every(o => plain(o) && OPTION.test(o.i) && (i.w === 'date' ? isDate(o.d) && isTime(o.h) && (i.r === undefined || Number.isSafeInteger(o.u)) : text(o.t, 100))) && (i.r === undefined || i.w === 'date' && REMIND.includes(i.r)),
  b: i => text(i.t, 100) && isMoney(i.a) && isCurrency(i.c) && C.isPub(i.p) && split(i),
  s: (i, by) => isMoney(i.a) && isCurrency(i.c) && C.isPub(i.f) && C.isPub(i.o) && i.f !== i.o && [i.f, i.o].includes(by),
};
// Whether this person may make this change. Checklists and events belong to everyone; the rest only to whoever made them.
function allowed({ by, kind }, field, v, from) {
  const own = from === by;
  if (field === 'x') return v === 1 && (own || 'lte'.includes(kind));
  if (kind === 'l') return field === 't' && text(v, 80);
  if (kind === 't') return field === 't' ? text(v, 200) : field === 'd' ? v === 0 || v === 1 : field === 'l' && own && readKey(v)?.kind === 'l';
  if (kind === 'p' && field === 'v.' + from) return Array.isArray(v) && v.length <= 10 && v.every(o => typeof o === 'string' && OPTION.test(o)) && new Set(v).size === v.length;
  if (kind === 'p' && field === 'c') return own && (v === '' || typeof v === 'string' && OPTION.test(v));
  return field === 'i' && !!INFO[kind] && (own || kind === 'e') && plain(v) && INFO[kind](v, by);
}

export class Boards {
  constructor(chat) { this.chat = chat; this.all = {}; this.late = []; this.rev = 0; }
  // conversation -> { e: entries, given: person -> when they were last sent everything that is ours }
  board(conv) { return this.all[conv] ||= { e: {}, given: {} }; }
  load(k, v) { if (k === 'late') this.late = v.filter(l => l.at > Date.now() - 30 * DAY); else this.all[k] = v; }
  keep(conv) { return this.chat.db.put('board:' + conv, this.all[conv]); }
  keepLate() { return this.chat.db.put('board:late', this.late); }
  // Our own key stands for plans that are only ours. They go to our other devices and nobody else.
  usable(conv) { return conv === this.chat.me.pub || !isSecret(conv) && this.chat.convs[conv]?.state === 'ok'; }

  merge(conv, from, ops) {
    const b = this.board(conv); let changed = false;
    for (const op of ops) {
      if (!Array.isArray(op)) continue;
      const [key, field, v, ts] = op, k = readKey(key);
      if (!k || typeof field !== 'string' || !Number.isSafeInteger(ts) || ts > Date.now() + 26 * 3600000 || // a clock can be set to the wrong part of the world
         !allowed(k, field, v, from)) continue;
      if (!b.e[key] && Object.keys(b.e).length >= MAX_ENTRIES) continue;
      const e = b.e[key] ||= {}, was = e[field];
      if (was && (was[1] > ts || was[1] === ts && was[2] >= from)) continue;
      e[field] = [field === 'i' ? tidy(k.kind, v) : v, ts, from]; changed = true;
    }
    if (changed) this.rev++;
    return changed;
  }
  // Makes changes here and tells the others. changes: [entry, field, value]
  async set(conv, changes) {
    if (!this.usable(conv)) throw new Error('You can’t change plans in this conversation.');
    const me = this.chat.me.pub, b = this.board(conv), ops = changes.map(([k, f, v]) => [k, f, v, Math.max(Date.now(), (b.e[k]?.[f]?.[1] || 0) + 1)]);
    if (!ops.every(([k, f, v]) => readKey(k) && allowed(readKey(k), f, v, me))) throw new Error('That can’t be saved. Check what you entered.');
    if (!Object.keys(b.given).length) for (const p of [...this.chat.audience(conv), me]) b.given[p] = Date.now(); // they get everything as it happens
    const added = new Set(ops.map(o => o[0]).filter(k => !b.e[k])).size;
    if (added && Object.keys(b.e).length + added > MAX_ENTRIES) throw new Error('There’s no more room for plans in this conversation.');
    this.merge(conv, me, ops);
    const sent = this.share(conv, [...this.chat.audience(conv), me], ops);
    this.chat.onChange(); await Promise.all([sent, this.keep(conv)]);
  }
  share(conv, to, ops) {
    const where = conv.startsWith('g:') ? { g: conv.slice(2) } : { peer: conv }; let stored;
    for (let part = [], size = 0, i = 0; i <= ops.length; i++) {
      const n = i < ops.length ? JSON.stringify(ops[i]).length : 0;
      if (part.length && (i === ops.length || size + n > 8000)) { stored = this.chat.post(to, { board: { ...where, o: part } }); part = []; size = 0; }
      if (i < ops.length) { part.push(ops[i]); size += n; }
    }
    return stored;
  }
  async take(m, mine) {
    const b = m.body.board; if (!plain(b) || !Array.isArray(b.o) || b.o.length > 500) return;
    const conv = b.g !== undefined ? 'g:' + b.g : mine ? b.peer : m.from;
    if (typeof conv !== 'string' || !(b.g !== undefined ? /^[0-9a-f]{32}$/.test(b.g) : C.isPub(conv)) || !mine && this.chat.convs[m.from]?.state === 'blocked') return;
    if (this.fits(conv, m.from)) { if (this.merge(conv, m.from, b.o)) { await this.keep(conv); this.chat.onChange(); } return; }
    if (['blocked', 'left'].includes(this.chat.convs[conv]?.state)) return;
    // It can come before we know the group, know they're in it, or have accepted the conversation. It waits, within limits.
    const known = new Set([...this.chat.mates(), this.chat.me.pub]), ours = known.has(m.from), strange = l => !known.has(l.from);
    if (this.late.filter(l => l.from === m.from).length >= (ours ? 150 : 40) || JSON.stringify(b.o).length > 20000) return; // our app sends about 8000 at a time (see share)
    // When there are too many, those of strangers go first.
    this.late.push({ conv, from: m.from, o: b.o, at: Date.now() }); if (this.late.length > 600 || !ours && this.late.filter(strange).length > 200) this.late.splice(Math.max(this.late.findIndex(strange), 0), 1);
    await this.keepLate();
  }
  fits(conv, from) { return this.usable(conv) && this.chat.convs[from]?.state !== 'blocked' && (from === this.chat.me.pub || this.chat.audience(conv).includes(from)); }
  // Runs whenever conversations or their members change.
  async check() {
    const chat = this.chat, me = chat.me.pub, ready = this.late.filter(l => this.fits(l.conv, l.from)), convs = new Set();
    if (ready.length) {
      this.late = this.late.filter(l => !ready.includes(l));
      for (const l of ready) if (this.merge(l.conv, l.from, l.o)) convs.add(l.conv);
    }
    // Everyone sends their own changes to new members, and again now and then for people's new devices. Nobody passes on
    // what someone else did, because the others couldn't check it.
    for (const [conv, b] of Object.entries(this.all)) {
      if (!this.usable(conv)) continue;
      const members = [...chat.audience(conv), me], to = members.filter(p => !(b.given[p] > Date.now() - AGAIN)), gone = Object.keys(b.given).filter(p => !members.includes(p));
      if (!to.length && !gone.length) continue;
      for (const p of gone) delete b.given[p];
      for (const p of to) b.given[p] = Date.now();
      const ours = Object.entries(b.e).flatMap(([k, e]) => Object.entries(e).filter(([f, v]) => v[2] === me && (f === 'x' || !e.x)).map(([f, v]) => [k, f, v[0], v[1]]));
      if (to.length && ours.length) this.share(conv, to, ours);
      convs.add(conv);
    }
    for (const c of convs) await this.keep(c);
    if (ready.length) await this.keepLate(); // last, so that closing the app halfway loses nothing
    if (convs.size) chat.onChange();
  }
  async forget(from) { if (this.late.some(l => l.from === from)) { this.late = this.late.filter(l => l.from !== from); await this.keepLate(); } }
  async drop(conv) { if (!this.all[conv]) return; delete this.all[conv]; this.rev++; await this.chat.db.del('board:' + conv); }
  async restore(boards) {
    for (const [conv, b] of Object.entries(boards || {})) {
      if (conv !== this.chat.me.pub && !this.chat.convs[conv] || isSecret(conv) || !plain(b?.e)) continue;
      for (const [k, e] of Object.entries(b.e)) for (const [f, v] of Object.entries(e)) this.merge(conv, v[2], [[k, f, v[0], v[1]]]);
      await this.keep(conv);
    }
  }
  // Reminders for events, and for dates chosen in a poll. Every running app notes them in its own copy of the chat. It
  // also alerts the others, whose apps may be closed: nothing else could, because no server knows about the event.
  async remind() {
    const chat = this.chat, t = Date.now(); if (this.reminding) return; this.reminding = true;
    try {
      for (const conv of Object.keys(this.all)) {
        if (!this.usable(conv)) continue;
        let lately = (chat.msgs?.[conv] || []).filter(m => m.notice?.kind === 'remind' && m.ts > t - 3600000).length;
        for (const x of this.view(conv).days) {
          if (lately >= 10) break; // nobody has this many at once, unless someone is trying to be a nuisance
          const due = x.u - x.r * 60000, id = `${x.key.slice(-20)}-${Math.floor(x.u / 60000).toString(36)}-${x.r}`;
          // Not if it's over, or was set after the reminder would have been
          if (x.kind === 'leading' || x.r === undefined || !(t >= due) || t > x.u + 1800000 || x.set > due + 60000 || chat.seen.has('notice' + id) || chat.wiped['notice' + id]) continue;
          if (t < due + 300000) chat.wakeUp([...chat.audience(conv), chat.me.pub], 'r', id);
          lately++; await chat.addReminder(conv, id, x);
        }
      }
    } finally { this.reminding = false; }
  }
  has(key, conv) { const e = this.all[conv]?.e[key]; return !!e && !e.x; }

  // What the screens show, oldest first
  view(conv) {
    if (this.seen?.rev !== this.rev) this.seen = { rev: this.rev, convs: {} };
    return this.seen.convs[conv] ||= readBoard(this.all[conv]?.e || {});
  }
}
// Keeps only the parts we know, so nothing else gets stored or passed on.
function tidy(kind, i) {
  if (kind === 'e') return { t: i.t.trim(), d: i.d, h: i.h, w: i.w.trim(), ...(i.r !== undefined && { r: i.r, u: i.u }) };
  if (kind === 'p') return { t: i.t.trim(), w: i.w, m: i.m, ...(i.r !== undefined && { r: i.r }), o: i.o.map(o => i.w === 'date' ? { i: o.i, d: o.d, h: o.h, ...(i.r !== undefined && { u: o.u }) } : { i: o.i, t: o.t.trim() }) };
  if (kind === 'b') return { t: i.t.trim(), a: i.a, c: i.c, p: i.p, s: Array.isArray(i.s) ? [...i.s].sort() : Object.fromEntries(Object.entries(i.s).sort()) };
  return { a: i.a, c: i.c, f: i.f, o: i.o };
}
export function readBoard(entries) {
  const out = { lists: [], polls: [], events: [], bills: [], pays: [] }, items = {};
  const all = Object.entries(entries).filter(([, e]) => !e.x).map(([key, e]) => ({ key, e, ...readKey(key) })).sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1));
  for (const { key, e, by, kind, at } of all) {
    const base = { key, by, at };
    if (kind === 't' && e.t && e.l) (items[e.l[0]] ||= []).push({ ...base, text: e.t[0], done: e.d?.[0] === 1, who: e.d?.[2] });
    else if (kind === 'l' && e.t) out.lists.push({ ...base, title: e.t[0] });
    else if (kind === 'p' && e.i) out.polls.push(readPoll(base, e));
    else if (kind === 'e' && e.i) out.events.push({ ...base, ...e.i[0], last: e.i[2], set: e.i[1] });
    else if (kind === 'b' && e.i) out.bills.push({ ...base, ...e.i[0] });
    else if (kind === 's' && e.i) out.pays.push({ ...base, ...e.i[0] });
  }
  for (const l of out.lists) { l.items = items[l.key] || []; l.done = l.items.filter(i => i.done).length; }
  // The calendar: events, and for polls about a date the chosen date, or the leading one while people are still voting.
  out.days = [...out.events.map(e => ({ key: e.key, kind: 'event', t: e.t, d: e.d, h: e.h, w: e.w, r: e.r, u: e.u, set: e.set })),
    ...out.polls.filter(p => p.w === 'date' && p.best).map(p => ({ key: p.key, kind: p.closed ? 'chosen' : 'leading', t: p.t, d: p.best.d, h: p.best.h, w: '', r: p.r, u: p.best.u, set: p.set }))].sort(byDay);
  return out;
}
export const byDay = (a, b) => (a.d + (a.h || '')).localeCompare(b.d + (b.h || ''));
function readPoll(base, e) {
  const i = e.i[0], votes = {};
  for (const [f, v] of Object.entries(e)) if (f.startsWith('v.')) { const mine = v[0].filter(o => i.o.some(x => x.i === o)); if (mine.length) votes[f.slice(2)] = i.m ? mine : mine.slice(0, 1); }
  const o = i.o.map(x => ({ ...x, who: Object.keys(votes).filter(p => votes[p].includes(x.i)).sort() })), closed = o.find(x => x.i === e.c?.[0]), top = o.reduce((a, b) => b.who.length > a.who.length ? b : a);
  return { ...base, t: i.t, w: i.w, m: i.m, r: i.r, set: e.c?.[1], o, votes, voters: Object.keys(votes).length, closed: !!closed, best: closed || (top.who.length ? top : null) };
}

// Money is counted in the currency's smallest unit, so nothing is lost to rounding. When a sum can't be split evenly, the
// units left over go to the first people in a fixed order, the same on everyone's device.
export function shares(bill) { if (!Array.isArray(bill.s)) return { ...bill.s }; const n = bill.s.length, each = Math.floor(bill.a / n), over = bill.a - each * n; return Object.fromEntries([...bill.s].sort().map((p, i) => [p, each + (i < over ? 1 : 0)])); }
// currency -> person -> what they're owed; below zero is what they owe
export function balances({ bills, pays }) {
  const out = {}, add = (c, p, n) => { (out[c] ||= {})[p] = (out[c][p] || 0) + n; };
  for (const b of bills) { add(b.c, b.p, b.a); for (const [p, n] of Object.entries(shares(b))) add(b.c, p, -n); }
  for (const s of pays) { add(s.c, s.f, s.a); add(s.c, s.o, -s.a); }
  return out;
}
// Who should pay whom, with few payments: the largest debt goes to the largest credit until all are even.
const worked = new WeakMap(); // the same board is asked about several times while the screen is drawn
export function debts(board) { if (!worked.has(board)) worked.set(board, settle(board)); return [...worked.get(board)]; }
function settle(board) {
  const out = [];
  for (const [c, who] of Object.entries(balances(board)).sort()) {
    const order = (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1), sort = l => l.sort(order), owed = sort(Object.entries(who).filter(x => x[1] > 0)), owe = sort(Object.entries(who).filter(x => x[1] < 0).map(([p, n]) => [p, -n]));
    while (owed.length && owe.length) {
      const a = Math.min(owed[0][1], owe[0][1]); out.push({ f: owe[0][0], o: owed[0][0], a, c });
      for (const l of [owed, owe]) { const x = l.shift(); x[1] -= a; if (!x[1]) continue; let lo = 0, hi = l.length; while (lo < hi) { const mid = lo + hi >> 1; if (order(l[mid], x) < 0) lo = mid + 1; else hi = mid; } l.splice(lo, 0, x); }
    }
  }
  return out;
}
const digits = {}; export const decimals = c => digits[c] ??= (() => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits; } catch { return 2; } })();
export const money = (a, c) => { const n = a / 10 ** decimals(c); try { return new Intl.NumberFormat([], { style: 'currency', currency: c }).format(n); } catch { return n + ' ' + c; } };
// "12", "12.5", "12,50" or "1,234.50" as a whole number of the smallest unit, or null
export function readMoney(s, c) {
  const d = decimals(c); s = String(s).replace(/[\s'’]/g, '');
  const m = /^(\d{1,3}(?:([.,])\d{3}(?:\2\d{3})*)?|\d+)(?:([.,])(\d*))?$/.exec(s); if (!m || m[2] && (m[2] === m[3] || m[1][0] === '0' && d !== 3)) return null;
  let whole = m[1].replace(/[.,]/g, ''), part = m[4] || '';
  if (d === 3 && m[3] === undefined && /^\d+[.,]\d{3}$/.test(m[1])) [whole, part] = m[1].split(/[.,]/); // 1.234 dinars
  // A single separator before exactly three digits, as in "1,234", means thousands.
  if (part.length > d) { if (part.length === 3 && !m[2] && d < 3 && m[1].length <= 3 && m[1] !== '0') { whole += part; part = ''; } else return null; }
  const a = +(whole + part.padEnd(d, '0')); return isMoney(a) ? a : null;
}
// A calendar file for one event. Times have no zone: they mean the time at the place of the event.
// Google Calendar's own link for a new event, filled in. Without a time zone, it uses the person's own.
export function googleUrl({ t, d, h, w }) {
  const [y, m, n] = d.split('-').map(Number), flat = x => `${x.getFullYear()}${String(x.getMonth() + 1).padStart(2, '0')}${String(x.getDate()).padStart(2, '0')}`, at = x => `${flat(x)}T${String(x.getHours()).padStart(2, '0')}${String(x.getMinutes()).padStart(2, '0')}00`, [a, b] = (h || '0:0').split(':').map(Number);
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: t, dates: h ? `${at(new Date(y, m - 1, n, a, b))}/${at(new Date(y, m - 1, n, a + 1, b))}` : `${flat(new Date(y, m - 1, n))}/${flat(new Date(y, m - 1, n + 1))}`, ...(w && { location: w }) });
}
export function toIcs({ key, t, d, h, w, r }) {
  const esc = s => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), day = d.replace(/-/g, ''), next = new Date(Date.parse(d + 'T00:00:00Z') + DAY).toISOString().slice(0, 10).replace(/-/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SendBloc//EN', 'BEGIN:VEVENT', `UID:${key.slice(-20)}@sendbloc`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    ...(h ? [`DTSTART:${day}T${h.replace(':', '')}00`, 'DURATION:PT1H'] : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`]), `SUMMARY:${esc(t)}`, ...(w ? [`LOCATION:${esc(w)}`] : []),
    ...(r === undefined ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(t)}`, `TRIGGER:${h || r < 540 ? (h ? '-PT' + r : 'PT' + (540 - r)) + 'M' : '-PT' + (r - 540) + 'M'}`, 'END:VALARM']), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
