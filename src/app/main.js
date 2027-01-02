import QR from 'qrcode';
import { keep, listen, update } from './patch.js';
import * as C from './crypto.js';
import { QUICK, EMOJI } from './emoji.js';
import { Chat, findOnce, MAX_GROUP } from './chat.js';
import { canPush, once, stillOn, subscribe, unsubscribe, wake } from './push.js';
import { makeBackup, restoreBackup } from './backup.js';
import { Identities, LASTS, MOST } from './identities.js';
import { LINK_ENDS } from './links.js';
import { makePay, wantsPay } from './payviews.js';
import { design, drawingUrl, printMany, SIZES, TINTS, toPng } from './connect.js';
import { makePlans } from './plans.js';
import { makeDrops } from './dropviews.js';
import { parseDrop } from './drops.js';
import { findLinks } from './weblinks.js';
import { isExtension, isApple, isInstalled, unlocked, shareWithBackground, SITE } from './platform.js';
import { check as checkUpdate, keepUpdated, newer, version } from './update.js';
import { hasVault, vaultMode, canPasskey, saveVault, openVault, clearVault, forgetQuick, quickLogin, quickOn, turnOffQuick, turnOnQuick } from './vault.js';
import { allRelays, customRelays, Pool, SPREAD } from './relays.js';
import { blocAvatar, COLORS, photoAvatar, photoToSend, presetAvatar, PRESETS, qrFromFile, safePhoto, scanCamera } from './images.js';
import { BLOCS, blocUrl, HUES, namedBloc } from './blocs.js';
import { Calls, callsOn, canCallHere, MAX_CALL, readySound, ringing } from './call.js';
import { alertAbout, alertNow, alertsOn, canAlert, clearAlerts, onAlertClick, turnOnAlerts } from './notify.js';
import { TIMERS, isSecret } from './secret.js';
import { canRecord, ending, MAX_FILE, MAX_VOICE, record, size, VIDEO } from './files.js';

const paintTheme = () => { const t = localStorage.theme; if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; };
paintTheme();
const root = document.getElementById('app');
let chat, calls, view = null, sheet = null; // chat and calls belong to the identity in use
// Every identity runs at the same time, with its own chat, calls and unsent text. me is the one on screen, home the main one.
let me = null, home = null, ids = null; const sessions = new Map();
const labelOf = s => s === home ? 'Main' : s.item.name;
// For reading names and pictures of an identity that isn't on screen. Only for work that finishes at once.
function as(s, run) { const was = chat; chat = s.chat; try { return run(); } finally { chat = was; } }

// Text is always set as text nodes, never parsed as HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag); el._on = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) listen(el, k.slice(2), v);
    else if (k === 'value') { el.value = v; if (/^(INPUT|TEXTAREA)$/.test(el.tagName)) el._val = String(v); }
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}
// A second click while the first is still being dealt with does nothing.
const once1 = f => { let busy = false; return f && (e => { if (busy) return; const p = f(e); if (p?.then) { busy = true; const free = () => { busy = false; }; p.then(free, free); } return p; }); };
const btn = (label, onclick, cls = '', props = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick: once1(onclick), ...props }, label);
const icon = (label, char, onclick, cls = '') => h('button', { type: 'button', class: 'icon ' + cls, 'aria-label': label, title: label, onclick }, char);
const show = (...kids) => { root.replaceChildren(...kids); settle(); };
// The phone's Back button. Each thing that's open has one entry in the browser's history (n counts them), so Back closes the
// newest one, and leaves the app only when nothing is open. Closing something another way takes its entry out again.
const opened = () => { // how to close each open thing, oldest first
  const list = [], add = (on, f) => { if (on) list.push(f); };
  if (!chat) {
    const named = t => [...root.querySelectorAll('.gate button')].find(b => b.textContent === t), words = named('Show the words again'), back = named('Back');
    add(words, () => {}); add(words || back, () => (words || back).click());
  } else {
    const c = calls?.cur, t = [tab !== 'chats', () => { tab = 'chats'; render(); }], v = [view, () => go(null)], wide = matchMedia('(min-width:700px)').matches;
    add(c && c.state !== 'ringing', () => toast('You’re in a call. End it before you leave SendBloc.'));
    for (const x of wide ? [v, t] : [t, v]) add(...x);
    add(document.body.classList.contains('filming'), () => { if (calls.cur) { calls.cur.small = true; renderCall(); } });
  }
  add(sheet?.open, () => closeSheet());
  add(asking?.open, () => asking.close());
  return list;
};
let settling = 0, stepping = 0, leaving = 0, depth = -1; // depth: the n we were last at
function settle() { settling ||= setTimeout(() => { // once whatever is happening has finished
  settling = 0; if (stepping || leaving) return;
  if (history.state?.n === undefined) history.replaceState({ n: depth + 1 }, ''); // just started, or a link was opened, which adds an entry
  let n = history.state.n; const want = opened().length;
  if (want < n) { stepping = setTimeout(() => { stepping = 0; }, 4000); history.go(want - n); }
  while (n < want) history.pushState({ n: ++n }, '');
  depth = n;
}); }
// Moving through the history cancels a reload, so neither starts while the other is under way.
const leave = () => { clearTimeout(leaving); leaving = setTimeout(() => { leaving = 0; settle(); }, 3000); };
addEventListener('beforeunload', leave);
async function restart() { leave(); for (let i = 0; stepping && i < 50; i++) await new Promise(r => setTimeout(r, 20)); location.reload(); }
addEventListener('popstate', e => {
  if (e.state?.n === undefined) return; // a link was opened; followLink has it
  depth = e.state.n; if (chat && location.hash) history.replaceState(history.state, '', location.pathname); // an invite that was already used
  if (stepping) { clearTimeout(stepping); stepping = 0; return settle(); }
  const list = opened(); for (let i = list.length - 1; i >= e.state.n; i--) list[i]();
  settle();
});
const addr = {}, address = p => addr[p] ||= C.address(p);
const short = p => { const c = address(p); return c.slice(0, 6) + '…' + c.slice(-4); };
const handle = a => chat.avatars[a]?.u ? '@' + chat.avatars[a].u : '';
// Usernames aren't unique, so when two people here share one, part of the address tells them apart.
const shared = a => { const u = chat.avatars[a]?.u; return u && Object.entries(chat.avatars).some(([p, v]) => p !== a && v.u === u); };
const personName = a => a === chat.me.pub ? 'You' : chat.convs[a]?.name || (shared(a) ? `${handle(a)} (${short(a)})` : handle(a)) || (chat.avatars[a]?.g ? 'Guest ' : '') + short(a);
const about = a => [chat.convs[a]?.name && handle(a), chat.avatars[a]?.x ? (chat.avatars[a].x > Date.now() ? 'Temporary · ends ' + ends(chat.avatars[a].x) : 'Temporary identity, ended') : short(a)].filter(Boolean).join(' · ');
const endedFor = id => C.isPub(id) && chat.avatars[id]?.x <= Date.now();
const convName = id => id.startsWith('g:') ? chat.convs[id].name : personName(isSecret(id) ? chat.convs[id].peer : id);
// Making a formatter is slow, above all in Safari, and every message shows a time. Made again when the time zone changes.
const shape = o => { let f, zone; return ts => { const z = new Date().getTimezoneOffset(); if (z !== zone) { zone = z; f = new Intl.DateTimeFormat([], o); } return f.format(ts); }; };
const hour = shape({ hour: 'numeric', minute: '2-digit' }), date = shape({ month: 'short', day: 'numeric' });
const time = ts => { const d = new Date(ts), t = new Date(); return d.toDateString() === t.toDateString() ? hour(ts) : date(ts); };
function avatar(id) {
  if (isSecret(id)) return h('span', { class: 'secret-pic' }, avatar(chat.convs[id].peer), drawn(ICONS.lock, 14));
  // Pictures from people you haven't accepted stay hidden.
  const pic = (id === chat.me.pub || chat.convs[id]?.state === 'ok') && (chat.avatars[id]?.d || namedBloc(chat.avatars[id]?.b));
  if (pic) return h('img', { class: 'avatar', src: pic, alt: '' });
  const hue = parseInt((id.startsWith('g:') ? id : address(id)).slice(2, 6), 16) % 360;
  const el = h('span', { class: 'avatar', 'aria-hidden': 'true' }, id.startsWith('g:') ? '#' : (chat.convs[id]?.name || chat.avatars[id]?.u || address(id).slice(2)).slice(0, 2).toUpperCase());
  el.style.background = `hsl(${hue} 55% 30%)`;
  return el;
}
let toastTimer;
const toastEl = document.getElementById('toast');
function toast(text) {
  // An open sheet covers the page, so the notice has to be inside it to be seen.
  const t = toastEl; (sheet?.open ? sheet : document.body).append(t);
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}
async function copy(text, what) { try { await navigator.clipboard.writeText(text); toast(what + ' copied'); } catch { toast("Couldn't copy. Select the text instead."); } }

// Form with one error line and a busy state.
function form(fields, label, submit) {
  const err = h('p', { class: 'error', role: 'alert' }), go = h('button', { class: 'btn primary', type: 'submit' }, label);
  return h('form', { onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; go.disabled = true; go.textContent = 'One moment…';
    try { await submit(new FormData(e.target)); } catch (x) { err.textContent = x.message; }
    go.disabled = false; go.textContent = label;
  } }, fields, err, go);
}
const field = (label, props, hint) => h('label', { class: 'field' }, h('span', {}, label), h(props.rows ? 'textarea' : 'input', props), hint && h('small', {}, hint));
// Rows in a rounded group, like the settings of a phone. what: a symbol, its colour, a name, what it does, and what's set now.
const cell = (path, tint, name, onclick, value = '', cls = '') => h('button', { type: 'button', class: 'cell ' + cls, 'aria-label': name, 'aria-description': value || null, 'data-focus': 'cell ' + name, onclick }, path && h('i', { class: 'tint ' + tint }, drawn(path, 18)), h('span', { class: 'grow' }, name), value && h('small', {}, value), !/plain|danger/.test(cls) && drawn(ICONS.next, 16));
const cells = (...kids) => h('div', { class: 'cells' }, kids);
let passkeys = false;
const canQuick = () => passkeys && !isExtension; // an extension can’t use the website’s passkeys
const quickName = isApple ? 'Face ID or Touch ID' : 'fingerprint, face or screen lock';
const faceName = isApple ? 'Face ID or Touch ID' : 'Fingerprint, face or screen lock';
// How SendBloc opens on this device. Only the password choice shows the password fields.
function howToOpen(current = 'device') {
  const pw = h('fieldset', { class: 'plain', hidden: current !== 'password', disabled: current !== 'password' }, newPassword());
  const opt = (v, name, hint) => h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'how', value: v, checked: v === current, onchange: () => { pw.hidden = pw.disabled = v !== 'password'; } }), h('span', {}, name, h('small', {}, hint)));
  return h('fieldset', { class: 'plain' }, h('legend', {}, 'Opening SendBloc on this device'),
    opt('device', 'Stay signed in', 'Opens right away. Anyone who can use this device can read your messages, so don’t pick this on a shared one.'),
    passkeys && opt('passkey', faceName, 'Asks each time SendBloc is opened.'),
    opt('password', 'Password', 'Type it each time SendBloc is opened.'), pw);
}
const newPassword = () => [
  field('Password for this device', { name: 'pw', type: 'password', minlength: 8, required: true, autocomplete: 'new-password' }, 'At least 8 characters. It unlocks SendBloc here and is never sent anywhere.'),
  field('Repeat password', { name: 'pw2', type: 'password', required: true, autocomplete: 'new-password' }),
];
function readHow(f) {
  const how = f.get('how');
  return [how, how === 'password' ? readPassword(f) : ''];
}
function readPassword(f) {
  if (f.get('pw').length < 8) throw new Error('Use at least 8 characters.');
  if (f.get('pw') !== f.get('pw2')) throw new Error("The passwords don't match.");
  return f.get('pw');
}

// Onboarding
const card = (...kids) => show(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, h('img', { src: 'icon-192.png', alt: '', width: 56, height: 56 }), kids)));
function welcome() {
  if (!hasVault()) forgetQuick(); // left over if someone stopped halfway
  const needsInstall = isApple && !isInstalled, join = C.parseJoin(location.hash), link = join || invited(), who = invited() && (C.parseInvite(invited())?.u || invited().match(/&u=([a-z0-9_]+)/)?.[1]);
  const guest = btn(join ? 'Join as a guest' : link ? `Message ${who ? '@' + who : 'them'} as a guest` : 'Try it as a guest', async () => { guest.disabled = true; try { await startGuest(link); } catch (e) { guest.disabled = false; toast(e.message); } }, link ? 'primary' : '');
  card(h('h1', {}, join ? `You’re invited to ${join.name ? `“${join.name}”` : join.x ? 'a room' : 'a group'}` : link ? `${who ? '@' + who : 'Someone'} invited you to chat` : 'Connect without giving yourself away.'),
    join?.x && h('p', {}, join.x <= Date.now() ? 'This room has already ended.' : `This room ends ${ends(join.x)}, and its messages are then erased from everyone’s SendBloc.`), h('p', {}, link ? 'Your messages are end-to-end encrypted. You don’t need an account, a phone number or an email.' : 'Your wallet address is your identity. No phone number and no email.'),
    link && !(join?.x <= Date.now()) && [guest, h('hr'), h('p', { class: 'muted' }, 'Or use your own account:')],
    needsInstall && h('div', { class: 'note' }, h('strong', {}, 'Install it first. '), 'In Safari tap Share, then “Add to Home Screen”, and open SendBloc from there. The installed app keeps its own data, so create or open your wallet there.'),
    btn('Create a new wallet', createWallet, link ? '' : 'primary'), btn('I already have a wallet', restore), !link && guest);
}
const invited = () => invitedBy(location.hash);
// A guest is an ordinary identity made without showing the 12 words, so replies and encryption work as usual.
async function startGuest(link) { // link: a contact code, or a parsed group link
  const phrase = C.newPhrase();
  await saveVault('device', phrase); localStorage.guest = 1; localStorage.offered = 1;
  if (link) history.replaceState(history.state, '', location.pathname);
  await begin(phrase);
  await firstPicture({ g: 1 });
  if (!link) return;
  if (link.admin) { await go(await chat.joinGroup(link)); return; }
  toast('Finding them…');
  try { const a = await chat.resolve(link); await chat.addContact(a, ''); await go(a); toastEl.hidden = true; }
  catch (e) { openSheet(() => newChat(link)); toast(e.message); }
}
const isGuest = () => !!localStorage.guest && me === home; // others are never marked as guests
async function keepAccount() {
  localStorage.removeItem('guest'); navigator.storage?.persist?.();
  await chat.setProfile({ g: 0 }); closeSheet(); render(); toast('Account saved');
}
async function saveAccount() {
  if (!canQuick()) return saveWithWords();
  const phrase = await openVault();
  openSheet(() => ({ title: 'Save your account', body: [h('p', {}, `Use ${quickName} to log back in whenever you need to. Your chats stay as they are.`),
    btn(`Continue with ${quickName}`, async () => {
      try { await turnOnQuick(phrase); } catch (e) { toast(e.message); return; }
      openSheet(() => ({ title: 'Save your backup words', body: [h('p', {}, `You’ll log in with ${quickName}. If you ever lose access to that, these 12 words are the only other way in.`), form([phraseList(phrase), keptSafe()], 'Save account', async () => { chat.keepQuick(); await keepAccount(); })] }));
    }, 'primary'), btn('Use 12 words only', () => { localStorage.quickAsked = 1; saveWithWords(); }), h('p', { class: 'muted' }, quickNote)] }));
}
async function saveWithWords() {
  const phrase = await openVault(), words = phrase.split(' '), ask = [2, 6, 10];
  openSheet(() => ({ title: 'Save your account', body: [h('p', {}, 'Save these 12 words. They’re the only way to get your chats and identity back if this device or browser loses them.'),
    phraseList(phrase),
    btn('I saved them', () => openSheet(() => ({ title: 'Check your words', body: [form([
      ask.map(i => field(`Word ${i + 1}`, { name: 'w' + i, required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' })), howToOpen(),
    ], 'Save account', async f => {
      for (const i of ask) if (f.get('w' + i).trim().toLowerCase() !== words[i]) throw new Error(`Word ${i + 1} doesn't match.`);
      const [how, pw] = readHow(f);
      await saveVault(how, phrase, pw); if (how !== 'device') await unlocked.set(phrase);
      await keepAccount();
    }), btn('Show the words again', saveWithWords)] })), 'primary')] }));
}
// The website's download buttons open /app/#install. Browsers install the app themselves; there's no app store involved.
let installPrompt = null, onPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; onPrompt?.(); });
function installScreen() {
  const mobile = isApple || /Android/.test(navigator.userAgent), steps = list => h('ol', { class: 'steps' }, list.map(s => h('li', {}, s)));
  const skip = btn(mobile ? 'Use it in the browser instead' : 'Open SendBloc in this browser', () => { history.replaceState(history.state, '', location.pathname); restart(); });
  if (isApple) return card(h('h1', {}, 'Get SendBloc on your iPhone or iPad'), steps(['Open this page in Safari, if it isn’t already.', 'Tap the Share button. If you don’t see it, tap ⋯ first.', 'Tap “Add to Home Screen”, then “Add”.', 'Open SendBloc from your Home Screen.']),
    h('p', { class: 'muted' }, hasVault() ? 'The installed app starts empty. To use this account there, first save your 12 words, then choose “I already have a wallet”.' : 'Create your account in the installed app, because it doesn’t share data with Safari.'), skip);
  const place = h('div', { class: 'plain' }), manual = [h('p', {}, 'If there’s no Install button here:'), steps(['Open this page in Chrome.', 'Tap the ⋮ menu.', 'Tap “Install app” or “Add to Home screen”.', 'Open SendBloc from your home screen.'])];
  const done = () => place.replaceChildren(h('p', { role: 'status' }, 'SendBloc is installing. You can then open it from your home screen or app list.'));
  const offer = onPrompt = () => place.replaceChildren(btn('Install SendBloc', async () => {
    const p = installPrompt; if (!p) return;
    installPrompt = null; p.prompt();
    if ((await p.userChoice).outcome === 'accepted') done(); else place.replaceChildren(...manual);
  }, 'primary'));
  addEventListener('appinstalled', done);
  if (mobile) { place.append(...manual); card(h('h1', {}, 'Get SendBloc on Android'), place, skip); }
  else {
    const cv = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR code that opens the install page on your phone' }); QR.toCanvas(cv, `${SITE}/app/#install`, { width: 240, margin: 2 });
    card(h('h1', {}, 'Get SendBloc on your phone'), h('p', {}, 'Scan this with your iPhone or Android camera, then follow the steps on your phone.'), cv, h('hr'), h('p', { class: 'muted' }, 'Or use it on this computer:'), place, skip);
  }
  if (installPrompt) offer();
}
const phraseList = phrase => [h('ol', { class: 'phrase' }, phrase.split(' ').map(w => h('li', {}, w))), btn('Copy the 12 words', () => copy(phrase, '12 words')),
  h('p', { class: 'muted' }, 'Paste them somewhere safe, such as a password manager, or write them on paper. Never send them to anyone. Whoever has them can read your messages.')];
const keptSafe = () => h('label', { class: 'opt' }, h('input', { type: 'checkbox', name: 'safe', required: true }), h('span', {}, 'I’ve saved my 12 words somewhere safe'));
// Where passkeys work, that's how people get back in, and the words are only a backup.
function createWallet() {
  if (!canQuick()) return createWithWords();
  const err = h('p', { class: 'error', role: 'alert' });
  const go = btn(`Continue with ${quickName}`, async () => {
    err.textContent = ''; go.disabled = true;
    const phrase = C.newPhrase();
    try { await turnOnQuick(phrase); } catch (e) { err.textContent = e.message; go.disabled = false; return; }
    card(h('h1', {}, 'Save your backup words'), h('p', {}, `You’ll log in with ${quickName}. If you ever lose access to that, these 12 words are the only other way in.`), form([phraseList(phrase), keptSafe()], 'Finish', async () => { await finish(phrase, 'device'); await firstPicture(); }), btn('Back', async () => { await turnOffQuick(); welcome(); }));
  }, 'primary');
  card(h('h1', {}, 'Create a new wallet'), h('p', {}, `Use ${quickName} to log in, now and on your other devices. There’s no password to remember.`), go, err, btn('Use 12 words only', createWithWords), btn('Back', welcome), h('p', { class: 'muted' }, quickNote));
}
function createWithWords() {
  if (canQuick()) localStorage.quickAsked = 1; // they've just chosen
  const phrase = C.newPhrase();
  card(h('h1', {}, 'Save these 12 words'),
    h('p', {}, 'They are the only way to get your account back or use it on another device. Nobody, including SendBloc, can recover them for you.'),
    phraseList(phrase),
    btn('I saved them', () => confirmPhrase(phrase), 'primary'), btn('Back', welcome));
}
function confirmPhrase(phrase) {
  const words = phrase.split(' '), ask = [2, 6, 10];
  card(h('h1', {}, 'Check your words'), form([
    ask.map(i => field(`Word ${i + 1}`, { name: 'w' + i, required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' })), howToOpen(),
  ], 'Finish', async f => {
    for (const i of ask) if (f.get('w' + i).trim().toLowerCase() !== words[i]) throw new Error(`Word ${i + 1} doesn't match.`);
    await finish(phrase, ...readHow(f));
    await firstPicture();
  }), btn('Show the words again', () => createWalletAgain(phrase)));
}
function createWalletAgain(phrase) {
  card(h('h1', {}, 'Your 12 words'), phraseList(phrase), btn('Continue', () => confirmPhrase(phrase), 'primary'), btn('Back', welcome));
}
function restore() {
  const err = h('p', { class: 'error', role: 'alert' });
  const quick = btn(`Log in with ${quickName}`, async () => {
    err.textContent = ''; quick.disabled = true;
    try {
      const phrase = await quickLogin(async (box, check) => {
        const { found, online } = await findOnce(box, check);
        if (!found) throw new Error(online ? 'Your saved login wasn’t found. Use your 12 words instead.' : 'No connection. Try again in a moment.');
        return found;
      });
      await finish(phrase, 'device');
    } catch (e) { err.textContent = e.message; quick.disabled = false; }
  }, 'primary');
  const words = h('div', { class: 'plain', hidden: canQuick() }, h('p', {}, 'Enter the 12 words you saved when you created your wallet. Please don’t use the phrase of a wallet that holds money.'), form([
    field('Recovery phrase', { name: 'phrase', rows: 3, required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }), howToOpen(),
  ], 'Log in', async f => {
    if (!C.validPhrase(f.get('phrase'))) throw new Error('That phrase isn’t valid. Check the spelling and order.');
    forgetQuick(); // it may belong to another account
    await finish(C.cleanPhrase(f.get('phrase')), ...readHow(f));
  }));
  const show = btn('Use my 12 words', () => { show.hidden = true; words.hidden = false; words.querySelector('textarea').focus(); });
  card(h('h1', {}, 'Welcome back'), canQuick() && [quick, err, show], words, btn('Back', () => hasVault() ? lockScreen() : welcome()));
}
// New accounts start as Bloc, in a color that comes from their key so people are easier to tell apart.
// Not used when restoring: that would replace the picture the account already has.
async function firstPicture(more = {}, c = chat) {
  await c.setProfile({ ...more, b: 'Bloc/' + parseInt(c.me.pub.slice(-6), 16) % HUES.length });
}
const quickNote = 'This makes a passkey, which Apple, Google or your password manager can sync between your devices. Your 12 words are stored on the relays, encrypted so that only your passkey can open them. Anyone who can use your passkeys can log in as you.';
function quickSheet() {
  return { title: 'Log back in faster?', body: [h('p', {}, `Use ${quickName} to log in again, here or on your other devices, without typing your 12 words.`),
    btn('Turn on quick login', async () => {
      try {
        await turnOnQuick(vaultMode() === 'device' ? await openVault() : await unlocked.get());
        const saved = await chat.keepQuick(); closeSheet(); toast(saved ? 'Quick login is on' : 'Quick login will be ready once you’re connected');
      } catch (e) { toast(e.message); }
    }, 'primary'), btn('Not now', closeSheet),
    h('p', { class: 'muted' }, quickNote),
    h('p', { class: 'muted' }, 'Keep your 12 words too. You’ll need them if you lose the passkey.')] };
}
// Offered once.
function offerQuick() {
  if (!canQuick() || isGuest() || quickOn() || localStorage.quickAsked || sheet?.open) return;
  localStorage.quickAsked = 1; openSheet(quickSheet);
}
const quickSettings = () => canQuick() && !isGuest() && [h('h3', {}, 'Logging back in'), h('div', { class: 'line' }, h('span', { class: 'grow' }, quickOn() ? 'Quick login is on' : 'Quick login is off', h('small', {}, `Uses ${quickName}`)),
  quickOn() ? btn('Turn off', async () => { if (!await ask('Turn off quick login?', 'You’ll need your 12 words to log in again.', 'Turn off', 'danger')) return; const q = JSON.parse(localStorage.quick || 'null'); await turnOffQuick(); chat.dropQuick(q); openSheet(signIn); toast('Off. If your device still lists a SendBloc passkey, delete it there too.'); }) : btn('Turn on', () => openSheet(quickSheet)))];
async function finish(phrase, how, pw) {
  await saveVault(how, phrase, pw);
  localStorage.offered = 1;
  navigator.storage?.persist?.();
  await begin(phrase);
}
function lockScreen(problem = '') {
  const mode = vaultMode(), words = btn('Use my 12 words', restore);
  if (mode === 'password') return card(h('h1', {}, 'Welcome back'), form([
    field('Password', { name: 'pw', type: 'password', required: true, autocomplete: 'current-password', autofocus: true }),
  ], 'Unlock', async f => {
    const phrase = await openVault(f.get('pw'));
    await begin(phrase);
    // Offered once to people who set a password before there was a choice.
    if (!localStorage.offered && !sheet?.open) { localStorage.offered = 1; openSheet(() => changeOpening(phrase)); }
  }), words);
  const err = h('p', { class: 'error', role: 'alert' }, problem), open = async () => { err.textContent = ''; try { await begin(await openVault()); } catch (e) { err.textContent = e.message; } };
  card(h('h1', {}, 'Welcome back'), err, mode === 'passkey' && btn('Unlock', open, 'primary'), words);
  if (mode === 'passkey' && !sessionStorage.locked) open(); // some browsers need a tap first, so the button stays
  sessionStorage.removeItem('locked');
}
// With a phrase the owner has just proved themselves; otherwise the current method is checked first.
function changeOpening(phrase) {
  const mode = vaultMode();
  return { title: phrase ? 'Open SendBloc faster?' : 'Opening SendBloc', body: [form([
    !phrase && mode === 'password' && field('Current password', { name: 'old', type: 'password', required: true, autocomplete: 'current-password' }), howToOpen(phrase ? 'device' : mode),
  ], 'Save', async f => {
    const [how, pw] = readHow(f), p = phrase || await openVault(f.get('old'));
    await saveVault(how, p, pw);
    if (how === 'device') await unlocked.clear(); else await unlocked.set(p);
    closeSheet(); toast('Saved');
  }), phrase && btn('Keep using my password', closeSheet)] };
}

// Two windows writing the same history would conflict, so one window is active at a time.
function claimWindow() {
  return new Promise(ok => navigator.locks.request('sendbloc', { steal: true }, () => { ok(); return new Promise(() => {}); }).catch(() => {
    closeSheet(); sheet?.remove(); dropVoice(); closeMedia(); for (const s of sessions.values()) { s.calls.clear(); s.chat.stop(); } ids?.stop(); chat = me = null;
    card(h('h1', {}, 'SendBloc is open in another window'), btn('Use it here', () => restart(), 'primary'));
  }));
}
// Unsent text is kept with the chats, encrypted the same way, except for secret chats.
// The box is also where a message is edited. What was in it before comes back afterwards.
const editing = () => focusOn?.kind === 'edit';
const startEdit = m => { endEdit(); focusOn = { kind: 'edit', m, was: drafts[m.conv] || '' }; drafts[m.conv] = m.text; };
const endEdit = () => { if (editing()) { drafts[focusOn.m.conv] = focusOn.was; keepDrafts(me); } focusOn = null; };
const keepDrafts = s => { clearTimeout(s.keeping); s.keeping = setTimeout(() => { if (!s.chat.stopped) s.chat.db.put('drafts', Object.fromEntries(Object.entries({ ...s.drafts, ...(me === s && editing() && { [focusOn.m.conv]: focusOn.was }) }).filter(([id, t]) => t && !isSecret(id) && s.chat.convs[id]))).catch(() => {}); }, 400); };
async function begin(phrase) {
  await claimWindow();
  if (vaultMode() !== 'device') await unlocked.set(phrase);
  home = me = session('main', null, phrase); chat = home.chat; calls = home.calls; drafts = home.drafts;
  chat.onWakeLeak = () => alertsWhenClosed(true).catch(() => {});
  ids = new Identities(chat, phrase, { run: startSide, ended: endSide, change: () => { if (sheet?.open && sheet.build === identities) openSheet(identities); render(); } });
  readySound();
  await chat.start(); Object.assign(drafts, chat.drafts);
  render(); followLink(); if (showPay) { pays.open(showPay); showPay = null; } pays.resume(chat); checkClock(); checkWake().catch(() => {}); ids.start().catch(() => toast('Your other identities couldn’t be opened. Reopen SendBloc to try again.'));
  if (localStorage.offered) offerQuick();
}
async function lock() { dropVoice(); closeMedia(); for (const s of sessions.values()) await s.calls.leave(); ids.stop(); home.chat.stop(); await unlocked.clear(); sessionStorage.locked = 1; restart(); }

// Identities
function session(key, item, phrase) {
  const s = { key, item, drafts: {} }, away = () => document.hidden || !document.hasFocus(), named = () => localStorage.alertNames === 'on';
  const c = s.chat = new Chat(phrase, renderSoon, !!item); c.covered = !!item; c.onMoved = (m, n) => { if (me === s) showMoved(m, n); };
  c.onFull = () => toast('This device is out of space, so new messages can’t be kept. Free some up soon and reopen SendBloc, and it will collect them again.');
  c.onNew = conv => onNew(s, conv); c.onRoomEnd = (name, conv) => { if (me === s && view === conv) { dropVoice(); closeMedia(); closeSheet(); focusOn = null; } delete s.drafts[conv]; toast(`The room “${name}” has ended and was erased from this device`); };
  c.drops.onChange = () => { if (me === s && sheet?.open && sheet.build.drops) openSheet(sheet.build); }; c.drops.onMoved = (d, n) => { if (me === s) drops.moved(d, n); }; c.drops.onGot = d => { if (!away()) toast(`“${d.n}” was downloaded`); };
  c.onRemind = (conv, n) => { once(n.id); if (!away()) toast(noticeText(n.notice)); else alertNow(key + '|' + conv, 'Event coming up' + (named() && conv !== c.me.pub ? ' in ' + as(s, () => convName(conv)) : '')); };
  s.calls = new Calls(c, { say: toast, room: () => render(), change: () => { if (me === s) renderCall(); else if (s.calls.cur) setTimeout(() => ringOn(s)); },
    missed: p => { if (away()) alertNow(key + '|' + p, 'Missed call' + as(s, () => alertName(p))); } });
  sessions.set(key, s); return s;
}
// A call for another identity brings that one to the screen, unless we're already in a call.
function ringOn(s) { if (me === s || !s.calls.cur) return; if (calls.cur) s.calls.hangUp(); else { show1(s); renderCall(); } }
async function startSide(item, phrase) { const s = session(item.id, item, phrase); await s.chat.start(); Object.assign(s.drafts, s.chat.drafts); pays.resume(s.chat); return s.chat; }
async function endSide(item) {
  const s = sessions.get(item.id); if (!s) return;
  if (me === s) { await s.calls.leave(); s.calls.clear(); show1(home); renderCall(); } else s.calls.clear();
  await s.chat.drops.endAll().catch(() => {}); sessions.delete(item.id); if (item.kind === 'temporary') toast(`“${item.name}” has ended and was erased from this device`);
}
function show1(s) {
  dropVoice(); closeMedia(); closeSheet(); endEdit();
  me.chat.openConv(null); me.chat.covered = true;
  me = s; chat = s.chat; calls = s.calls; drafts = s.drafts; chat.covered = false; view = null; finding = ''; focusOn = null; tab = 'chats'; render();
}
function useIdentity(s) { if (me !== s && calls.cur) return toast('End the call first.'); if (me !== s) show1(s); else closeSheet(); }
const unreadOf = c => Object.values(c.convs).reduce((n, x) => n + (x.state === 'blocked' ? 0 : x.unread), 0);
const ends = t => { const d = new Date(t), soon = t - Date.now() < 7 * 86400000; return d.toLocaleString([], { ...(new Date().toDateString() !== d.toDateString() && (soon ? { weekday: 'short' } : { month: 'short', day: 'numeric' })), hour: 'numeric', minute: '2-digit' }); };
const kindOf = s => s === home ? 'Your main account' : s.item.kind === 'alias' ? 'Alias' : 'Temporary · ends ' + ends(s.item.until);
function identities() {
  const row = s => h('button', { type: 'button', class: 'conv who-row' + (s === me ? ' on' : ''), 'aria-current': s === me ? 'true' : null, onclick: () => useIdentity(s) }, as(s, () => avatar(chat.me.pub)),
    h('span', { class: 'conv-main' }, h('b', {}, labelOf(s)), h('span', { class: 'conv-last' }, [as(s, () => handle(chat.me.pub)), kindOf(s)].filter(Boolean).join(' · '))), s !== me && unreadOf(s.chat) > 0 && h('span', { class: 'count', 'aria-label': unreadOf(s.chat) + ' unread' }, String(unreadOf(s.chat))), s === me && drawn(ICONS.tick, 22));
  const full = ids.live.length >= MOST;
  return { title: 'Your identities', body: [h('div', { class: 'who-list' }, [...sessions.values()].map(row)),
    full ? h('p', { class: 'muted' }, `You have ${MOST}, which is the most you can have besides your main one.`) : [btn('New alias', () => openSheet(() => newIdentity(false)), 'primary'), btn('New temporary identity', () => openSheet(() => newIdentity(true)))],
    h('p', { class: 'muted' }, 'Each one has its own address, code, contacts and chats, and all of them receive messages while SendBloc is open. People you talk to as one aren’t told about the others.')] };
}
function newIdentity(short) {
  return { title: short ? 'New temporary identity' : 'New alias', body: [h('p', {}, short ? 'For a sale, a trip or someone you’ve just met. When its time is up, its keys and chats are erased from this device and nobody can bring them back, not even you.' : 'For work, dating, shopping or anything you’d like to keep apart. It’s protected by the 12 words you already have.'),
    form([field('Name', { name: 'n', required: true, maxlength: 30, autocomplete: 'off', placeholder: short ? 'Selling my bike' : 'Work' }, 'Only you see this.'),
      short && h('fieldset', { class: 'plain' }, h('legend', {}, 'Ends after'), h('div', { class: 'pair chips lasts' }, LASTS.map(([name, ms], i) => h('label', {}, h('input', { type: 'radio', name: 'l', value: ms, checked: i === 1 }), h('span', {}, name))))),
    ], short ? 'Create temporary identity' : 'Create alias', async f => {
      const i = await ids.add(f.get('n'), short ? +f.get('l') : 0), s = sessions.get(i.id);
      await firstPicture(short ? { x: i.until } : {}, s.chat); useIdentity(s);
    }),
    h('p', { class: 'muted' }, short ? 'People you write to see that it’s temporary and when it ends. They keep their copies of your messages. If SendBloc is closed at that moment, it’s erased the next time you open it.' : 'Your other devices get it automatically. If you lose this one, log in with your 12 words within three weeks and your aliases come back too. After that you’d need a backup of your main account.'),
    h('p', { class: 'muted' }, 'It hides who you are from the people you write to, not your connection: relays could notice that your identities share an IP address, and people you call can see it. Alerts for a closed app cover only your main account.')] };
}
async function deleteIdentity(s) {
  if (!await (s.item.kind === 'alias' ? ask(`Delete “${s.item.name}”?`, 'It and its chats will be deleted from all your devices. This can’t be undone.', 'Delete', 'danger') : ask(`End “${s.item.name}” now?`, 'Its chats will be erased. This can’t be undone.', 'End now', 'danger'))) return;
  try { await ids.remove(s.item); toast(s.item.kind === 'alias' ? 'Alias deleted' : 'Ended and erased'); } catch (e) { toast(e.message); }
}

// Main screen
const sideAt = {}; // how far down each tab has been scrolled
let tab = 'chats', shownSide = ''; // what the side shows: chats, calendar or plans
const plans = makePlans({ h, btn, icon, drawn, get ICONS() { return ICONS; }, get chat() { return chat; }, openSheet: b => openSheet(b), closeSheet: () => closeSheet(), ask, toast, personName, convName, form, field, saveAs, go, render, avatar, get pays() { return pays; } });
const pays = makePay({ h, btn, drawn, get ICONS() { return ICONS; }, get chat() { return chat; }, openSheet: b => openSheet(b), closeSheet: () => closeSheet(), ask, toast, personName, form, copy, SITE, avatar, scan: () => scan(), qr: (cv, t) => QR.toCanvas(cv, t, { width: 240, margin: 2 }), cell: (...x) => cell(...x), goPay: () => { closeSheet(); go(null); tab = 'pay'; render(); }, render: () => render(), settled: (c, d, p) => plans.settled(c, d, p), owed: (c, d) => plans.owed(c, d), signIn: () => signIn(),
  account: () => me !== home ? 'Real payments work only in your main account. Switch to it first.' : isGuest() ? 'Save your account first. A guest’s money would be lost with the browser’s data.' : '' });
const drops = makeDrops({ h, btn, drawn, get ICONS() { return ICONS; }, get chat() { return chat; }, openSheet: b => openSheet(b), ask, toast, form, field, saveAs, copy, ends, SITE, until: () => me.item?.until });
// Someone opened a link to a file. It has connections of its own, so nothing ties it to an account on this device.
function openDrop(link, asSheet) {
  const pool = new Pool();
  if (asSheet) { openSheet(() => ({ title: 'Someone sent you a file', body: [drops.receive(pool, link, closeSheet)] })); sheet.addEventListener('close', () => pool.close()); return; }
  card(h('h1', {}, 'Someone sent you a file'), h('p', {}, 'It’s end-to-end encrypted and opens only with your link. You don’t need an account.'), drops.receive(pool, link, () => { history.replaceState(history.state, '', location.pathname); restart(); }));
}
// Many things can change at once, as when a lot of messages arrive. The screen follows once per frame.
let due = false; const renderSoon = () => { if (due) return; due = true; const go = () => { if (due) render(); }; requestAnimationFrame(go); setTimeout(go, 100); };
// A long chat shows its latest messages, and earlier ones as you scroll up to them.
const LATEST = 100; let firstAt = 0, holdFirst = false;
function reveal(i) { firstAt = Math.max(0, Math.min(firstAt, i)); holdFirst = true; try { render(); } finally { holdFirst = false; } }
function earlier(l) { if (l.scrollTop > 500 || !firstAt || !l.clientHeight) return; const h1 = l.scrollHeight, t = l.scrollTop; reveal(firstAt - LATEST); l.scrollTop = t + l.scrollHeight - h1; }
let wrongBy = 0; // how far this device's clock is off, if it's enough to matter
async function checkClock() {
  if (isExtension) return;
  try { const r = await fetch('sw.js', { method: 'HEAD', cache: 'no-store' }), d = Date.parse(r.headers.get('date')); // the time now, even for a file the host has had saved for a while, so its Age isn't added
    if (!d) return; const off = Date.now() - d; wrongBy = Math.abs(off) > 600000 ? off : 0; renderSoon(); } catch {}
}
let drafts = {}, finding = '', focusOn = null; // the message being replied to or edited
function render() {
  due = false; if (!chat) return; settle();
  calls?.check();
  if (view && !chat.convs[view]) view = null;
  if (tab === 'pay' && !pays.real()) tab = 'chats';
  const at = document.activeElement, held = !sheet?.open && at?.dataset?.focus, focused = ['text', 'find'].includes(at?.id) && at.id, sel = focused && [at.selectionStart, at.selectionEnd], side = me.key + tab;
  const list = document.querySelector('.messages'), top = list && list.dataset.conv === view && list.scrollHeight - list.scrollTop - list.clientHeight > 80 ? list.scrollTop : null; if (top !== null) holdFirst ||= 'scrolled';
  const next = h('div', { class: 'shell' + (view ? ' in-chat' : '') }, sidebar(side), view ? conversation() : h('main', { class: 'empty' }, h('div', {}, h('img', { src: 'icon-192.png', alt: '', width: 72, height: 72 }), h('h2', {}, 'Your messages'), h('p', {}, 'Choose a conversation or start a new one.'))));
  if (holdFirst === 'scrolled') holdFirst = false;
  const now = root.firstElementChild; if (now?._on && now.classList.contains('shell')) update(now, next); else show(next);
  const list1 = document.querySelector('.convs'), here = list1.clientHeight > 0 && side; if (here && here !== shownSide) list1.scrollTop = sideAt[side] || 0; shownSide = here;
  if (rec && !document.querySelector('.recording')) dropVoice(); // the chat has ended, or can't be written in any more
  const msgs = document.querySelector('.messages');
  if (msgs && top === null) msgs.scrollTop = msgs.scrollHeight;
  const box = document.getElementById('text');
  if (box) grow(box);
  const back = focused && document.getElementById(focused); if (back && back !== document.activeElement) { back.focus(); back.setSelectionRange(...sel); }
  if (msgs) { jumpable(); nearby(); }
  if (held && document.activeElement !== at) document.querySelector(`[data-focus="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
  if (sheet?.open && sheet.build.live && sheet.rev !== chat.boards.rev) openSheet(sheet.build);
  const unread = [...sessions.values()].reduce((n, s) => n + unreadOf(s.chat), 0);
  document.title = (unread ? `(${unread}) ` : '') + 'SendBloc';
  if (navigator.setAppBadge) (unread ? navigator.setAppBadge(unread) : navigator.clearAppBadge()).catch(() => {});
}
// A New Year greeting from December 31 to January 4, by this device's calendar, until it's closed. Nothing is sent to anyone.
const newYear = () => { const d = new Date(), y = d.getMonth() === 11 && d.getDate() === 31 ? d.getFullYear() + 1 : d.getMonth() === 0 && d.getDate() < 5 ? d.getFullYear() : 0; return y && localStorage.greeted !== String(y) ? y : 0; };
const TITLES = { pay: 'SendBloc Pay', chats: 'Chats', calendar: 'Calendar', plans: 'Plans', settings: 'Settings' };
function sidebar(side) {
  const last = id => chat.msgs[id]?.at(-1), when = id => last(id)?.ts || chat.convs[id].at || 0;
  const ids = Object.keys(chat.convs).filter(i => !['blocked', 'opening'].includes(chat.convs[i].state) && !(chat.convs[i].state === 'left' && !chat.msgs[i]?.length)).sort((a, b) => when(b) - when(a));
  const words = finding.trim().toLowerCase(), found = words ? ids.filter(i => convName(i).toLowerCase().includes(words) || chat.msgs[i]?.some(m => textOf(m).toLowerCase().includes(words))) : ids;
  const row = id => { const c = chat.convs[id], m = last(id); return h('button', { type: 'button', 'data-key': id, class: 'conv' + (id === view ? ' on' : '') + (c.unread ? ' new' : ''), onclick: () => go(id) }, avatar(id),
    h('span', { class: 'conv-main' }, h('span', { class: 'conv-top' }, h('b', {}, convName(id)), chat.roomEnd(id) > 0 && h('span', { class: 'timed', role: 'img', 'aria-label': 'Room' }, drawn(ICONS.timer, 15)), m && h('time', {}, time(m.ts))),
      h('span', { class: 'conv-last' }, isSecret(id) && c.state === 'request' ? 'Wants to start a secret chat' : isSecret(id) && !m ? { asking: 'Waiting for them to accept', ended: 'Secret chat ended' }[c.state] || 'Secret chat' : c.state === 'request' ? 'Message request' : c.state === 'joining' ? 'Waiting to join' : m?.notice ? noticeText(m.notice) : m?.deleted ? deletedText(m) : m ? (m.from === chat.me.pub ? 'You: ' : '') + textOf(m) : 'No messages yet')),
    c.unread > 0 && h('span', { class: 'count', 'aria-label': c.unread + ' unread' }, String(c.unread))); };
  const onscroll = e => { if (e.target.clientHeight && e.target === e.currentTarget) sideAt[side] = e.target.scrollTop; };
  return h('aside', { class: 'side' + (tab === 'chats' ? '' : ' grouped') + (tab === 'pay' ? ' paying' : '') },
    h('header', {}, h('div', { class: 'grow' }, me !== home && h('strong', {}, labelOf(me)), me !== home && h('small', {}, kindOf(me)), h('h1', {}, tab === 'pay' && h('img', { src: 'icon-192.png', alt: '', width: 34, height: 34 }), TITLES[tab])),
      tab === 'pay' && icon('Scan', drawn(ICONS.scan), () => scan()),
      tab === 'chats' && icon('My QR code', drawn(ICONS.qr), () => openSheet(share)),
      tab === 'chats' ? icon('New conversation', drawn(ICONS.plus), () => openSheet(() => newChat())) : tab === 'calendar' ? icon('New event', drawn(ICONS.plus), () => plans.newEvent()) : tab === 'plans' && icon('New plan', drawn(ICONS.plus), () => plans.newPlan()),
      h('span', { class: 'swap' }, h('button', { type: 'button', class: 'face', 'aria-label': 'Switch identity', title: 'Switch identity', onclick: () => openSheet(identities) }, avatar(chat.me.pub)), [...sessions.values()].some(s => s !== me && unreadOf(s.chat)) && h('i', { role: 'img', 'aria-label': 'New messages for another identity' }))),
    tab !== 'chats' && h('div', { class: 'convs', 'data-key': side, onscroll }, tab === 'calendar' ? plans.calendarTab() : tab === 'plans' ? plans.plansTab() : tab === 'pay' ? pays.tab() : settingsTab()),
    ...(tab !== 'chats' ? [] : [newYear() > 0 && h('div', { class: 'guest cheer', role: 'note', 'aria-label': 'New Year greeting' }, h('span', { class: 'grow' }, h('b', {}, '🎉 Happy New Year from SendBloc!'), `Thank you for being here. Wishing you a safe, happy and private ${newYear()}.`), icon('Hide greeting', drawn(ICONS.close, 18), () => { localStorage.greeted = newYear(); render(); })),
    isGuest() && h('div', { class: 'guest' }, h('span', { class: 'grow' }, h('b', {}, 'You’re a guest'), 'Your chats are only in this browser. Save your account so you don’t lose them.'), btn('Save account', saveAccount)),
    me === home && canAlert && !isExtension && ids.length > 0 && (canPush ? !chat.waker && Notification.permission !== 'denied' && !localStorage.closedAsked && (Notification.permission === 'default' || alertsOn()) : Notification.permission === 'default' && !localStorage.alertsAsked) && h('div', { class: 'guest' }, h('span', { class: 'grow' }, canPush ? 'Get alerts for messages and calls, even when SendBloc is closed? Your browser’s maker can see that an alert was sent, but not what it’s about.' : 'Get an alert when a message arrives?'),
      btn('Turn on', async () => {
        localStorage.alertsAsked = localStorage.closedAsked = 1; render(); // answered, so it goes away now: some browsers take long, or can't do it
        let on = false, closed = canPush; try { on = await turnOnAlerts(); if (on && canPush) await alertsWhenClosed(true); } catch { closed = false; }
        render(); toast(!on ? 'Alerts are off. You can change this in Settings.' : closed || !canPush ? 'Alerts are on' : 'Alerts are on while SendBloc is open. This browser couldn’t turn them on for when it’s closed.');
      }), btn('Not now', () => { localStorage.alertsAsked = localStorage.closedAsked = 1; render(); })),
    newer && h('div', { class: 'guest', role: 'status' }, h('span', { class: 'grow' }, 'A new version of SendBloc is ready.'), btn('Update', () => updateNow())),
    !chat.online && h('p', { class: 'offline', role: 'status' }, 'Connecting to the relay network…'),
    wrongBy !== 0 && h('p', { class: 'offline', role: 'status' }, `This device’s clock is ${Math.abs(wrongBy) < 5400000 ? Math.round(Math.abs(wrongBy) / 60000) + ' minutes' : Math.round(Math.abs(wrongBy) / 3600000) + ' hours'} ${wrongBy > 0 ? 'fast' : 'slow'}, so messages and plans can appear in the wrong order. Set it to automatic in your device’s settings.`),
    ids.length > 0 && h('label', { class: 'find' }, drawn(ICONS.search, 18), h('input', { id: 'find', type: 'search', placeholder: 'Search', 'aria-label': 'Search conversations', autocomplete: 'off', value: finding, oninput: e => { finding = e.target.value; render(); } })),
    h('div', { class: 'convs', 'data-key': side, onscroll }, ids.length ? found.length ? found.map(row) : h('p', { class: 'first muted' }, 'Nothing found.') : h('div', { class: 'first' }, h('h2', {}, 'No chats yet'), h('p', { class: 'muted' }, 'Share your code with someone, or add theirs.'), btn('Share my code', () => openSheet(share), 'primary'), btn('Add someone', () => openSheet(() => newChat()))))]),
    tabs());
}
function tabs() {
  const unread = unreadOf(chat);
  const one = (id, name, path) => h('button', { type: 'button', 'aria-label': name, 'aria-current': tab === id ? 'page' : null, onclick: () => { tab = id; render(); } }, drawn(path, 24), h('span', {}, name), id === 'chats' && tab !== id && unread > 0 && h('i', { class: 'count' }, String(unread)));
  return h('nav', { class: 'tabs', 'aria-label': 'Main' }, one('chats', 'Chats', ICONS.chats), pays.real() && one('pay', 'Pay', ICONS.money), one('calendar', 'Calendar', ICONS.calendar), one('plans', 'Plans', ICONS.list), one('settings', 'Settings', ICONS.gear));
}
// Show the new chat before saving, so nothing typed can go to the previous one.
async function go(id) {
  if (id !== view) { dropVoice(); closeMedia(); endEdit(); }
  view = id; const saved = chat.openConv(id); render();
  if (chat.receipts && !localStorage.told && chat.convs[id]?.state === 'ok' && chat.msgs[id]?.some(m => C.isPub(m.from) && m.from !== chat.me.pub)) { localStorage.told = 1; toast('People can see when you’ve read their messages. You can turn this off in Settings.'); }
  if (id && matchMedia('(hover:hover)').matches) document.getElementById('text')?.focus(); await saved; }
const grow = b => { b.style.height = 'auto'; b.style.height = Math.min(b.scrollHeight + 2, 140) + 'px'; };
const deletedText = m => m.from === chat.me.pub ? 'You deleted a message' : `${m.conv.startsWith('g:') ? personName(m.from) + ' deleted a message' : 'This message was deleted'}`;
const reactWith = (m, e, words) => h('button', { type: 'button', 'aria-label': 'React with ' + e, title: words, 'data-words': words, 'aria-pressed': String(m.rx?.[chat.me.pub]?.e === e), onclick: () => { closeSheet(); chat.react(m, e); } }, e);
function reactRow(m) { // the quick ones, with yours among them so that it can be taken back
  const mine = m.rx?.[chat.me.pub]?.e, row = mine && !QUICK.includes(mine) ? [...QUICK.slice(0, -1), mine] : QUICK;
  return h('div', { class: 'reacts', role: 'group', 'aria-label': 'React' }, row.map(e => reactWith(m, e)), h('button', { type: 'button', class: 'others', 'aria-label': 'More reactions', title: 'More reactions', onclick: () => openSheet(() => allReactions(m)) }, drawn(ICONS.plus, 22)));
}
function allReactions(m) {
  const me1 = chat.me.pub, used = Object.values(chat.msgs).flat().map(x => x.rx?.[me1]).filter(r => r?.e).sort((a, b) => b.t - a.t).map(r => r.e), recent = [...new Set(used)].slice(0, 8), names = new Map(EMOJI.flatMap(x => x[1]));
  const group = (title, list) => h('section', { class: 'emoji' }, h('h3', {}, title), h('div', { class: 'reacts', role: 'group', 'aria-label': title }, list.map(([e, words]) => reactWith(m, e, words))));
  const all = [recent.length > 0 && group('Used recently', recent.map(e => [e, names.get(e) || ''])), ...EMOJI.map(x => group(...x))].filter(Boolean), none = h('p', { class: 'muted', role: 'status' }, '');
  const find = e => {
    const q = e.target.value.trim().toLowerCase(); let n = 0;
    all.forEach((s, i) => { const twice = q && recent.length > 0 && !i; let some = 0; for (const b of s.querySelectorAll('button')) { b.hidden = twice || !(b.dataset.words + ' ' + b.textContent).includes(q); if (!b.hidden) some++; } s.hidden = !some; n += some; });
    none.textContent = n ? '' : 'Nothing found. Try another word.';
  };
  return { title: 'React', body: [h('label', { class: 'find' }, drawn(ICONS.search, 18), h('input', { type: 'search', placeholder: 'Search, such as “happy” or “pizza”', 'aria-label': 'Search reactions', autocomplete: 'off', oninput: find })), none, all] };
}
function messageMenu(m) {
  const group = m.conv.startsWith('g:'), all = chat.canDeleteForAll(m);
  const act = (f, done) => async () => { closeSheet(); await f.call(chat, m); toast(done); };
  const can = chat.canChange(m), box = () => document.getElementById('text')?.focus();
  return { title: 'Message options', body: [can && reactRow(m),
    h('p', { class: 'quote' }, m.file ? textOf(m) : m.text.length > 200 ? m.text.slice(0, 200) + '…' : m.text), cells(can && cell(ICONS.reply, 'blue', 'Reply', () => { endEdit(); focusOn = { kind: 'reply', m }; closeSheet(); render(); box(); }, '', 'plain'), chat.canEdit(m) && cell(ICONS.pen, 'gray', 'Edit', () => { startEdit(m); closeSheet(); render(); box(); }, '', 'plain'),
    m.file ? chat.convs[m.conv].state !== 'request' && cell(ICONS.save, 'green', 'Save to this device', () => { closeSheet(); saveFile(m); }, '', 'plain') : cell(ICONS.file, 'gray', 'Copy text', () => copy(m.text, 'Message'), '', 'plain')),
    cells(all && cell(null, '', group ? 'Delete for everyone' : 'Delete for both of you', act(chat.deleteForAll, 'Deleted for ' + (group ? 'everyone' : 'both of you')), '', 'danger'), cell(null, '', 'Delete for me', act(chat.deleteForMe, 'Deleted for you'), '', 'danger')),
    h('p', { class: 'muted' }, all ? `It disappears from ${group ? 'the others’ apps' : 'their app'} the next time SendBloc connects there. They may already have read or copied it.` : m.from === chat.me.pub ? 'You can no longer delete this for others.' : 'Only the person who sent a message can delete it for others.')] };
}
function receipt(m) {
  const { n, of } = chat.receipts ? chat.readBy(m) : { n: 0 };
  return !n ? 'Sent' : of === 1 ? 'Read' : n === of ? 'Read by everyone' : `Read by ${n}`;
}
const kindName = id => chat.roomEnd(id) ? 'room' : 'group'; // what to call it
const people = c => c.members.filter(p => !c.gone?.includes(p)).length;
function noticeText({ kind, who, name, r, sec, v, d, h: at }) {
  if (kind === 'remind') return `Reminder: ${name}, ${plans.when({ d, h: at })}`;
  if (kind === 'call') return { ok: (v ? 'Video' : 'Voice') + ' call · ' + clock(sec), missed: v ? 'Missed video call' : 'Missed call',  no: 'Call not answered', declined: 'You declined a call', failed: 'Call didn’t connect' }[r] || 'Call';
  const me = chat.me.pub, names = who.map(p => p === me ? 'You' : personName(p)).join(', '), was = who.length > 1 || who[0] === me ? 'were' : 'was';
  return { add: `${names} joined`, remove: `${names} ${was} removed`, leave: `${names} left`, name: `It’s now called “${name}”`, handle: `@${name} changed their username${handle(who[0]) ? ' to ' + handle(who[0]) : ''}`, admin: who[0] === me ? 'You’re now the admin' : `${names} is now the admin` }[kind] || '';
}
const clock = s => (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0');
const PHONE = 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z', CAMERA = 'M4 6h10a2 2 0 0 1 2 2v2.2l4.4-2.9a.7.7 0 0 1 1.1.6v8.2a.7.7 0 0 1-1.1.6L16 13.800V16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z';
// Drawn by hand on a 24 by 24 grid
const ICONS = { scan: 'M3 3h6v2H5v4H3zm12 0h6v6h-2V5h-4zM3 15h2v4h4v2H3zm16 0h2v6h-6v-2h4zM7 11h10v2H7z', people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0-6a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm0 8c-3.300 0-7 1.600-7 4.500V20h14v-2.500C16 14.600 12.300 13 9 13zm-5 5v-.5C4 16.300 6.500 15 9 15s5 1.300 5 2.500v.5zM16 11a4 4 0 0 0 0-8l-1 .1a6 6 0 0 1 0 7.800zm1.600 2.300A5.800 5.800 0 0 1 18 17.500V20h4v-2.500c0-2.100-2-3.500-4.400-4.200z', plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z', back: 'M15.4 5.4 14 4l-8 8 8 8 1.400-1.400L8.800 12z', close: 'M6.400 5 5 6.400 10.600 12 5 17.600 6.400 19 12 13.400 17.600 19 19 17.600 13.400 12 19 6.400 17.600 5 12 10.600z', dots: 'M6 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  next: 'M9.300 6.200 8 7.500l4.500 4.500L8 16.500l1.300 1.300 5.800-5.800z', bell: 'M12 22a2.200 2.200 0 0 0 2.200-2H9.800A2.200 2.200 0 0 0 12 22zm6-6v-5a6 6 0 0 0-4.500-5.800V4.500a1.500 1.500 0 0 0-3 0v.7A6 6 0 0 0 6 11v5l-2 2v1h16v-1z', key: 'M14 3a7 7 0 0 0-6.700 9L3 16.300V21h4.700v-2.300H10v-2.300l1.600-1.600A7 7 0 1 0 14 3zm2.500 6.300a1.800 1.800 0 1 1 0-3.600 1.800 1.800 0 0 1 0 3.600z', hand: 'M12 2 4 5v6c0 5.100 3.400 9.700 8 11 4.600-1.300 8-5.900 8-11V5zm-1.200 14L7 12.200l1.400-1.400 2.400 2.400 4.800-4.800L17 9.800z', half: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2v14a7 7 0 0 1 0-14z', save: 'M5 20h14v-2H5zM19 9h-4V3H9v6H5l7 7z', phone2: 'M16 1H8a2 2 0 0 0-2 2v18a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2zm0 17H8V5h8z', globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7 9h-3a16 16 0 0 0-1.300-6A8 8 0 0 1 19 11zm-7-7c.8 1.200 1.700 3.500 2 7h-4c.3-3.500 1.200-5.800 2-7zM9.300 5A16 16 0 0 0 8 11H5a8 8 0 0 1 4.300-6zM5 13h3a16 16 0 0 0 1.300 6A8 8 0 0 1 5 13zm7 7c-.8-1.200-1.700-3.500-2-7h4c-.3 3.500-1.200 5.800-2 7zm2.700-1a16 16 0 0 0 1.300-6h3a8 8 0 0 1-4.300 6z', info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2zm0-8h-2V7h2z', link: 'M4 12a3 3 0 0 1 3-3h4V7H7a5 5 0 0 0 0 10h4v-2H7a3 3 0 0 1-3-3zm4 1h8v-2H8zm9-6h-4v2h4a3 3 0 0 1 0 6h-4v2h4a5 5 0 0 0 0-10z', groups: 'M12 12a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zm0 2c-3 0-6 1.500-6 4v1h12v-1c0-2.500-3-4-6-4zM5 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zm14 0a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM5 13.500c-2.200 0-4 1-4 2.700V17h3.500c.3-1.300 1.200-2.400 2.500-3.200a7 7 0 0 0-2-.3zm14 0a7 7 0 0 0-2 .3c1.300.8 2.200 1.900 2.500 3.200H23v-.8c0-1.700-1.800-2.700-4-2.700z',
  down: 'M12 16.500 5 9.500l1.400-1.400 5.600 5.600 5.600-5.600L19 9.500z', send: 'M3.400 20.400 21.500 12 3.400 3.600 3.400 10.200 15 12 3.400 13.800z', search: 'M10 4a6 6 0 1 0 3.700 10.700l4.800 4.800 1.400-1.400-4.800-4.800A6 6 0 0 0 10 4zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  lock: 'M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 0 1 6 0v3z', timer: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm-1 2v5.400l3.800 2.300 1-1.600-2.800-1.700V7z',
  qr: 'M4 4h7v7H4zm2 2v3h3V6zm7-2h7v7h-7zm2 2v3h3V6zM4 13h7v7H4zm2 2v3h3v-3zm7-2h3v3h-3zm4 0h3v3h-3zm-4 4h3v3h-3zm4 0h3v3h-3z',
  gear: 'M10.300 2h3.400l.5 2.700 1.700.7 2.300-1.500 2.400 2.400-1.500 2.300.7 1.700 2.700.5v3.400l-2.700.5-.7 1.700 1.500 2.300-2.400 2.400-2.300-1.500-1.700.7-.5 2.700h-3.400l-.5-2.700-1.700-.7-2.300 1.500-2.400-2.400 1.500-2.300-.7-1.700L1.500 14.200v-3.400l2.700-.5.7-1.700-1.500-2.300 2.400-2.400 2.300 1.500 1.700-.7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  clip: 'M16.500 6v11.500a4 4 0 0 1-8 0V5a2.500 2.500 0 0 1 5 0v10.500a1 1 0 0 1-2 0V6H10v9.500a2.500 2.500 0 0 0 5 0V5a4 4 0 0 0-8 0v12.500a5.500 5.500 0 0 0 11 0V6z', mic: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.900V21h2v-3.100A7 7 0 0 0 19 11z',
  play: 'M8 5v14l11-7z', pause: 'M7 5h3.500v14H7zm6.500 0H17v14h-3.500z', bin: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.500l-1-1h-5l-1 1H5v2h14z', file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm-1 7V3.500L18.500 9z',
  reply: 'M10 9V5l-7 7 7 7v-4.100c5 0 8.500 1.600 11 5.100-1-5-4-10-11-11z', pen: 'M3 17.250V21h3.750L17.810 9.940l-3.750-3.750zM20.710 7.040a1 1 0 0 0 0-1.410l-2.340-2.340a1 1 0 0 0-1.410 0l-1.830 1.830 3.750 3.750z',
  chats: 'M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H7l-5 4V5a2 2 0 0 1 2-2z', calendar: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14z', list: 'M22 7h-9v2h9zm0 8h-9v2h9zM5.540 11 2 7.460l1.410-1.410 2.120 2.120 4.240-4.240 1.410 1.410zm0 8L2 15.460l1.410-1.410 2.120 2.120 4.240-4.240 1.410 1.410z',
  poll: 'M5 9h3.500v11H5zm5.250-5h3.500v16h-3.500zM15.500 13H19v7h-3.500z', money: 'M21 7.280V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2.280A2 2 0 0 0 22 15V9a2 2 0 0 0-1-1.720zM20 9v6h-7V9zM5 19V5h14v2h-6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h6v2z',
  tick: 'M9.500 17.600 4 12.100l1.400-1.400 4.100 4.100L18.100 6l1.400 1.400z', ticks: 'M7.500 17.600 2 12.100l1.400-1.400 4.100 4.100L16.100 6l1.400 1.400zm5.500 0-1.700-1.700 1.400-1.400.3.300L21.600 6 23 7.400z' };
function dayName(ts) { const d = new Date(ts), t = new Date(), y = new Date(t); y.setDate(t.getDate() - 1); return d.toDateString() === t.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', ...(d.getFullYear() !== t.getFullYear() && { year: 'numeric' }) }); }
const ticks = text => h('span', { class: 'ticks' + (text === 'Sent' ? '' : ' read'), title: text }, drawn(text === 'Sent' ? ICONS.tick : ICONS.ticks, 16), h('span', { class: 'said' }, text));
function jumpable() { const l = document.querySelector('.messages'), j = document.querySelector('.jump'); if (l && j) j.hidden = l.scrollHeight - l.scrollTop - l.clientHeight < 200; }
function drawn(path, size = 22) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  p.setAttribute('d', path);
  s.append(p); return s;
}
const alertName = p => localStorage.alertNames === 'on' ? ' from ' + convName(p) : '';
// Shown in a group while a call is going on that we aren't in.
function ongoing(id) {
  const room = id.startsWith('g:') && chat.convs[id].state === 'ok' && canCallHere && callsOn() && calls.cur?.conv !== id && calls.room(id);
  return room && h('div', { class: 'guest' }, h('span', { class: 'grow' }, `${room.who.map(personName).join(', ')} ${room.who.length > 1 ? 'are' : 'is'} in a call`), btn('Join', () => callGroup(id, false)), room.v && btn('Join with video', () => callGroup(id, true)));
}
function callGroup(id, video) {
  const go = () => calls.startGroup(id, video).catch(e => toast(e.message));
  if (localStorage.groupCallsTold) return go();
  openSheet(() => ({ title: 'Before your first group call', body: [h('p', {}, 'Calls are encrypted and go straight between everyone’s devices. That means everyone in the call sees your IP address, which shows roughly where you are, including group members you don’t know.'),
    h('p', {}, 'If you’re not comfortable with that, use a VPN to hide it.'), btn(video ? 'Continue with video' : 'Continue', () => { localStorage.groupCallsTold = 1; closeSheet(); go(); }, 'primary'), btn('Not now', closeSheet),
    h('p', { class: 'muted' }, `Up to ${MAX_CALL} people can be in a call. People need to have SendBloc open to hear it ring, and anyone in the group can join later while it’s going on.`)] }));
}
function callPerson(id, video = false) {
  if (id.startsWith('g:')) return callGroup(id, video);
  if (!chat.canCall(id)) return toast(`You can call ${convName(id)} once they’ve replied to you.`);
  const go = () => calls.start(id, video).catch(e => toast(e.message));
  if (localStorage.callsTold) return go();
  openSheet(() => ({ title: 'Before your first call', body: [h('p', {}, 'Calls are encrypted and go straight between your two devices. That means you’ll see each other’s IP address, which shows roughly where you are.'),
    h('p', {}, 'Only call people you’re comfortable with, or use a VPN to hide it.'), btn(`${video ? 'Video call' : 'Call'} ${convName(id)}`, () => { localStorage.callsTold = 1; closeSheet(); go(); }, 'primary'), btn('Not now', closeSheet),
    h('p', { class: 'muted' }, 'They need to have SendBloc open to hear it ring. This can’t call emergency services or ordinary phone numbers.')] }));
}
let callTick, cameras = 0, partyIn = '';
const callEl = document.getElementById('call'), callBar = h('div', { class: 'call-bar' });
// These stay in place while the rest is redrawn, so the picture doesn't flicker. Sound is played separately.
const [farPic, myPic] = ['far', 'mine'].map(c => { const v = h('video', { class: c, playsinline: true, autoplay: true, 'aria-label': c === 'far' ? 'Their video' : 'Your video' }); v.muted = true; return v; });
const caption = h('p', {}, ''), stage = h('div', { class: 'stage' }, farPic, myPic, caption), tiles = new Map();
callEl.append(callBar, stage);
function film(el, track) { if (el.track !== track) { el.track = track; el.srcObject = track ? new MediaStream([track]) : null; if (track) el.play().catch(() => {}); } el.hidden = !track; }
// One tile for each person in a group call. Tiles are kept, for the same reason.
function drawTiles(c) {
  const list = c ? [['me', c.eye, 'You'], ...[...c.peers.values()].map(q => [q.pub, q.theirCam && q.far, personName(q.pub) + ({ connecting: ' · connecting…', weak: ' · reconnecting…', lost: ' · not connected' }[q.state] || '')])] : [];
  for (const [id, el] of tiles) if (!list.some(x => x[0] === id)) { film(el.firstChild, null); el.remove(); tiles.delete(id); }
  for (const [id, track, name] of list) {
    let el = tiles.get(id);
    if (!el) { const v = h('video', { playsinline: true, autoplay: true }); v.muted = true; el = h('div', { class: 'tile' }, v, avatar(id === 'me' ? chat.me.pub : id), h('span', {}, '')); tiles.set(id, el); stage.append(el); }
    film(el.firstChild, track || null); el.classList.toggle('selfie', id === 'me' && c.facing === 'user'); el.lastChild.textContent = name;
  }
  stage.style.setProperty('--cols', list.length > 4 ? 3 : list.length > 1 ? 2 : 1);
}
function renderCall() {
  const c = calls.cur; clearInterval(callTick);
  if (rec && c && c.state !== 'ringing') { dropVoice(); render(); }
  ringing(c?.state === 'ringing' && !c.opening ? 'in' : c?.state === 'calling' ? 'out' : '');
  callEl.hidden = !c;
  const group = !!c?.group, far = c?.theirCam ? c.far : null, mine = group ? null : c?.eye, pictures = group ? !!c.eye || [...c.peers.values()].some(q => q.theirCam) : !!(far || mine), big = pictures && !c.small;
  film(farPic, far || null); film(myPic, mine || null); drawTiles(group && pictures ? c : null);
  callEl.className = !c ? '' : [c.state === 'ringing' && 'ring', pictures && 'pictures', big && 'big', far && 'both', group && 'party', c.facing === 'user' && 'selfie'].filter(Boolean).join(' ');
  document.body.classList.toggle('filming', big); settle();
  if (chat && chat.covered !== big) { chat.covered = big; if (!big && view) chat.openConv(view).then(render); }
  if (chat && partyIn !== (c?.conv || '')) { partyIn = c?.conv || ''; render(); }
  if (!c) { callBar.replaceChildren(); if (calls.rang) { calls.rang = null; clearAlerts(); } return; }
  const kind = (group ? 'group ' : '') + (c.video ? 'video call' : 'call'), ring = c.state === 'ringing', end = () => calls.hangUp(), tried = p => p.catch(e => toast(e.message));
  const now = () => c.weak ? 'Reconnecting…' : c.state === 'on' ? (group ? [...c.peers.values()].filter(q => q.state !== 'lost').map(q => personName(q.pub)).join(', ') + ' · ' : '') + clock(Math.floor((Date.now() - c.since) / 1000)) : { ringing: 'Incoming ' + kind + (me === home ? '' : ` for “${labelOf(me)}”`) + (c.caller ? ` · ${personName(c.caller)} is calling` : ''), calling: 'Calling…', asking: `Waiting for your ${c.video ? 'camera and microphone' : 'microphone'}…`, connecting: 'Connecting…' }[c.state];
  const status = h('small', { role: c.state === 'on' ? null : 'status' }, now());
  if (c.state === 'on') callTick = setInterval(() => { status.textContent = now(); }, 500);
  caption.textContent = !group && pictures && !far && c.state === 'on' ? `${convName(c.peer)}’s camera is off` : '';
  const told = group ? 'groupCallsTold' : 'callsTold', answer = video => { localStorage[told] = 1; tried(calls.answer(video)); };
  callBar.replaceChildren(h('div', { class: 'line' }, avatar(c.peer), h('span', { class: 'grow' }, h('strong', {}, convName(c.peer)), status)),
    ...[c.state === 'on' && h('p', { class: 'muted safe' }, calls.safe ? 'Quantum-safe call' : group ? 'Encrypted, but not quantum-safe with everyone. Someone’s browser or app is too old.' : 'Encrypted, but not quantum-safe. One of your browsers or apps is too old.'), ring && !localStorage[told] && h('p', { class: 'muted' }, group ? 'Answering connects your device directly to everyone in the call. They’ll see your IP address, which shows roughly where you are.' : 'Answering connects your devices directly, so you’ll see each other’s IP address, which shows roughly where you are.'),
      ring && c.video && h('p', { class: 'muted' }, '“Answer” turns on your camera.')].filter(Boolean),
    h('div', { class: 'pair' }, ...(ring ? [btn('Decline', end, 'stop'), c.video && btn('Voice only', () => answer(false)), btn('Answer', () => answer(c.video), 'yes')]
      : [c.state === 'on' && btn(c.muted ? 'Unmute' : 'Mute', () => calls.mute()),
        c.state === 'on' && calls.canFilm && btn(c.eye ? 'Stop video' : 'Start video', () => tried(calls.camera().then(countCameras))),
        c.state === 'on' && c.eye && cameras > 1 && matchMedia('(pointer:coarse)').matches && btn('Flip', () => tried(calls.flip())),
        pictures && btn(big ? 'Chat' : 'Full screen', () => { c.small = big; if (big && view !== c.peer) go(c.peer); renderCall(); }),
        btn(group && c.state !== 'calling' ? 'Leave call' : 'End call', end, 'stop')]).filter(Boolean)));
  if (c.eye && !cameras) countCameras();
  if (ring && calls.rang !== c.id) { calls.rang = c.id; closeSheet(); if (document.hidden || !document.hasFocus()) alertNow(me.key + '|' + c.peer, 'Incoming ' + kind + alertName(c.peer)); }
}
async function countCameras() { if (cameras || !calls.cur?.eye) return; cameras = 1; try { cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').length; } catch {} if (cameras > 1) renderCall(); }
addEventListener('beforeunload', e => { if (calls?.cur?.since) e.preventDefault(); });
const writer = m => m.from === chat.me.pub ? 'yourself' : personName(m.from);
// The text comes from our own copy, never from the reply, so nobody can put words in someone's mouth.
function quoted(m) {
  const was = chat.find(m.re.of, m.re.id), here = was?.conv === m.conv && !was.deleted;
  return h('button', { type: 'button', class: 'quoted', disabled: !here, onclick: () => { const at = (chat.msgs[m.conv] || []).findIndex(x => x.from === m.re.of && x.id === m.re.id); if (at >= 0 && at < firstAt) reveal(at - 10); const el = document.querySelector(`[data-id="${CSS.escape(m.re.of + m.re.id)}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('found'); setTimeout(() => el.classList.remove('found'), 1500); } } },
    h('b', {}, m.re.of === chat.me.pub ? 'You' : personName(m.re.of)), h('span', {}, here ? textOf(was).slice(0, 160) : was?.deleted ? 'Deleted message' : 'Earlier message'));
}
function reactions(m) {
  const by = {}; for (const [p, r] of Object.entries(m.rx || {})) if (r.e) (by[r.e] ||= []).push(p);
  const all = Object.entries(by); if (!all.length) return null;
  return h('span', { class: 'rx' }, all.map(([e, who]) => { const mine = who.includes(chat.me.pub); return h('button', { type: 'button', class: mine ? 'my' : '', title: who.map(p => p === chat.me.pub ? 'You' : personName(p)).join(', '), 'aria-label': `${e} ${who.length}. ${mine ? 'Remove yours' : 'Add yours'}`, onclick: () => chat.react(m, e) }, e, who.length > 1 && h('small', {}, String(who.length))); }));
}
// Alerts while SendBloc is closed
async function alertsWhenClosed(on) {
  if (!on) { await unsubscribe(); return home.chat.setWake(null); }
  const token = await subscribe(C.newId()); if (!token) throw new Error('Alerts are blocked. Allow notifications for SendBloc in your browser or device settings.');
  localStorage.alerts = 'on'; await home.chat.setWake(token);
}
async function testAlert(e) {
  const b = e.currentTarget, say = b.nextElementSibling; b.disabled = true; say.textContent = 'Sending…';
  try {
    if (!await stillOn(home.chat.waker)) await alertsWhenClosed(true);
    let r = await wake(home.chat.waker, 't'); if (r === 'gone') { await alertsWhenClosed(true); r = await wake(home.chat.waker, 't'); }
    say.textContent = r === 'ok' ? 'Sent. An alert should pop up within a few seconds. If it doesn’t, your device is hiding it: allow notifications for SendBloc or your browser in the device’s settings, and turn off Do Not Disturb or Focus.' : 'The alert service didn’t accept it. Turn “Also when SendBloc is closed” off and on, then try again.';
  } catch (x) { say.textContent = x instanceof TypeError ? 'Couldn’t reach the alert service. Check your connection and try again.' : x.message; }
  b.disabled = false;
}
// Browsers sometimes replace or drop the address alerts go to.
async function checkWake() {
  if (!canPush || !home.chat.waker || await stillOn(home.chat.waker)) return;
  if (Notification.permission === 'granted') await alertsWhenClosed(true); else await home.chat.setWake(null);
}
// Photos, voice messages, videos and files
const textOf = m => !m.file ? m.text || '' : m.file.kind === 'photo' ? 'Photo' : m.file.kind === 'video' ? 'Video' : m.file.kind === 'voice' ? 'Voice message' : m.file.n;
const media = new Map(); // what the open conversation shows: sender + message id -> { url, img, sound }
let rec = null, starting = false, recTick;
const mediaKey = m => m.from + m.id, mimeOf = f => f.kind === 'photo' ? 'image/jpeg' : f.kind === 'voice' || f.kind === 'video' ? f.t : 'application/octet-stream'; // files never open inside the page
function closeMedia() { for (const x of media.values()) { x.sound?.pause(); if (x.url) URL.revokeObjectURL(x.url); } media.clear(); }
async function loadMedia(m) {
  const key = mediaKey(m); if (media.has(key)) return;
  const x = {}; media.set(key, x);
  try {
    const bytes = await chat.getFile(m); if (media.get(key) !== x) return;
    if (m.file.kind === 'photo' && !safePhoto(bytes)) { x.bad = true; return render(); }
    x.url = URL.createObjectURL(new Blob([bytes], { type: mimeOf(m.file) }));
    if (m.file.kind === 'photo') { x.img = h('img', { src: x.url, alt: '' }); await x.img.decode().catch(() => {}); }
    else { x.sound = new Audio(x.url); x.sound.onplay = x.sound.onpause = () => render(); x.sound.onended = () => { x.sound.currentTime = 0; render(); }; x.sound.ontimeupdate = () => { const b = document.querySelector(`[data-file="${CSS.escape(key)}"] .bar i`); if (b) b.style.width = played(m, x) + '%'; }; }
    if (media.get(key) === x) render();
  } catch { if (media.get(key) === x) media.delete(key); }
}
const played = (m, x) => Math.min(100, (x?.sound?.currentTime || 0) / m.file.d * 100);
// Only what is on or near the screen is opened, so a long conversation doesn't fill the memory.
function nearby() {
  const l = document.querySelector('.messages'); if (!l) return; const box = l.getBoundingClientRect();
  for (const el of l.querySelectorAll('[data-ready]')) { const r = el.getBoundingClientRect(); if (r.bottom > box.top - 800 && r.top < box.bottom + 800) { const m = chat.msgs[view]?.find(m => mediaKey(m) === el.dataset.file); if (m) loadMedia(m); } }
}
function showMoved(m, n) { const el = document.querySelector(`[data-file="${CSS.escape(mediaKey(m))}"] .state`); if (el) el.textContent = Math.round(n * 100) + '%'; }
function fileBubble(m) {
  const f = m.file, key = mediaKey(m), x = media.get(key), moving = chat.moving[key], missed = chat.missed[key], wait = chat.convs[m.conv].state === 'request';
  const state = wait ? 'Accept to open' : moving != null ? Math.round(moving * 100) + '%' : !f.have && missed ? missed + ' Tap to try again' : '';
  const get = () => { if (!wait && moving == null) return chat.getFile(m).catch(e => toast(e.message)); }, ready = f.have && !x ? '' : null;
  if (f.kind === 'photo' && !x?.bad) {
    const w = Math.max(120, Math.min(300, 340 * f.x / f.y));
    return h('button', { type: 'button', class: 'photo', 'data-file': key, 'data-ready': ready, 'aria-label': 'Photo', style: `width:${w}px;aspect-ratio:${f.x}/${f.y}`, onclick: () => x?.img ? viewPhoto(m, x) : get() }, keep(x?.img), h('span', { class: 'state' }, state || (!x?.img && !f.have ? 'Photo' : '')));
  }
  if (f.kind === 'voice') {
    const s = x?.sound, on = s && !s.paused;
    const toggle = () => { if (!s) return get(); if (on) return s.pause(); for (const o of media.values()) if (o !== x) o.sound?.pause(); s.play().catch(() => toast('This browser can’t play it. Save it from the message’s menu instead.')); };
    return h('div', { class: 'voice', 'data-file': key, 'data-ready': ready }, h('button', { type: 'button', class: 'play', 'data-key': 'play', 'aria-label': on ? 'Pause' : 'Play voice message', onclick: toggle }, drawn(on ? ICONS.pause : ICONS.play)), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${played(m, x)}%` })), h('span', { class: 'state' }, state || clock(f.d)));
  }
  if (f.kind === 'video') return h('button', { type: 'button', class: 'doc', 'data-file': key, 'aria-label': 'Play video', onclick: () => !wait && moving == null && playVideo(m) }, h('span', { class: 'play' }, drawn(ICONS.play)), h('span', {}, h('b', {}, 'Video'), h('span', { class: 'state' }, state || size(f.s) + (f.have ? '' : ' · Tap to load'))));
  return h('button', { type: 'button', class: 'doc', 'data-file': key, onclick: () => !wait && moving == null && saveFile(m) }, drawn(ICONS.file, 28), h('span', {}, h('b', {}, f.kind === 'photo' ? 'Photo' : f.n), h('span', { class: 'state' }, state || size(f.s) + (m.from === chat.me.pub ? '' : ' · Tap to save'))));
}
async function saveFile(m) {
  let bytes; try { bytes = await chat.getFile(m); } catch (e) { return toast(e.message); }
  return saveAs(bytes, ending(m.file), mimeOf(m.file));
}
async function saveAs(bytes, name, type) {
  // On phones the share menu is where "Save Image" and "Save to Files" are.
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare) {
    const file = new File([bytes], name, { type });
    if (navigator.canShare({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(new Blob([bytes], { type })), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function playVideo(m) {
  let bytes; try { bytes = await chat.getFile(m); } catch (e) { return toast(e.message); }
  if (view !== m.conv) return;
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeOf(m.file) })), v = h('video', { class: 'full', src: url, controls: true, playsinline: true, autoplay: true, onerror: () => { v.replaceWith(h('p', {}, 'This browser can’t play this video. Save it and open it in another app.')); } });
  for (const x of media.values()) x.sound?.pause();
  openSheet(() => ({ title: 'Video', body: [v, btn('Save to this device', () => saveFile(m), 'primary')] })); sheet.classList.add('wide'); sheet.addEventListener('close', () => { v.pause(); URL.revokeObjectURL(url); });
}
function viewPhoto(m, x) { openSheet(() => ({ title: 'Photo', body: [h('img', { class: 'full', src: x.url, alt: '' }), btn('Save to this device', () => saveFile(m), 'primary')] })); sheet.classList.add('wide'); }
// Shows what is about to be sent, so nothing goes out by mistake.
async function offerFile(conv, file) {
  let photo = null, url = null; const c = chat;
  if (/^image\/(?!gif|svg)/.test(file.type)) try { photo = await photoToSend(file); } catch {}
  if (view !== conv || chat !== c) return;
  if (!photo && file.size > MAX_FILE) return toast(`Files can be up to 20 MB. This one is ${size(file.size)}.`);
  const on = focusOn?.kind === 'reply' && focusOn.m.conv === conv ? { id: focusOn.m.id, of: focusOn.m.from } : null, film = VIDEO.includes(file.type);
  const send = async (kind, bytes, more) => { closeSheet(); if (on) focusOn = null; try { await c.sendFile(conv, kind, bytes, more, on); } catch (e) { toast(e.message); } };
  const whole = async () => send(film ? 'video' : 'file', new Uint8Array(await file.arrayBuffer()), { n: file.name, ...(film && { t: file.type }) });
  if (photo) url = URL.createObjectURL(new Blob([photo.bytes], { type: 'image/jpeg' }));
  openSheet(() => photo ? { title: 'Send photo', body: [h('img', { class: 'full', src: url, alt: 'The photo you chose' }), h('p', { class: 'muted' }, `Made smaller, ${size(photo.bytes.length)}. Hidden details, such as where it was taken, are removed.`), btn('Send photo', () => send('photo', photo.bytes, { x: photo.x, y: photo.y }), 'primary'),
      file.size <= MAX_FILE && [btn('Send the original file', whole), h('p', { class: 'muted' }, 'The original can include where and when it was taken.')]] }
    : { title: film ? 'Send video' : 'Send file', body: [h('p', { class: 'doc still' }, drawn(ICONS.file, 28), h('span', {}, h('b', {}, file.name), size(file.size))), h('p', { class: 'muted' }, 'Sent exactly as it is, with any hidden details it contains, such as where a video was filmed.' + (file.size > 4e6 ? ' This can take a minute or two. Keep SendBloc open until it’s sent.' : '')), btn(film ? 'Send video' : 'Send file', whole, 'primary')] });
  if (url) sheet.addEventListener('close', () => URL.revokeObjectURL(url));
}
async function startVoice(conv) {
  if (rec || starting) return;
  if (calls.cur) return toast('End the call first.');
  starting = true;
  try {
    const r = await record(() => render());
    if (view !== conv || !chat || calls.cur) return r.cancel();
    for (const x of media.values()) x.sound?.pause();
    rec = { conv, r }; recTick = setInterval(() => { const t = document.querySelector('.recording time'); if (t) t.textContent = clock(Math.floor(r.seconds())); }, 250); render();
  } catch (e) { toast(e.message); } finally { starting = false; }
}
function dropVoice() { clearInterval(recTick); const r = rec; rec = null; r?.r.cancel(); }
function recordingBar() {
  const { r, conv } = rec;
  const send = async () => {
    clearInterval(recTick); const short = r.seconds() < 0.7; rec = null;
    try { if (short) { r.cancel(); toast('That was too short.'); return render(); } const v = await r.finish(); render(); await chat.sendFile(conv, 'voice', v.bytes, { t: v.t, d: v.d }); } catch (e) { render(); toast(e.message); }
  };
  return h('div', { class: 'compose recording' }, icon('Delete recording', drawn(ICONS.bin), () => { dropVoice(); render(); }), h('span', { class: 'grow', role: 'status' }, r.ended ? `Stopped at ${MAX_VOICE / 60} minutes` : 'Recording'), h('time', {}, clock(Math.floor(r.seconds()))), h('button', { class: 'btn primary send', type: 'button', 'aria-label': 'Send voice message', title: 'Send voice message', onclick: () => { if (rec?.r === r) return send(); } }, drawn(ICONS.send)));
}
// Web addresses in a message can be tapped, once you've accepted the conversation. SendBloc's own links open right here.
const linked = text => findLinks(text).map(x => typeof x === 'string' ? x : h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', onclick: e => { const u = new URL(x.url); if (u.origin === new URL(SITE).origin && /^\/app\/?$/.test(u.pathname) && (parseDrop(u.hash) || C.parseJoin(u.hash) || wantsPay(u.hash) || /^#add=/.test(u.hash)) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); followLink(u.hash); } } }, x.text));
function conversation() {
  const id = view, c = chat.convs[id], group = id.startsWith('g:');
  if (focusOn?.m.deleted) endEdit();
  const send = async () => {
    const box = document.getElementById('text'), text = box.value.trim();
    if (!text) return;
    const on = focusOn, own = drafts, who = me, left = editing() ? on.was : ''; focusOn = null;
    try { const p = on?.kind === 'edit' ? chat.edit(on.m, text) : chat.send(id, text, on && { re: { id: on.m.id, of: on.m.from } }); own[id] = left; keepDrafts(who); box.value = left; render(); await p; } catch (e) { if (me === who && view === id && !focusOn) { focusOn = on; own[id] = text; } else if (!left) own[id] ||= text; render(); toast(e.message); }
  };
  const secret = isSecret(id), pick = h('input', { type: 'file', hidden: true, 'aria-label': 'Choose a photo or file', onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) offerFile(id, f); } });
  const bubble = (m, i, all) => {
    const prev = all[i - 1], fresh = !prev || new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString(), day = fresh && h('p', { class: 'day' }, h('span', {}, dayName(m.ts)));
    if (m.notice || m.deleted) return [day, h('p', { class: 'notice' }, m.notice ? noticeText(m.notice) : deletedText(m))];
    const mine = m.from === chat.me.pub, next = !fresh && prev.from === m.from && !prev.notice && !prev.deleted && m.ts - prev.ts < 5 * 60000; // follows on from the one above
    return [day, h('div', { class: 'msg' + (mine ? ' mine' : '') + (next ? ' next' : ''), 'data-id': m.from + m.id },
    group && !mine && !next && h('span', { class: 'who' }, personName(m.from)), m.re && quoted(m), m.card ? plans.card(m) : pays.shows(m) ? pays.card(m) : m.file ? fileBubble(m) : h('p', { dir: 'auto' }, c.state === 'request' ? m.text : linked(m.text)), reactions(m),
    h('span', { class: 'meta' }, m.status === 'failed' ? h('button', { type: 'button', class: 'retry', onclick: () => chat.deliver(m) }, `Not sent. ${m.error || ''} Tap to retry`) : m.status === 'sending' ? 'Sending…' : [m.x && drawn(ICONS.timer, 13), m.ed && 'Edited · ', hour(m.ts), mine && ticks(receipt(m))], h('button', { type: 'button', class: 'more', 'aria-label': 'Message options', title: 'Message options', onclick: () => openSheet(() => messageMenu(m)) }, drawn(ICONS.dots, 16))))]; };
  const forget = label => btn(label, async () => { await chat.secrets.remove(id); view = null; render(); }, c.state === 'request' ? 'danger' : '');
  const compose = secret && c.state === 'asking' ? h('div', { class: 'request' }, h('p', { role: 'status' }, `Waiting for ${convName(id)} to accept. They need the latest version of SendBloc. You can start writing once they do.`), forget('Cancel'))
    : secret && c.state === 'request' ? h('div', { class: 'request' }, h('p', {}, `${convName(id)} wants to start a secret chat. It will exist only on this device and theirs. Your 12 words can’t bring it back.`), btn('Accept', () => chat.secrets.accept(id), 'primary'), forget('Decline'))
    : secret && c.state === 'ended' ? h('div', { class: 'request' }, h('p', { role: 'status' }, { no: 'They declined the secret chat.', device: 'This secret chat was opened on another of your devices.' }[c.why] || `${convName(id)} ended this secret chat. Its keys have been deleted.`), forget('Delete this chat'))
    : c.state === 'left' ? h('div', { class: 'request' }, h('p', {}, `You’re no longer in this ${kindName(id)}.`), btn('Delete this chat', async () => { await chat.clear(id); view = null; render(); }))
    : c.state === 'joining' ? h('div', { class: 'request' }, h('p', { role: 'status' }, c.refused === 'over' ? 'This room has ended.' : c.refused === 'full' ? `It’s full. There can be up to ${MAX_GROUP} people.` : c.refused ? 'This link no longer works. Ask for a new one.' : `Asking to join. You’ll be let in automatically when ${chat.roomEnd(id) ? 'whoever started the room' : 'the group’s admin'} has SendBloc open.`), btn('Cancel', async () => { await chat.leaveGroup(id); view = null; render(); }))
    : c.state === 'request'
    ? h('div', { class: 'request' }, h('p', {}, group ? `You were added to this ${kindName(id)} by someone not in your contacts.` : `${[handle(id), (chat.avatars[id]?.g ? 'Guest ' : '') + short(id)].filter(Boolean).join(' · ')} isn’t in your contacts. ${chat.avatars[id]?.g ? 'They’re writing without an account. ' : ''}They won’t know you’ve seen this.`), cameFrom(id) && h('p', { class: 'muted' }, cameFrom(id)),
      btn('Accept', () => chat.update(id, { state: 'ok' }), 'primary'), btn('Block', async () => { await chat.block(id); view = null; render(); }, 'danger'))
    : c.closed ? h('div', { class: 'request' }, h('p', { role: 'status' }, 'This link no longer works, so your message didn’t reach them. Ask them for a new one.'))
    : endedFor(id) ? h('div', { class: 'request' }, h('p', { role: 'status' }, `${convName(id)} used a temporary identity, and it has ended. New messages can’t reach them here.`))
    : rec?.conv === id ? recordingBar()
    : h('form', { class: 'compose' + (drafts[id]?.trim() ? ' typed' : ''), onsubmit: e => { e.preventDefault(); send(); } },
      secret ? icon('Attach a photo or file', drawn(ICONS.clip), () => document.querySelector('.compose input[type=file]')?.click(), 'clip') : icon('Add to this chat', drawn(ICONS.plus), () => plans.add(id, () => document.querySelector('.compose input[type=file]')?.click()), 'clip'), pick,
      h('textarea', { id: 'text', dir: 'auto', rows: 1, maxlength: 8000, placeholder: (secret ? 'Secret message' : 'Encrypted message') + (me === home ? '' : ` as ${labelOf(me)}`), 'aria-label': 'Message', value: drafts[id] || '',
        oninput: e => { drafts[id] = e.target.value; keepDrafts(me); e.target.form.classList.toggle('typed', !!e.target.value.trim()); grow(e.target); },
        onpaste: e => { const f = e.clipboardData?.files[0]; if (f && !e.clipboardData.getData('text/plain')) { // spreadsheets add a picture of the text
          e.preventDefault(); offerFile(id, f); } },
        onkeydown: e => { if (e.key === 'Escape' && focusOn) return document.querySelector('.replying button')?.click(); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); send(); } } }),
      h('button', { class: 'btn primary send', type: 'submit', 'aria-label': 'Send', title: 'Send' }, drawn(ICONS.send)),
      canRecord && !isExtension && h('button', { class: 'btn primary send talk', type: 'button', 'aria-label': 'Record a voice message', title: 'Record a voice message', onclick: () => startVoice(id) }, drawn(ICONS.mic)));
  const about1 = focusOn && c.state === 'ok' && h('div', { class: 'replying' }, drawn(focusOn.kind === 'edit' ? ICONS.pen : ICONS.reply, 20), h('span', { class: 'grow' }, h('b', {}, focusOn.kind === 'edit' ? 'Editing your message' : 'Replying to ' + writer(focusOn.m)), h('small', {}, textOf(focusOn.m).slice(0, 120))), icon('Cancel', drawn(ICONS.close, 18), () => { endEdit(); render(); document.getElementById('text')?.focus(); }));
  const canSend = compose.classList.contains('compose');
  return h('main', { class: 'chat' + (secret ? ' secret' : ''), 'data-key': me.key + id, ondragover: e => { if (canSend && e.dataTransfer.types.includes('Files')) e.preventDefault(); }, ondrop: e => { const f = e.dataTransfer.files[0]; if (canSend && f) { e.preventDefault(); offerFile(id, f); } } },
    h('header', {}, icon('Back', drawn(ICONS.back), () => go(null), 'back'), avatar(id), h('div', { class: 'grow' }, h('strong', { role: 'heading', 'aria-level': 2 }, convName(id)), h('small', {}, secret ? 'Secret chat · ' + (c.x ? 'your messages disappear after ' + TIMERS.find(t => t[0] === c.x)[1] : 'only on this device') : group ? (c.state === 'joining' ? 'Waiting to join' : people(c) + (people(c) === 1 ? ' member' : ' members') + (chat.roomEnd(id) ? ' · ends ' + ends(chat.roomEnd(id)) : '')) : about(id))), !secret && c.state === 'ok' && canCallHere && callsOn() && (!group || people(c) > 1) && !endedFor(id) && !c.closed && [icon('Video call', drawn(CAMERA), () => callPerson(id, true)), icon('Call', drawn(PHONE), () => callPerson(id))], icon('Details', drawn(ICONS.dots), () => openSheet(() => details(id)))),
    ongoing(id), plans.strip(id),
    h('div', { class: 'log' }, h('div', { class: 'messages', 'data-conv': id, role: 'log', onscroll: e => { jumpable(); nearby(); earlier(e.currentTarget); } }, h('p', { class: 'sealed' }, drawn(ICONS.lock, 14), secret ? 'Every message has its own key, deleted once it’s read. Nobody can open old messages with your 12 words.' : 'End-to-end encrypted. Relays can’t read these messages or see who they’re from.'), (() => { const all = chat.msgs[id] || [], last = Math.max(0, all.length - LATEST); firstAt = holdFirst ? Math.min(firstAt, last) : last; return all.slice(firstAt).map((m, i) => bubble(m, i + firstAt, all)); })()),
      icon('Newest messages', drawn(ICONS.down), () => { const l = document.querySelector('.messages'); l.scrollTo({ top: l.scrollHeight, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }, 'jump')), about1, compose);
}

// Sheets
// A press beside a window closes it, but not one that began inside, as when selecting text.
let pressed = null; const outside = { onpointerdown: e => { pressed = e.target; }, onclick: e => { if (e.target === e.currentTarget && pressed === e.target) e.target.close(); } };
function openSheet(build) {
  // Opening the sheet that's already showing updates it in place, so that it doesn't flash or lose its place.
  const again = sheet?.open && sheet.build === build && sheet;
  if (!again && sheet) { sheet.close(); sheet.remove(); }
  const own = sheet = again || h('dialog', { class: 'sheet', 'aria-labelledby': 'sheet-name', ...outside, onclose: () => { own.remove(); if (sheet === own) asking?.close(); settle(); } }); // removed so the 12 words don't linger in the page
  const content = build(); if (content.look) own.className = 'sheet ' + content.look;
  if (content.cards) { // each heading starts its own card
    const out = [h('section', { class: 'box' })];
    for (const el of [content.body].flat(9).filter(Boolean)) { if (el.tagName === 'H3') out.push(h('section', { class: 'box' })); out.at(-1).append(el); }
    content.body = out.filter(x => x.childNodes.length);
  }
  own.build = build; own.rev = chat?.boards.rev; const half = again ? [...own.querySelectorAll('input[type=text],input:not([type]),textarea')].filter(x => x.value !== (x._val ?? '')).map(x => [markOf(x), x.value]) : []; // typed but not saved yet
  const top = own.scrollTop, at = again && document.activeElement, held = at && own.contains(at) && markOf(at), typed = held && at.type === 'text' && [at.value, at.selectionStart, at.selectionEnd];
  sheet.replaceChildren(h('div', { class: 'sheet-body' }, h('div', { class: 'sheet-top' }, content.look && (content.back ? icon('Back', drawn(ICONS.back), content.back) : content.extra ? icon('Close', drawn(ICONS.close), () => sheet.close()) : h('span')), h('h2', { id: 'sheet-name' }, content.title), content.extra || icon('Close', drawn(ICONS.close), () => sheet.close())), content.body));
  for (const [mark, v] of half) { const el = [...own.querySelectorAll('input,textarea')].find(x => markOf(x) === mark); if (el) el.value = v; }
  if (again) { own.scrollTop = top; const el = held && [...own.querySelectorAll(at.tagName)].find(x => markOf(x) === held); if (el) { if (typed) { el.value = typed[0]; el.setSelectionRange(typed[1], typed[2]); } el.focus({ preventScroll: true }); } } else { document.body.append(sheet); sheet.showModal(); settle(); }
}
const markOf = el => el.dataset.focus || el.getAttribute('aria-label') || el.name || el.textContent;
const closeSheet = () => { asking?.close(); sheet?.close(); };
// Asks before doing something, on top of whatever is open. Gives true or false, or the text typed if it asks for some.
// Things can change while it's open, unlike with the browser's own confirm().
let asking = null;
function ask(title, text, yes, cls = 'primary', typed) {
  asking?.close();
  return new Promise(done => {
    let answer = false; const danger = cls === 'danger';
    const own = asking = h('dialog', { class: 'ask', role: 'alertdialog', 'aria-labelledby': 'ask-name', 'aria-describedby': text ? 'ask-text' : null, ...outside, onclose: () => { own.remove(); if (asking === own) asking = null; settle(); done(answer); } },
      h('form', { onsubmit: e => { e.preventDefault(); answer = typed ? new FormData(e.target).get('t').trim() : true; own.close(); } }, h('h2', { id: 'ask-name' }, title), text && h('p', { id: 'ask-text' }, text),
        typed && h('input', { name: 't', 'aria-label': title, required: true, autocomplete: 'off', ...typed }),
        h('div', { class: 'answers' }, btn('Cancel', () => own.close(), 'no', { autofocus: danger }), h('button', { type: 'submit', class: 'btn yes ' + cls, autofocus: !danger && !typed }, yes))));
    document.body.append(own); own.showModal(); if (typed) own.querySelector('input').select(); settle();
  });
}
function newChat(preset = '') {
  const own = chat, more = h('div', { class: 'plain', hidden: !preset }), typed = e => { more.hidden = !e.target.value.trim(); };
  const start = form([field('Contact code or invite link', { name: 'a', required: true, placeholder: 'maya.7k3f9-q2xma', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', value: preset, oninput: typed }), more], 'Start chat', async f => {
    const file = parseDrop(f.get('a').trim()); if (file) return openDrop(file, true);
    const join = C.parseJoin(f.get('a')); if (join) { openSheet(() => joinSheet(join)); return; }
    const mine = sheet, a = await own.resolve(f.get('a'));
    if (chat !== own || sheet !== mine || !mine.open) return; // that identity has ended, or they've moved on
    await chat.addContact(a, f.get('n').trim()); await go(a); closeSheet();
  });
  more.append(field('Name (only you see this)', { name: 'n', maxlength: 60, autocomplete: 'off' }), start.lastChild); // the button waits until there's something to start with
  return { title: 'New chat', body: [me !== home && h('p', { class: 'muted' }, `You’re writing as “${labelOf(me)}”.`), start,
    cells(cell(ICONS.qr, 'blue', 'Scan a QR code', scan), cell(ICONS.groups, 'green', 'New group', () => openSheet(newGroup)), cell(ICONS.timer, 'orange', 'Start a room', () => openSheet(newRoom)), cell(ICONS.link, 'violet', 'Send a file with a link', drops.list)),
    h('p', { class: 'muted' }, 'A room is a group that erases itself at a set time.')] };
}
function newGroup() {
  const people = Object.keys(chat.convs).filter(i => C.isPub(i) && chat.convs[i].state === 'ok');
  return { title: 'New group', body: [form([field('Group name', { name: 'n', required: true, maxlength: 60, autocomplete: 'off' }),
      h('p', { class: 'muted' }, people.length ? 'Choose people now, or invite them with a link afterwards.' : 'You can invite people with a link afterwards.'),
      people.length > 0 && h('div', { class: 'pick' }, people.map(p => h('label', {}, h('input', { type: 'checkbox', name: 'm', value: p }), avatar(p), personName(p))))], 'Create group', async f => {
      const m = f.getAll('m'); if (!f.get('n').trim()) throw new Error('Give it a name.');
      if (m.length >= MAX_GROUP) throw new Error(`Groups can have up to ${MAX_GROUP} people.`);
      const id = await chat.addGroup(f.get('n').trim(), m); await go(id); closeSheet();
    })] };
}
function share() {
  const until = me.item?.until, x = until ? '&x=' + until : '', long = C.toCode(chat.me.pub), u = chat.username, ready = u && chat.invite.u === u, short1 = ready && C.showInvite(chat.invite);
  // The QR holds the permanent code, so it works even if relays have dropped the short one.
  const cv = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR code with your invite link' });
  QR.toCanvas(cv, `${SITE}/app/#add=${long}${u ? '&u=' + u : ''}${x}`, { width: 240, margin: 2 });
  if (u && !(ready && chat.invite.at)) { const own = () => { if (sheet?.open && sheet.contains(cv)) chat.username === chat.invite.u && chat.invite.at ? openSheet(share) : setTimeout(own, 300); }; setTimeout(own, 300); }
  const code = short1 || long, link = `${SITE}/app/#add=${code}${x}`;
  const invite = async () => { try { await navigator.share({ title: 'SendBloc', text: 'Message me on SendBloc', url: link }); } catch (e) { if (e.name !== 'AbortError') copy(link, 'Link'); } };
  const permanent = [h('p', { class: 'addr' }, long)];
  return { title: me === home ? 'Your invite code' : `Invite code for “${labelOf(me)}”`, body: [cv, until && h('p', { class: 'muted' }, `Works until ${ends(until)}.`),
    u ? h('p', { class: 'code', role: 'status' }, short1 || 'Making your code…') : permanent,
    u && ready && !chat.invite.at && h('p', { class: 'muted' }, 'Sending your code to the relays. It works once that’s done.'),
    !u && btn('Get a shorter code', () => openSheet(picture), 'primary'),
    navigator.share && btn('Share invite', invite, u ? 'primary' : ''), btn('Copy invite link', () => copy(link, 'Link'), u && !navigator.share ? 'primary' : ''), btn('Copy code', () => copy(code, 'Code')),
    h('p', { class: 'muted' }, 'Nobody can find you without it, except people you write to and members of your groups.' + (u ? ' The short code stops working if you don’t open SendBloc for about 30 days. The QR code always works.' : '')),
    cells(cell(ICONS.qr, 'blue', 'Scan someone else’s code', scan), cell(ICONS.link, 'violet', 'Links and codes to print', () => openSheet(links))),
    u && h('details', {}, h('summary', {}, 'Permanent code'), h('p', { class: 'muted' }, 'Longer, but never expires.'), permanent, btn('Copy permanent code', () => copy(long, 'Code')))] };
}
// Named links and printed codes
const linkUrl = l => { const u = chat.username, x = Math.min(l.x || Infinity, me.item?.until || Infinity); return `${SITE}/app/#add=${C.toCode(chat.me.pub)}${u ? '&u=' + u : ''}&k=${l.k}${x < Infinity ? '&x=' + x : ''}`; };
const linkState = l => { const n = chat.links.people(l.k), x = Math.min(l.x || Infinity, me.item?.until || Infinity); return [l.one && l.who.length ? 'Used' : x <= Date.now() ? 'Ended' : [l.one ? 'For one person' : 'For anyone', x < Infinity && 'ends ' + ends(x)].filter(Boolean).join(', '), n > 0 && !l.one && (n === 1 ? '1 person' : n + ' people')].filter(Boolean).join(' · '); };
function links() {
  const list = chat.links.live;
  return { title: 'Links and codes', body: [h('p', {}, 'Make a separate link for each person or place, so you can see where people came from and turn off one without the others.'),
    list.length > 0 && h('div', { class: 'who-list' }, list.map(l => h('button', { type: 'button', class: 'conv who-row' + (chat.links.ended(l) ? ' over' : ''), onclick: () => openSheet(() => linkSheet(l.k)) }, h('span', { class: 'conv-main' }, h('b', {}, l.name), h('span', { class: 'conv-last' }, linkState(l)))))),
    btn('New link', () => openSheet(() => newLink(false)), 'primary'), btn('New code to print', () => openSheet(() => newLink(true))), btn('Back', () => openSheet(share))] };
}
function newLink(paper) {
  const chips = (name, title, list, on) => h('fieldset', { class: 'plain' }, h('legend', {}, title), h('div', { class: 'pair chips' }, list.map(([label, v], i) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: i === on }), h('span', {}, label)))));
  return { title: paper ? 'New code to print' : 'New link', body: [paper && h('p', {}, 'For business cards, a shop window, a vehicle, packages or event badges. People scan it and can write to you right away, even without an account.'),
    me === home && paper && h('p', { class: 'muted' }, 'A printed code shows your address to everyone who scans it. For a business, an alias keeps it apart from your personal account.'),
    form([field('Name', { name: 'n', required: true, maxlength: 40, autocomplete: 'off', placeholder: paper ? 'Shop window' : 'Flat viewing' }, 'Only you see this.'),
      !paper && chips('one', 'Works for', [['One person', 1], ['Anyone', 0]], 0), chips('x', 'Ends after', LINK_ENDS, paper ? 0 : 2),
      h('label', { class: 'opt' }, h('input', { type: 'checkbox', name: 'in', checked: !paper }), h('span', {}, 'Let them in without asking me', h('small', {}, 'They can message and call you right away. Otherwise their first message arrives as a request.')))], paper ? 'Continue' : 'Create link', async f => {
      const x = +f.get('x'), l = await chat.links.add({ name: f.get('n'), one: !paper && +f.get('one'), in: !!f.get('in'), x: x ? Date.now() + x : 0 }); openSheet(() => paper ? printSheet(l.k) : linkSheet(l.k)); })] };
}
function linkSheet(k) {
  const l = chat.links.find(k); if (!l || l.gone) return links();
  const link = linkUrl(l), over = chat.links.ended(l), cv = !over && h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR code for this link' }); if (cv) QR.toCanvas(cv, link, { width: 240, margin: 2 });
  const give = async () => { try { await navigator.share({ title: 'SendBloc', text: 'Message me on SendBloc', url: link }); } catch (e) { if (e.name !== 'AbortError') copy(link, 'Link'); } };
  return { title: l.name, body: [cv, h('p', { role: 'status' }, linkState(l) + '.'), !over && [navigator.share && btn('Share link', give, 'primary'), btn('Copy link', () => copy(link, 'Link'), navigator.share ? '' : 'primary'), !l.one && btn('Print this code', () => openSheet(() => printSheet(k)))],
    form([field('Name', { name: 'n', required: true, maxlength: 40, value: l.name, autocomplete: 'off' }), !over && h('label', { class: 'opt' }, h('input', { type: 'checkbox', name: 'in', checked: !!l.in }), h('span', {}, 'Let them in without asking me'))], 'Save', async f => { await chat.links.change(k, { name: f.get('n').trim(), ...(!over && { in: f.get('in') ? 1 : 0 }) }); openSheet(links); toast('Saved'); }),
    btn(over ? 'Remove from this list' : 'Turn off', async () => { if (!over && !await ask(`Turn off “${l.name}”?`, 'It can’t be turned back on, and printed copies will stop working. Chats you already have stay.', 'Turn off', 'danger')) return; await chat.links.end(k); openSheet(links); }, over ? '' : 'danger'),
    !over && h('p', { class: 'muted' }, 'New people who use it after it ends are told that it no longer works. It contains your address, so someone who has opened it could still send you an ordinary message request.'), btn('Back', () => openSheet(links))] };
}
function printSheet(k) {
  const l = chat.links.find(k); if (!l || l.gone) return links();
  const pick = { size: 'card', title: 'Message us privately', name: handle(chat.me.pub), tint: TINTS[0][1], link: linkUrl(l) }, view = h('img', { class: 'full design', alt: 'Preview' }), tips = h('p', { class: 'muted' });
  const draw = () => { view.src = drawingUrl(design(pick)); const s = SIZES[pick.size]; tips.textContent = `${s.w} × ${s.h} mm${s.many > 1 ? `, ${s.many} to a page` : ', one to a page'}. It can be scanned from about ${pick.size === 'sign' ? 'one meter' : pick.size === 'badge' ? 'half a meter' : '30 cm'} away. Try one with your own phone before you print many.`; };
  const chips = (key, title, list) => h('fieldset', { class: 'plain' }, h('legend', {}, title), h('div', { class: 'pair chips' }, list.map(([label, v]) => h('label', {}, h('input', { type: 'radio', name: key, checked: pick[key] === v, onchange: () => { pick[key] = v; draw(); } }), h('span', {}, label)))));
  const line = (key, title) => field(title, { value: pick[key], maxlength: 40, autocomplete: 'off', oninput: e => { pick[key] = e.target.value; draw(); } }), file = l.name.replace(/[^\p{L}\p{N}]+/gu, '-'), tried = p => p.catch(e => toast(e.message)); draw();
  return { title: 'Print your code', body: [view, tips, chips('size', 'Size', Object.entries(SIZES).map(([k, s]) => [s.name, k])), line('title', 'Headline'), line('name', 'Your name or business (optional)'), chips('tint', 'Color', TINTS),
    btn('Print', () => tried(printMany(design(pick), pick.size)), 'primary'), btn('Save as an image', () => tried(toPng(design(pick), pick.size).then(b => saveAs(b, `sendbloc-${file}-${pick.size}.png`, 'image/png')))),
    btn('Save for a print shop', () => tried(saveAs(new TextEncoder().encode(design(pick)), `sendbloc-${file}-${pick.size}.svg`, 'image/svg+xml'))), h('p', { class: 'muted' }, 'The code works for as long as you keep this account. If you turn off the link, every printed copy stops working.'), btn('Done', () => openSheet(links))] };
}
const cameFrom = id => { const l = chat.convs[id]?.came && chat.links.find(chat.convs[id].came); return l ? `Came through “${l.name}”.` : ''; };
function pickImage(onfile) {
  const i = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const f = i.files[0]; i.remove(); if (f) onfile(f); } });
  sheet.append(i); i.click();
}
async function scan() {
  // Chrome can't show the camera question inside the side panel, so the first scan happens in a tab.
  if (isExtension && !await chrome.tabs.getCurrent()) {
    const p = await navigator.permissions.query({ name: 'camera' }).catch(() => null);
    if (p?.state === 'prompt') { chrome.tabs.create({ url: 'index.html#scan' }); return; }
  }
  const video = h('video', { class: 'scan', playsinline: true, 'aria-label': 'Camera view' }), note = h('p', { class: 'muted', role: 'status' }, pays.real() ? 'Point the camera at a SendBloc or payment QR code.' : 'Point the camera at a SendBloc QR code.');
  video.muted = true;
  const use = text => {
    if (text) try { if (pays.scanned(text)) return true; } catch (e) { note.textContent = e.message; return false; }
    const join = text && C.parseJoin(text); if (join) { openSheet(() => joinSheet(join)); return true; }
    const code = text && C.fromCode(text);
    if (text && !code && C.parseInvite(text)) { openSheet(() => newChat(text)); toast('Code scanned'); return true; }
    if (!code) { note.textContent = text ? 'That isn’t a SendBloc code.' : 'No QR code was found in that picture.'; return false; }
    if (code === chat.me.pub) { note.textContent = 'That’s your own code. Scan someone else’s.'; return false; }
    if (chat.convs[code]?.state === 'ok' && !chat.convs[code].closed) { go(code); closeSheet(); return true; }
    openSheet(() => newChat(text));
    sheet.querySelector('input[name=n]').focus(); toast('Code scanned');
    return true;
  };
  openSheet(() => ({ title: 'Scan a QR code', body: [video, note, btn('Choose a picture instead', () => pickImage(async f => { try { use(await qrFromFile(f)); } catch (e) { note.textContent = e.message; } })), btn('Type the code', () => openSheet(newChat))] }));
  try { await scanCamera(video, use); } catch (e) { video.hidden = true; note.textContent = e.message; }
}
let hue = -1;  // color of the Blocs; -1 means a different one each
let tint = ''; // background for ready-made pictures; empty means a different one each
function picture() {
  const c = chat, set = async make => { try { await c.setProfile({ d: await make(), b: '' }); if (chat === c) openSheet(picture); } catch (e) { toast(e.message); } };
  const mine = avatar(chat.me.pub); mine.classList.add('big');
  const blocs = Object.keys(BLOCS).map((name, i) => { const img = h('img', { alt: '' }), own = () => hue < 0 ? i % HUES.length : hue; return { show: () => { img.src = blocUrl(name, own()); }, el: h('button', { type: 'button', 'aria-label': 'SendBloc ' + name, title: name, onclick: () => set(() => blocAvatar(name, own())) }, img) }; });
  const showBlocs = () => blocs.forEach(b => b.show());
  showBlocs();
  let n = 0;
  const faces = Object.entries(PRESETS).map(([group, list]) => [group, list.map(([name, char]) => { const f = { own: COLORS[n++ % (COLORS.length - 1)][1] }; f.el = h('button', { type: 'button', 'aria-label': name, title: name, onclick: () => set(() => presetAvatar(char, tint || f.own)) }, char); return f; })]);
  const paint = () => faces.forEach(([, list]) => list.forEach(f => { f.el.style.background = tint || f.own; }));
  paint();
  return { title: 'Your profile', body: [mine, h('p', { class: 'addr middle' }, address(chat.me.pub)),
    form([field('Username', { name: 'u', value: chat.username, placeholder: 'maya', minlength: 3, maxlength: 20, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }, 'Letters, numbers and _. Others may pick the same one, so your invite code adds a part that is only yours.')], 'Save username', async f => {
      const u = f.get('u').trim().replace(/^@/, '').toLowerCase();
      if (u && !C.validName(u)) throw new Error('Use 3 to 20 letters, numbers or _, starting with a letter.');
      await chat.setProfile({ u }); if (u) openSheet(share); else { openSheet(picture); toast('Username removed'); }
    }), h('h3', {}, 'Picture'), btn('Choose a photo', () => pickImage(f => set(() => photoAvatar(f))), 'primary'),
    h('h3', {}, 'SendBloc originals'), h('fieldset', { class: 'plain colors', 'aria-label': 'Color of the SendBloc originals' }, [['Mixed'], ...HUES].map(([n, c1, c2], i) => h('label', { title: n, style: c1 ? `--c:linear-gradient(135deg,${c1},${c2})` : '--c:conic-gradient(#3b82fb,#9b7bff,#ff8df0,#ffa14f,#14d79a,#3b82fb)' }, h('input', { type: 'radio', name: 'hue', 'aria-label': n, checked: i - 1 === hue, onchange: () => { hue = i - 1; showBlocs(); } })))),
    h('div', { class: 'presets blocs' }, blocs.map(b => b.el)),
    h('fieldset', { class: 'plain colors' }, h('legend', {}, 'Emoji. Background:'), [['Mixed colors', ''], ...COLORS].map(([n, c]) => h('label', { title: n, style: c ? `--c:${c}` : '' }, h('input', { type: 'radio', name: 'tint', 'aria-label': n, checked: c === tint, onchange: () => { tint = c; paint(); } })))),
    faces.map(([group, list]) => [h('h4', {}, group), h('div', { class: 'presets' }, list.map(f => f.el))]),
    (chat.avatars[chat.me.pub]?.d || chat.avatars[chat.me.pub]?.b) && btn('Remove picture', () => set(() => '')),
    h('p', { class: 'muted' }, 'Your username and picture are encrypted. People and groups you write to get them with your next message. Someone new sees your picture after they accept you.')] };
}
function joinSheet(join) {
  const room = !!join.x, over = join.x <= Date.now();
  return { title: room ? 'Join a room' : 'Join a group', body: [me !== home && h('p', { class: 'muted' }, `You’d join as “${labelOf(me)}”.`), h('p', {}, over ? 'This room has ended.' : `You’re invited to ${join.name ? `“${join.name}”` : room ? 'a room' : 'a group'}.${room ? ` It ends ${ends(join.x)}, and its messages are then erased from everyone’s SendBloc.` : ''}`),
    !over && h('p', { class: 'muted' }, `Members can see your wallet address, and your username and picture if you have them. The ${room ? 'room' : 'group'}’s name was chosen by whoever made it.`),
    !over && btn(room ? 'Join room' : 'Join group', async () => { try { await go(await chat.joinGroup(join)); closeSheet(); } catch (e) { toast(e.message); } }, 'primary'), btn(over ? 'Close this' : 'Not now', closeSheet)] };
}
function newRoom() {
  return { title: 'Start a room', body: [h('p', {}, 'A private space for a meeting, an event or a short project. Share its link or code, and people can join without an account. When its time is up, it’s erased from everyone’s SendBloc.'),
    me !== home && h('p', { class: 'muted' }, `You’re starting it as “${labelOf(me)}”.`),
    form([field('Name', { name: 'n', required: true, maxlength: 60, autocomplete: 'off', placeholder: 'Project kickoff' }, 'Everyone in the room sees this.'),
      h('fieldset', { class: 'plain' }, h('legend', {}, 'Ends after'), h('div', { class: 'pair chips' }, LASTS.map(([label, ms], i) => h('label', {}, h('input', { type: 'radio', name: 'l', value: ms, checked: i === 1 }), h('span', {}, label)))))], 'Start room', async f => {
      const name = f.get('n').trim(); if (!name) throw new Error('Enter a name.'); const id = await chat.addGroup(name, [], Date.now() + +f.get('l')); await go(id); openSheet(() => groupLink(id)); }),
    h('p', { class: 'muted' }, `Up to ${MAX_GROUP} people. The end can’t be moved later, but you can end it early. Keep SendBloc open while people join, because your app lets them in. Erasing can’t undo a screenshot or a copy, and relays may hold encrypted messages for up to 30 days.`)] };
}
function groupLink(id) {
  const link = `${SITE}/app/#${C.joinLink(chat.me, chat.convs[id].g)}`, cv = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR code with the group invite link' });
  QR.toCanvas(cv, link, { width: 260, margin: 2 });
  const give = async () => { try { await navigator.share({ title: 'SendBloc', text: `Join “${convName(id)}” on SendBloc`, url: link }); } catch (e) { if (e.name !== 'AbortError') copy(link, 'Link'); } };
  const room = chat.roomEnd(id);
  return { title: room ? `Invite people to “${convName(id)}”` : 'Group invite link', body: [cv, room > 0 && h('p', {}, `Ends ${ends(room)}.`), navigator.share && btn('Share link', give, 'primary'), btn('Copy link', () => copy(link, 'Link'), navigator.share ? '' : 'primary'),
    h('p', { class: 'muted' }, `Anyone with this link can join until the ${kindName(id)} is full. People are let in while you have SendBloc open. The link changes when someone leaves or is removed.`),
    btn('Reset link', async () => { if (!await ask('Make a new link?', 'The current link will stop working.', 'Make a new link')) return; await chat.changeGroup(id, { reset: true }); openSheet(() => groupLink(id)); toast('New link made'); }),
    room ? btn('Open the room', closeSheet) : btn('Back', () => openSheet(() => details(id)))] };
}
function groupDetails(id) {
  const c = chat.convs[id], admin = c.g && C.adminOf(c.g), mine = chat.isAdmin(id) && c.state === 'ok', here = c.members.filter(p => !c.gone?.includes(p));
  const free = Object.keys(chat.convs).filter(p => C.isPub(p) && chat.convs[p].state === 'ok' && !here.includes(p));
  const again = () => openSheet(() => groupDetails(id));
  const room = chat.roomEnd(id), what = kindName(id);
  return { title: c.name, body: [
    room > 0 && h('p', {}, `This room ends ${ends(room)}. It’s then erased from everyone’s SendBloc.`),
    mine && btn('Invite with a link', () => openSheet(() => groupLink(id)), 'primary'),
    h('ul', { class: 'members' }, here.map(p => h('li', {}, avatar(p), h('span', { class: 'grow' }, personName(p), h('small', {}, (p === admin ? 'Admin · ' : '') + about(p))),
      mine && p !== chat.me.pub && btn('Remove', async () => { if (await ask(`Remove ${personName(p)}?`, `They’ll leave this ${what}, but keep the messages they already have.`, 'Remove', 'danger')) { await chat.changeGroup(id, { members: c.members.filter(x => x !== p) }); again(); } }, '', { 'aria-label': 'Remove ' + personName(p) })))),
    mine && [h('h3', {}, 'Add people'), here.length >= MAX_GROUP ? h('p', { class: 'muted' }, `It’s full. There can be up to ${MAX_GROUP} people.`) : free.length ? form([h('div', { class: 'pick' }, free.map(p => h('label', {}, h('input', { type: 'checkbox', name: 'm', value: p }), avatar(p), personName(p))))], 'Add to ' + what, async f => {
      const m = f.getAll('m'); if (!m.length) throw new Error('Choose at least one person.');
      const all = [...here, ...m]; if (all.length > MAX_GROUP) throw new Error(`Groups can have up to ${MAX_GROUP} people.`);
      await chat.changeGroup(id, { members: all }); again();
    }) : h('p', { class: 'muted' }, 'All your contacts are already here. Use the link to invite someone new.'),
    form([field(room ? 'Room name' : 'Group name', { name: 'n', required: true, maxlength: 60, value: c.name, autocomplete: 'off' })], 'Rename ' + what, async f => { const name = f.get('n').trim(); if (!name) throw new Error('Enter a name.'); if (name !== c.name) await chat.changeGroup(id, { name }); again(); })],
    !mine && c.state === 'ok' && h('p', { class: 'muted' }, c.g ? `Only the admin, ${personName(admin)}, can change this ${what}.` : 'This group was made with an earlier version, so its members can’t be changed. Make a new group to do that.'),
    h('hr'), btn('Clear messages on this device', async () => { if (await ask('Clear these messages?', 'They’ll be removed from this device. Other people keep their copies.', 'Clear', 'danger')) { await chat.clear(id); closeSheet(); render(); } }),
    c.state !== 'left' && mine && room > 0 && btn('End room for everyone', async () => { if (!await ask(`End “${c.name}” now?`, 'It will be erased from everyone’s SendBloc. This can’t be undone.', 'End room', 'danger')) return; closeSheet(); view = null; await chat.endRoom(id); render(); }, 'danger'), c.state !== 'left' && btn('Leave ' + what, async () => { if (await ask(`Leave this ${what}?`, (mine && here.length > 1 ? personName(here.find(p => p !== chat.me.pub)) + ' will become the admin. ' : '') + `The ${what}’s messages will be cleared from this device.`, 'Leave', 'danger')) { await chat.leaveGroup(id); view = null; closeSheet(); render(); } }, 'danger')] };
}
// Comparing this code rules out a swapped contact code or key.
function safety(id, kem) {
  const code = C.safetyCode(chat.me.pub, chat.me.kem.publicKey, id, kem), done = chat.convs[id].checked === code;
  return [h('h3', {}, done ? 'Safety code: checked ✓' : 'Safety code'), h('p', { class: 'addr code' }, code),
    h('p', { class: 'muted' }, 'Compare this with the code on their screen, in person or in a call. If they match, nobody is in between.'),
    btn(done ? 'Remove the check' : 'They match', async () => { await chat.update(id, { checked: done ? '' : code }); openSheet(() => details(id)); })];
}
function secretIntro(peer) {
  return { title: 'Secret chat', body: [h('p', {}, `A separate chat with ${convName(peer)} that not even your 12 words can open.`),
    h('ul', { class: 'steps' }, ['Every message has its own key, deleted once it’s read.', 'It exists only on this device and one of theirs. It doesn’t appear on your other devices.', 'If you remove your account here, clear this browser’s data or lose the device, it’s gone for good.', 'You can make your messages disappear after a time.'].map(t => h('li', {}, t))),
    btn('Ask to start', async () => { const id = await chat.secrets.start(peer); closeSheet(); go(id); }, 'primary'), btn('Not now', closeSheet)] };
}
function secretDetails(id) {
  const c = chat.convs[id], code = chat.secrets.all[id.slice(2)]?.code, done = code && c.checked === code, again = () => openSheet(() => details(id));
  return { title: 'Secret chat', body: [h('p', { class: 'muted' }, `With ${convName(id)}. Only on this device and one of theirs.`),
    code && h('section', { class: 'box' }, h('h3', {}, done ? 'Safety code: checked ✓' : 'Safety code'), h('p', { class: 'addr code' }, code), h('p', { class: 'muted' }, 'This code belongs to this chat alone. Compare it with the one on their screen. If they match, nobody is in between.'),
      btn(done ? 'Remove the check' : 'They match', async () => { await chat.update(id, { checked: done ? '' : code }); again(); })),
    c.state === 'ok' && h('section', { class: 'box' }, h('h3', {}, 'Disappearing messages'), h('p', { class: 'muted' }, 'Your new messages are removed from both devices this long after you send them. They could still copy or photograph them.'),
      h('div', { class: 'pair chips', role: 'radiogroup', 'aria-label': 'Disappear after' }, TIMERS.map(([s, name]) => h('label', {}, h('input', { type: 'radio', name: 'x', checked: (c.x || 0) === s, onchange: () => chat.update(id, { x: s }) }), h('span', {}, name))))),
    btn('End and delete', async () => { if (await ask('End this secret chat?', 'It will be deleted from this device and can’t be recovered.', 'End and delete', 'danger')) { await chat.secrets.remove(id); view = null; closeSheet(); render(); } }, 'danger')] };
}
function details(id) {
  if (id.startsWith('g:')) return groupDetails(id);
  if (isSecret(id)) return secretDetails(id);
  const c = chat.convs[id], safe = h('p', { class: 'muted', role: 'status' }, 'Checking quantum-safe encryption…');
  const check = h('div', { class: 'check' });
  chat.kemFor(id).then(k => {
    if (k) check.replaceChildren(...safety(id, k)); safe.textContent = k ? 'Messages you send are quantum-safe.' : 'Messages are encrypted, but not quantum-safe yet, because your app hasn’t found their quantum-safe key. That usually means they need to open an up-to-date SendBloc. If they have one, it starts once you’ve both written.'; });
  return { title: convName(id), cards: 1, body: [
    [h('p', { class: 'addr' }, address(id)), cameFrom(id) && h('p', { class: 'muted' }, cameFrom(id)), safe, btn('Copy contact code', () => copy(C.toCode(id), 'Code')), c.state === 'ok' && [btn('Start secret chat', () => openSheet(() => secretIntro(id)), 'primary')], check,
      form([field('Name (only you see this)', { name: 'n', maxlength: 60, value: c.name, autocomplete: 'off' })], 'Save name', async f => { await chat.update(id, { name: f.get('n').trim() }); closeSheet(); })],
    btn('Clear messages on this device', async () => { if (await ask('Clear these messages?', 'They’ll be removed from this device. Other people keep their copies.', 'Clear', 'danger')) { await chat.clear(id); closeSheet(); render(); } }),
    btn('Block', async () => { if (await ask(`Block ${convName(id)}?`, 'Their messages will be cleared from this device, and you won’t get new ones.', 'Block', 'danger')) { await chat.block(id); view = null; closeSheet(); render(); } }, 'danger')] };
}
// Settings: the tab lists what there is, and each row opens one short screen.
function settingsTab() {
  const main = me === home, blocked = Object.values(chat.convs).filter(c => c.state === 'blocked').length, up = chat.pool.own.filter(r => r.up).length;
  return h('div', { class: 'tab-page' },
    h('button', { type: 'button', class: 'profile', 'aria-label': 'Edit profile', 'data-focus': 'profile', onclick: () => openSheet(picture) }, avatar(chat.me.pub), h('span', { class: 'grow' }, h('b', {}, handle(chat.me.pub) || 'Add your name'), h('small', {}, chat.username ? short(chat.me.pub) : 'Choose a username and picture')), drawn(ICONS.next, 16)),
    cells(cell(ICONS.qr, 'blue', 'Share my code', () => openSheet(share)), cell(ICONS.people, 'violet', 'Your identities', () => openSheet(identities), sessions.size > 1 ? String(sessions.size) : ''), !main && cell(ICONS.pen, 'orange', me.item.kind === 'alias' ? 'This alias' : 'This temporary identity', () => openSheet(thisIdentity), labelOf(me))),
    cells(cell(ICONS.link, 'violet', 'Links and codes to print', () => openSheet(links)), cell(ICONS.file, 'blue', 'Files sent with a link', drops.list), pays.cells(cell)),
    main && cells(cell(ICONS.bell, 'red', 'Notifications', () => openSheet(alertSettings), canAlert ? alertsOn() ? 'On' : 'Off' : ''), cell(ICONS.hand, 'green', 'Calls and privacy', () => openSheet(privacySettings), blocked ? blocked + ' blocked' : ''), cell(ICONS.half, 'gray', 'Appearance', () => openSheet(appearance), { light: 'Light', dark: 'Dark' }[localStorage.theme] || 'Automatic')),
    cells(main && cell(ICONS.key, 'orange', 'Sign-in and 12 words', () => openSheet(signIn)), me.item?.kind !== 'temporary' && cell(ICONS.save, 'green', 'Backup', () => openSheet(backupSheet), !main ? '' : localStorage.backupAt ? new Date(+localStorage.backupAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'None yet'), main && cell(ICONS.phone2, 'gray', 'Use another device', () => openSheet(otherDevice)), !main && blocked > 0 && cell(ICONS.hand, 'green', 'Calls and privacy', () => openSheet(privacySettings), blocked + ' blocked')),
    cells(cell(ICONS.lock, 'blue', 'How SendBloc protects you', () => openSheet(protects)), main && cell(ICONS.globe, 'gray', 'Relays', () => openSheet(relaySettings), `${up} connected`)),
    main && cells(vaultMode() !== 'device' && cell(null, '', 'Lock SendBloc', lock, '', 'plain'), cell(null, '', isGuest() ? 'End guest session and erase chats' : 'Remove account from this device', removeAccount, '', 'danger')),
    version && cells(newer ? cell(ICONS.save, 'green', 'Update SendBloc', () => updateNow(), 'New version ready') : cell(ICONS.save, 'gray', 'Check for updates', async () => { toast('Checking…'); const ok = await checkUpdate(); render(); toast(ok ? 'You have the newest version' : ok === null ? 'Couldn’t check. Are you online?' : 'A new version is ready'); }, 'Version ' + version)),
    !main && h('p', { class: 'muted' }, 'For notifications, sign-in and other settings of this device, switch to your main account.'));
}
const thisIdentity = () => ({ title: `Settings for “${labelOf(me)}”`, body: me === home ? [] : [me.item.until && h('p', {}, `Ends ${ends(me.item.until)}.`), form([field('Name', { name: 'n', required: true, maxlength: 30, value: me.item.name, autocomplete: 'off' }, 'Only you see this.')], 'Save name', async f => { await ids.rename(me.item, f.get('n')); openSheet(thisIdentity); toast('Saved'); }), btn(me.item.kind === 'alias' ? 'Delete this alias' : 'End it now', () => deleteIdentity(me), 'danger')] });
const appearance = () => ({ title: 'Appearance', body: [h('div', { class: 'pair chips', role: 'radiogroup', 'aria-label': 'Appearance' }, [['', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([v, name]) => h('label', {}, h('input', { type: 'radio', name: 'theme', checked: (localStorage.theme || '') === v, onchange: () => { if (v) localStorage.theme = v; else localStorage.removeItem('theme'); paintTheme(); render(); } }), h('span', {}, name)))), h('p', { class: 'muted' }, 'Automatic follows your device.')] });
function signIn() {
  const reveal = h('div', { class: 'plain' });
  return { title: 'Sign-in and 12 words', cards: 1, body: [h('h3', {}, 'Opening SendBloc'), h('div', { class: 'line' }, h('span', { class: 'grow' }, { device: 'Stays signed in', passkey: faceName, password: 'Password' }[vaultMode()]), btn('Change how it opens', () => openSheet(() => changeOpening()))),
    quickSettings(), h('h3', {}, 'Your 12 words'), h('p', { class: 'muted' }, 'They open your account on any device. Never send them to anyone.'), form([vaultMode() === 'password' && field('Password', { name: 'pw', type: 'password', required: true, autocomplete: 'current-password' })], 'Show my 12 words', async f => {
      const p = await openVault(f.get('pw')); reveal.replaceChildren(...phraseList(p));
    }), reveal] };
}
const backupSheet = () => ({ title: 'Backup', cards: 1, body: backups() });
const otherDevice = () => ({ title: 'Use another device', body: [h('ol', { class: 'steps' }, h('li', {}, 'Open SendBloc on the other device.'), h('li', {}, 'Choose “I already have a wallet”.'), h('li', {}, 'Use quick login or your 12 words.')), btn('Go to my 12 words', () => openSheet(signIn), 'primary'),
  h('p', { class: 'muted' }, 'Messages from the last 30 days and your aliases come along. Names you gave people, blocks, temporary identities and secret chats don’t. A backup brings back everything except temporary identities, secret chats and rooms.'),
  !isExtension && !isApple && h('a', { class: 'btn', href: '/downloads/sendbloc-chrome.zip', download: true }, 'Download the extension')] });
const relaySettings = () => ({ title: 'Relays', cards: 1, body: [h('p', { class: 'muted' }, `Independent servers that hold encrypted messages until they’re collected. SendBloc spreads everyone over ${SPREAD.length} of them, and works out yours from your contact code, so people who write to you know where to leave a message. Any one of yours is enough.`),
    h('ul', { class: 'members' }, chat.pool.own.map(r => h('li', {}, h('span', { class: 'dot' + (r.up ? ' up' : '') }), h('span', { class: 'grow' }, r.url.replace(/^wss?:\/\//, ''), h('small', {}, r.up ? 'Connected' : 'Not connected')),
      customRelays().includes(r.url) && btn('Remove', () => { localStorage.relays = JSON.stringify(customRelays().filter(x => x !== r.url)); restart(); })))),
    form([field('Add a relay', { name: 'r', placeholder: 'wss://', required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }, 'It helps with people who add the same one.')], 'Add relay', async f => {
      let u; try { u = new URL(f.get('r').trim()); } catch {}
      if (u?.protocol !== 'wss:') throw new Error('Enter an address that starts with wss://');
      if (allRelays().some(x => new URL(x).href === u.href)) throw new Error('SendBloc already uses that relay.');
      localStorage.relays = JSON.stringify([...customRelays(), u.href]); restart();
    })] });
const protects = () => ({ title: 'How SendBloc protects you', cards: 1, body: [h('h3', {}, 'What’s encrypted'), h('p', { class: 'muted' }, 'Messages are encrypted on your device with AES-256-GCM. A second lock, ML-KEM-768, protects them from future quantum computers when both people have an up-to-date SendBloc. The first messages to someone can go without it, until your app has their key. Their details show which it is. The history on this device is protected from them too, but not backups made before January 2, 2027. Calls have it too when everyone’s browser supports it, with new keys for every call; the call screen tells you. Each message is sent under a one-time key to an unlabelled mailbox that changes weekly, padded to a standard size and dated up to a day early. Relays never see your wallet address, your name or what you wrote.'),
    h('h3', {}, 'What relays can see'), h('p', { class: 'muted' }, 'Relays can see your IP address, when you connect or send, and which mailboxes you use, and could work out from that which connections are talking. A VPN or Tor Browser hides your IP address, but not the times. Anyone with your contact code can see how many messages arrive from people who haven’t heard from you in the last two weeks, but not who sent them.'),
    h('h3', {}, 'What to look after'), h('p', { class: 'muted' }, 'If someone gets your 12 words, they can read messages still stored on relays, except in secret chats. Relays are asked to delete after 30 days but may not. This is beta software and has not had an independent security audit.')] });
function backups() {
  const c = chat, main = me === home, state = h('p', { class: 'muted', role: 'status' }, !main ? '' : localStorage.backupAt ? 'Last backup: ' + new Date(+localStorage.backupAt).toLocaleDateString() : 'No backup from this device yet.'), files = h('input', { type: 'checkbox' });
  const pick = h('input', { type: 'file', hidden: true, 'aria-label': 'Choose a backup', onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; state.textContent = 'Restoring…'; try { const n = await restoreBackup(c, f); state.textContent = n ? `Restored ${n} ${n === 1 ? 'message' : 'messages'}.` : 'Everything in this backup is already here.'; } catch (x) { state.textContent = x.message; } } });
  const save = async e => {
    const b = e.currentTarget; b.disabled = true; state.textContent = 'Making your backup…';
    try { const blob = await makeBackup(c, files.checked, n => { state.textContent = `Making your backup… ${Math.round(n * 100)}%`; }); await saveAs(blob, `sendbloc-${main ? '' : labelOf(me).replace(/[^\p{L}\p{N}]+/gu, '-') + '-'}${new Date().toISOString().slice(0, 10)}.backup`, 'application/octet-stream'); if (main) localStorage.backupAt = Date.now(); state.textContent = `Backup made, ${size(blob.size)}. Keep it somewhere safe.`; }
    catch (x) { state.textContent = x.message; } b.disabled = false;
  };
  return [h('p', { class: 'muted' }, 'Relays keep messages for about 30 days. A backup file brings back older chats, names and blocks on a new device. Only your 12 words can open it. Secret chats and rooms are never included. ' + (main ? 'Aliases are listed in it, but each alias’s chats need their own backup.' : 'This one holds only this alias. To restore it, switch to this alias first.')),
    localStorage.guest ? h('p', {}, 'Save your account first. A backup needs its 12 words.') : [h('label', { class: 'opt' }, files, h('span', {}, 'Include photos and files', h('small', {}, 'Makes the backup larger.'))), btn('Save a backup', save), btn('Restore from a backup', () => pick.click()), pick, state]];
}
async function removeAccount() {
  const paying = (await Promise.all(Object.values(chat.payers || {}).map(p => p.pending()))).some(Boolean);
  if (!await (isGuest() ? ask('End this guest session?', 'This erases your guest identity, any others you made here, and all their chats. They can’t be recovered.', 'Erase', 'danger')
    : ask('Remove your account?', `This erases your account and messages from this device${ids.live.length ? ', with your aliases and temporary identities' : ''}. You need ${quickOn() ? 'quick login or ' : ''}your 12 words to get back in.${paying ? ' A payment is still on its way. It can still arrive, but the other person won’t get a message about it.' : ''}`, 'Remove', 'danger'))) return;
  // Signing out comes first, so that nothing can leave the account behind on a shared computer.
  for (const s of sessions.values()) await s.calls.leave(); if (chat.waker) await unsubscribe(); await Promise.all([...sessions.values()].map(s => s.chat.drops.endAll().catch(() => {}))); ids.stop(); chat.stop(); await unlocked.clear(); await clearVault(); await shareWithBackground(null);
  await ids.eraseAll(); await chat.erase(); await clearVault(); await shareWithBackground(null); location.hash = ''; restart();
}
const choice = (label, note, on, change) => h('label', { class: 'opt switch' }, h('input', { type: 'checkbox', role: 'switch', 'data-opt': label, checked: on, onchange: async e => {
  const box = e.target, work = change(box); if (!work) return;
  box.disabled = true; try { await work; } finally { box.disabled = false; (box.isConnected ? box : document.querySelector(`[data-opt="${label}"]`))?.focus({ preventScroll: true }); }
} }), h('span', {}, label, h('small', { class: 'muted' }, note)));
const alertSettings = () => ({ title: 'Notifications', body: [
  canAlert && choice('Alert me about new messages', isExtension ? 'Chrome also checks once a minute while SendBloc is closed, even with alerts off.' : 'Works while SendBloc is open in a tab or window, even in the background.', alertsOn(), async box => {
    const own = sheet;
    if (!box.checked) { localStorage.alerts = 'off'; if (chat.waker) await alertsWhenClosed(false); }
    else if (!await turnOnAlerts()) { box.checked = false; toast('Notifications are blocked. Allow them for this site in your browser’s settings.'); return; }
    await chat.save(); if (own.open) openSheet(alertSettings);
  }),
  alertsOn() && choice('Show who it’s from', 'Names can then appear on your lock screen. Alerts never include the message.', localStorage.alertNames === 'on', box => { localStorage.alertNames = box.checked ? 'on' : 'off'; }),
  canPush && choice('Also when SendBloc is closed', 'Your contacts and groups can then alert this device. It says only “New message”, “Incoming call” or “Event coming up”. Google, Apple or your browser’s maker, and our forwarder, can see that an alert was sent and when, but not what it’s about.', !!chat.waker, async box => {
    const own = sheet;
    try { await alertsWhenClosed(box.checked); } catch (e) { box.checked = false; return toast(e.message); }
    if (own.open) openSheet(alertSettings);
  }),
  canPush && chat.waker && [btn('Send a test alert', testAlert), h('p', { class: 'muted', role: 'status' })],
  !isExtension && !canPush && h('p', { class: 'muted' }, isApple ? 'To get alerts on iPhone or iPad, add SendBloc to your Home Screen and open it from there.' : 'This browser can’t show alerts while SendBloc is closed.'),
  !isExtension && choice('Alert others when I message or call', 'For people who’ve asked for alerts. Our forwarder sees your IP address and which device to alert, and keeps no record.', localStorage.wakeOthers !== 'off', box => { localStorage.wakeOthers = box.checked ? 'on' : 'off'; })] });
function privacySettings() {
  const main = me === home, blocked = Object.keys(chat.convs).filter(i => chat.convs[i].state === 'blocked');
  return { title: 'Calls and privacy', body: [main && [canCallHere && choice('Allow voice and video calls', 'Only people and groups you’ve accepted can call you. Everyone in a call can see your IP address.', callsOn(), box => { localStorage.calls = box.checked ? 'on' : 'off'; render(); }),
  choice('Send read receipts', 'Turn this off and you won’t see when others have read yours either.', chat.receipts, box => { localStorage.receipts = box.checked ? 'on' : 'off'; render(); })],
    h('h3', {}, 'Blocked'), blocked.length ? blocked.map(b => h('div', { class: 'line' }, h('span', { class: 'grow' }, convName(b)), btn('Unblock', async () => { await chat.update(b, { state: 'ok' }); openSheet(privacySettings); }))) : h('p', { class: 'muted' }, 'Nobody.')] };
}
function onNew(s, conv) {
  if (!document.hidden && document.hasFocus()) return s !== me && toast(`New message for “${labelOf(s)}”`);
  if (!document.hidden && s === me && view === conv) return;
  alertAbout(s.key + '|' + conv, (n, convs) => {
    const [key, id] = convs[0].split('|'), own = sessions.get(key), c = own?.chat.convs[id], what = n === 1 ? 'New message' : n + ' new messages';
    if (!c || convs.length > 1) return what;
    if (c.state === 'request') return 'New message request';
    return localStorage.alertNames === 'on' ? `${what} ${id.startsWith('g:') ? 'in' : 'from'} ${as(own, () => convName(id))}` : what;
  });
}
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'in-use?') e.ports[0]?.postMessage(!chat ? 'locked' : !document.hidden && document.hasFocus() ? 'yes' : 'no'); });
onAlertClick(to => { const [key, conv] = (to || '').split('|'), s = sessions.get(key); if (chat && s && conv === s.chat.me.pub && (s === me || !calls.cur)) { if (s !== me) show1(s); closeSheet(); go(null); tab = 'calendar'; return render(); } if (!chat || !s?.chat.convs[conv] || s !== me && calls.cur) return; if (s !== me) show1(s); closeSheet(); go(conv); });
addEventListener('focus', clearAlerts);
if (!isExtension && location.pathname.startsWith('/app')) navigator.serviceWorker?.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
// Whether the app could start again right now without anyone noticing more than a blink. Never on the screens before the
// chats, where someone may be writing down their 12 words.
const sending = s => Object.values(s.chat.msgs).some(l => l.some(m => m.status === 'sending')) || s.chat.drops.list.some(d => d.state === 'sending');
const idle = () => !view && !rec && !starting && !document.querySelector('dialog[open]') && ![...document.querySelectorAll('input, textarea')].some(i => !/^(checkbox|radio|hidden)$/.test(i.type) && i.value)
  && [...sessions.values()].every(s => !s.calls?.cur && !Object.values(s.drafts).some(t => t?.trim()) && !sending(s) && !Object.values(s.chat.payers || {}).some(p => p.busy));
// Someone who asks for the update still keeps what's under way.
const updateNow = () => calls.cur ? toast('End the call first.') : rec ? toast('Send or delete your recording first.') : [...sessions.values()].some(sending) ? toast('Something is still being sent. Update when it’s done.') : restart();
if (!isExtension) keepUpdated({ safe: () => !!chat && !document.querySelector('.gate') && idle(), reload: () => restart(), ready: () => { if (chat) render(); } });

let showPay = null; // opened with the link to test payments, before signing in
const invitedBy = hash => hash.match(/^#add=([\w.@&=-]{5,160})$/)?.[1];
function followLink(hash) {
  if (typeof hash !== 'string') hash = location.hash; // also called by the browser when the address changes
  if (chat && hash === '#scan') { history.replaceState(history.state, '', location.pathname); scan(); return; }
  const file = parseDrop(hash); if (file) { if (!chat) return openDrop(file); history.replaceState(history.state, '', location.pathname); return openDrop(file, true); }
  const kind = !isExtension && wantsPay(hash);
  if (kind) { if (kind === 'test') localStorage.testPay = '1'; history.replaceState(history.state, '', location.pathname); if (chat) { render(); pays.open(kind); } else showPay = kind; return; }
  const join = C.parseJoin(hash), link = join || invitedBy(hash);
  if (!chat) { if (link && !hasVault() && document.querySelector('.gate')) welcome(); return; }
  if (!link && /^#(add|join|drop)=/.test(hash)) { history.replaceState(history.state, '', location.pathname); return toast('That link is damaged or incomplete. Ask for it again.'); }
  if (!link) return;
  history.replaceState(history.state, '', location.pathname);
  openSheet(() => join ? joinSheet(join) : newChat(link));
}
addEventListener('hashchange', () => { followLink(); settle(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && chat) { clearAlerts(); if (view) chat.openConv(view).then(render); for (const s of sessions.values()) { s.chat.wake(); s.chat.checkRooms(); } ids?.tick(); } });
addEventListener('online', () => { checkClock(); for (const s of sessions.values()) s.chat.wake(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) for (const s of sessions.values()) s.chat.boards.remind().catch(() => {}); });

(async () => {
  const file = parseDrop(location.hash); if (file) return openDrop(file);
  if (wantsPay(location.hash)) followLink();
  passkeys = await canPasskey();
  const wantsGuest = location.hash === '#guest'; // the homepage button
  if (wantsGuest) history.replaceState(history.state, '', location.pathname);
  const wantsNew = location.hash === '#create';
  if (wantsNew) history.replaceState(history.state, '', location.pathname);
  if (location.hash === '#install') { if (!isInstalled) return installScreen(); history.replaceState(history.state, '', location.pathname); }
  if (!hasVault()) return wantsGuest ? await startGuest() : wantsNew && !(isApple && !isInstalled) ? createWallet() : welcome(); // iPhones see the install tip first
  if (vaultMode() === 'device') { let p; try { p = await openVault(); } catch (e) { return lockScreen(e.message); } return await begin(p); }
  const phrase = await unlocked.get();
  if (phrase) await begin(phrase); else lockScreen();
})().catch(e => card(h('h1', {}, 'SendBloc couldn’t start'), h('p', { class: 'error' }, e.message), btn('Try again', () => restart(), 'primary')));
