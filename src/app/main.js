import QR from 'qrcode';
import * as C from './crypto.js';
import { Chat, MAX_GROUP } from './chat.js';
import { api, isExtension, isApple, isInstalled, unlocked, shareWithBackground, SITE } from './platform.js';

const root = document.getElementById('app');
let chat, view = null, sheet = null;

// Text is always set as text nodes, never parsed as HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}
const btn = (label, onclick, cls = '', props = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...props }, label);
const icon = (label, char, onclick, cls = '') => h('button', { type: 'button', class: 'icon ' + cls, 'aria-label': label, title: label, onclick }, char);
const show = (...kids) => root.replaceChildren(...kids);
const short = a => { const c = C.checksum(a); return c.slice(0, 6) + '…' + c.slice(-4); };
const personName = a => a === chat.me.address ? 'You' : chat.convs[a]?.name || short(a);
const convName = id => id.startsWith('g:') ? chat.convs[id].name : personName(id);
const time = ts => { const d = new Date(ts), t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
function avatar(id) {
  const hue = parseInt(id.replace(/^g:|^0x/, '').slice(0, 4), 16) % 360;
  const el = h('span', { class: 'avatar', 'aria-hidden': 'true' }, id.startsWith('g:') ? '#' : (chat.convs[id]?.name || id.slice(2)).slice(0, 2).toUpperCase());
  el.style.background = `hsl(${hue} 55% 38%)`;
  return el;
}
let toastTimer;
function toast(text) {
  const t = document.getElementById('toast');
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
const newPassword = () => [
  field('Password for this device', { name: 'pw', type: 'password', minlength: 8, required: true, autocomplete: 'new-password' }, 'At least 8 characters. It unlocks SendBloc here and is never sent anywhere.'),
  field('Repeat password', { name: 'pw2', type: 'password', required: true, autocomplete: 'new-password' }),
];
function readPassword(f) {
  if (f.get('pw').length < 8) throw new Error('Use at least 8 characters.');
  if (f.get('pw') !== f.get('pw2')) throw new Error("The passwords don't match.");
  return f.get('pw');
}

// Onboarding
const card = (...kids) => show(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, h('img', { src: 'icon-192.png', alt: '', width: 56, height: 56 }), kids)));
function welcome() {
  const needsInstall = isApple && !isInstalled;
  card(h('h1', {}, 'Private messages, wallet to wallet'),
    h('p', {}, 'Your wallet address is your identity. No phone number and no email.'),
    needsInstall && h('div', { class: 'note' }, h('strong', {}, 'Install it first. '), 'In Safari tap Share, then “Add to Home Screen”, and open SendBloc from there. The installed app keeps its own data, so create your wallet inside it.'),
    btn('Create a new wallet', createWallet, 'primary'), btn('I have a recovery phrase', restore));
}
function createWallet() {
  const phrase = C.newPhrase(), words = phrase.split(' ');
  card(h('h1', {}, 'Write down these 12 words'),
    h('p', {}, 'They are the only way to get your account back or use it on another device. Nobody, including SendBloc, can recover them for you.'),
    h('ol', { class: 'phrase' }, words.map(w => h('li', {}, w))),
    btn('I wrote them down', () => confirmPhrase(phrase), 'primary'), btn('Back', welcome));
}
function confirmPhrase(phrase) {
  const words = phrase.split(' '), ask = [2, 6, 10];
  card(h('h1', {}, 'Check your words'), form([
    ask.map(i => field(`Word ${i + 1}`, { name: 'w' + i, required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' })), newPassword(),
  ], 'Finish', async f => {
    for (const i of ask) if (f.get('w' + i).trim().toLowerCase() !== words[i]) throw new Error(`Word ${i + 1} doesn't match.`);
    await finish(phrase, readPassword(f));
  }), btn('Show the words again', () => createWalletAgain(phrase)));
}
function createWalletAgain(phrase) {
  card(h('h1', {}, 'Your 12 words'), h('ol', { class: 'phrase' }, phrase.split(' ').map(w => h('li', {}, w))), btn('Continue', () => confirmPhrase(phrase), 'primary'));
}
function restore() {
  card(h('h1', {}, 'Use your recovery phrase'), h('p', {}, 'Enter the 12 words from SendBloc. Please don’t use the phrase of a wallet that holds money.'), form([
    field('Recovery phrase', { name: 'phrase', rows: 3, required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }), newPassword(),
  ], 'Continue', async f => {
    if (!C.validPhrase(f.get('phrase'))) throw new Error('That phrase isn’t valid. Check the spelling and order.');
    await finish(C.cleanPhrase(f.get('phrase')), readPassword(f));
  }), btn('Back', welcome));
}
async function finish(phrase, pw) {
  localStorage.setItem('vault', JSON.stringify(await C.lockPhrase(phrase, pw)));
  navigator.storage?.persist?.();
  await begin(phrase);
}
function lockScreen() {
  card(h('h1', {}, 'Welcome back'), form([
    field('Password', { name: 'pw', type: 'password', required: true, autocomplete: 'current-password', autofocus: true }),
  ], 'Unlock', async f => begin(await C.unlockPhrase(JSON.parse(localStorage.vault), f.get('pw')))),
  btn('Forgot password', () => {
    if (confirm('Remove SendBloc from this device? You need your 12 words to sign in again.')) { localStorage.removeItem('vault'); welcome(); }
  }));
}

// Two windows writing the same history would conflict, so one window is active at a time.
function claimWindow() {
  return new Promise(ok => navigator.locks.request('sendbloc', { steal: true }, () => { ok(); return new Promise(() => {}); }).catch(() => {
    chat?.stop(); chat = null;
    card(h('h1', {}, 'SendBloc is open in another window'), btn('Use it here', () => location.reload(), 'primary'));
  }));
}
async function begin(phrase) {
  await claimWindow();
  await unlocked.set(phrase);
  chat = new Chat(phrase, render);
  await chat.start();
  render(); followLink(); refreshPush();
}
async function lock() { chat.stop(); await unlocked.clear(); location.reload(); }

// Main screen
let drafts = {};
function render() {
  if (!chat) return;
  if (view && !chat.convs[view]) view = null;
  const oldBox = document.getElementById('text'), focused = oldBox && document.activeElement === oldBox;
  const sel = focused ? [oldBox.selectionStart, oldBox.selectionEnd] : null;
  const list = document.querySelector('.messages'), top = list && list.dataset.conv === view && list.scrollHeight - list.scrollTop - list.clientHeight > 80 ? list.scrollTop : null;
  const sideTop = document.querySelector('.convs')?.scrollTop || 0;
  show(h('div', { class: 'shell' + (view ? ' in-chat' : '') }, sidebar(), view ? conversation() : h('main', { class: 'empty' }, h('p', {}, 'Choose a conversation or start a new one.'))));
  document.querySelector('.convs').scrollTop = sideTop;
  const msgs = document.querySelector('.messages');
  if (msgs) msgs.scrollTop = top ?? msgs.scrollHeight;
  const box = document.getElementById('text');
  if (box) { grow(box); if (focused) { box.focus(); box.setSelectionRange(...sel); } }
  const unread = Object.values(chat.convs).reduce((n, c) => n + (c.state === 'blocked' ? 0 : c.unread), 0);
  document.title = (unread ? `(${unread}) ` : '') + 'SendBloc';
  if (navigator.setAppBadge) (unread ? navigator.setAppBadge(unread) : navigator.clearAppBadge()).catch(() => {});
}
function sidebar() {
  const last = id => chat.msgs[id]?.at(-1);
  const ids = Object.keys(chat.convs).filter(i => chat.convs[i].state !== 'blocked').sort((a, b) => (last(b)?.ts || 0) - (last(a)?.ts || 0));
  const row = id => { const c = chat.convs[id], m = last(id); return h('button', { type: 'button', class: 'conv' + (id === view ? ' on' : ''), onclick: () => go(id) }, avatar(id),
    h('span', { class: 'conv-main' }, h('span', { class: 'conv-top' }, h('b', {}, convName(id)), m && h('time', {}, time(m.ts))),
      h('span', { class: 'conv-last' }, c.state === 'request' ? 'Message request' : m ? (m.from === chat.me.address ? 'You: ' : '') + m.text : 'No messages yet')),
    c.unread > 0 && h('span', { class: 'count', 'aria-label': c.unread + ' unread' }, String(c.unread))); };
  return h('aside', { class: 'side' },
    h('header', {}, h('img', { src: 'icon-192.png', alt: '', width: 32, height: 32 }), h('strong', { class: 'grow' }, 'SendBloc'),
      icon('New conversation', '+', () => openSheet(newChat)), icon('Settings', '⚙', () => openSheet(settings))),
    chat.online === false && h('p', { class: 'offline', role: 'status' }, chat.error),
    h('div', { class: 'convs' }, ids.length ? ids.map(row) : h('div', { class: 'first' }, h('p', {}, 'Share your address with someone, or add theirs.'), btn('Share my address', () => openSheet(share), 'primary'), btn('Add someone', () => openSheet(newChat)))));
}
async function go(id) { view = id; await chat.openConv(id); render(); if (id && matchMedia('(hover:hover)').matches) document.getElementById('text')?.focus(); }
const grow = b => { b.style.height = 'auto'; b.style.height = Math.min(b.scrollHeight + 2, 140) + 'px'; };
function conversation() {
  const id = view, c = chat.convs[id], group = id.startsWith('g:');
  const send = async () => {
    const box = document.getElementById('text'), text = box.value.trim();
    if (!text) return;
    try { const p = chat.send(id, text); drafts[id] = ''; box.value = ''; render(); await p; } catch (e) { drafts[id] = text; render(); toast(e.message); }
  };
  const bubble = m => { const mine = m.from === chat.me.address; return h('div', { class: 'msg' + (mine ? ' mine' : '') },
    group && !mine && h('span', { class: 'who' }, personName(m.from)), h('p', {}, m.text),
    h('span', { class: 'meta' }, m.status === 'failed' ? h('button', { type: 'button', class: 'retry', onclick: () => chat.deliver(m) }, `Not sent. ${m.error || ''} Tap to retry`) : m.status === 'sending' ? 'Sending…' : time(m.ts) + (mine ? ' · Sent' : ''))); };
  const compose = c.state === 'request'
    ? h('div', { class: 'request' }, h('p', {}, group ? 'You were added to this group by someone not in your contacts.' : `${short(id)} isn’t in your contacts. They won’t know you’ve seen this.`),
      btn('Accept', () => chat.update(id, { state: 'ok' }), 'primary'), btn('Block', async () => { await chat.block(id); view = null; render(); }, 'danger'))
    : h('form', { class: 'compose', onsubmit: e => { e.preventDefault(); send(); } },
      h('textarea', { id: 'text', rows: 1, maxlength: 8000, placeholder: 'Encrypted message', 'aria-label': 'Message', value: drafts[id] || '',
        oninput: e => { drafts[id] = e.target.value; grow(e.target); },
        onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); send(); } } }),
      h('button', { class: 'btn primary send', type: 'submit' }, 'Send'));
  return h('main', { class: 'chat' },
    h('header', {}, icon('Back', '‹', () => go(null), 'back'), avatar(id), h('div', { class: 'grow' }, h('strong', {}, convName(id)), h('small', {}, group ? c.members.length + ' members' : short(id))), icon('Details', '⋯', () => openSheet(() => details(id)))),
    h('div', { class: 'messages', 'data-conv': id, role: 'log' }, h('p', { class: 'sealed' }, 'End-to-end encrypted. The server can’t read these messages.'), (chat.msgs[id] || []).map(bubble)), compose);
}

// Sheets
function openSheet(build) {
  sheet?.remove();
  sheet = h('dialog', { class: 'sheet', onclick: e => { if (e.target === sheet) sheet.close(); } });
  const content = build();
  sheet.append(h('div', { class: 'sheet-body' }, h('div', { class: 'sheet-top' }, h('h2', {}, content.title), icon('Close', '×', () => sheet.close())), content.body));
  document.body.append(sheet); sheet.showModal();
}
const closeSheet = () => sheet?.close();
function newChat(preset = '') {
  const people = Object.keys(chat.convs).filter(i => !i.startsWith('g:') && chat.convs[i].state === 'ok');
  return { title: 'New conversation', body: [
    form([field('Wallet address', { name: 'a', required: true, placeholder: '0x…', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', value: preset }), field('Name (only you see this)', { name: 'n', maxlength: 60, autocomplete: 'off' })], 'Start chat', async f => {
      const a = C.parseAddress(f.get('a'));
      if (!a) throw new Error('That address isn’t valid. Copy it again and paste it in full.');
      await chat.addContact(a, f.get('n').trim()); closeSheet(); await go(a);
    }), h('hr'), h('h3', {}, 'New group'),
    people.length < 2 ? h('p', { class: 'muted' }, 'Add at least two contacts to create a group.') : form([field('Group name', { name: 'n', required: true, maxlength: 60, autocomplete: 'off' }),
      h('div', { class: 'pick' }, people.map(p => h('label', {}, h('input', { type: 'checkbox', name: 'm', value: p }), avatar(p), personName(p))))], 'Create group', async f => {
      const m = f.getAll('m');
      if (m.length < 2) throw new Error('Choose at least two people.');
      if (m.length >= MAX_GROUP) throw new Error(`Groups can have up to ${MAX_GROUP} people.`);
      const id = await chat.addGroup(f.get('n').trim(), m); closeSheet(); await go(id);
    })] };
}
function share() {
  const a = C.checksum(chat.me.address), link = `${SITE}/app/#add=${a}`, cv = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR code with your SendBloc link' });
  QR.toCanvas(cv, link, { width: 220, margin: 2 });
  return { title: 'Your address', body: [cv, h('p', { class: 'addr' }, a), h('p', { class: 'muted' }, 'Anyone can scan this with their camera to message you.'), btn('Copy address', () => copy(a, 'Address'), 'primary'), btn('Copy invite link', () => copy(link, 'Link'))] };
}
function details(id) {
  const c = chat.convs[id], group = id.startsWith('g:');
  return { title: convName(id), body: [
    group ? h('ul', { class: 'members' }, c.members.map(m => h('li', {}, avatar(m), h('span', {}, personName(m), h('small', {}, short(m)))))) : [h('p', { class: 'addr' }, C.checksum(id)), btn('Copy address', () => copy(C.checksum(id), 'Address')),
      form([field('Name (only you see this)', { name: 'n', maxlength: 60, value: c.name, autocomplete: 'off' })], 'Save name', async f => { await chat.update(id, { name: f.get('n').trim() }); closeSheet(); })],
    btn('Clear messages on this device', async () => { if (confirm('Clear these messages from this device?')) { await chat.clear(id); closeSheet(); render(); } }),
    btn(group ? 'Leave and block group' : 'Block', async () => { if (confirm('Block this conversation and clear its messages here?')) { await chat.block(id); view = null; closeSheet(); render(); } }, 'danger')] };
}
function settings() {
  const blocked = Object.keys(chat.convs).filter(i => chat.convs[i].state === 'blocked');
  const reveal = h('div', {});
  return { title: 'Settings', body: [
    h('p', { class: 'addr' }, C.checksum(chat.me.address)), btn('Share my address', () => openSheet(share), 'primary'),
    pushSection(), h('h3', {}, 'Use another device'), h('p', { class: 'muted' }, 'Open SendBloc there and enter your 12 words. Messages from the last 30 days sync across. Names and blocks don’t.'),
    form([field('Password', { name: 'pw', type: 'password', required: true, autocomplete: 'current-password' })], 'Show my 12 words', async f => {
      const p = await C.unlockPhrase(JSON.parse(localStorage.vault), f.get('pw')); reveal.replaceChildren(h('ol', { class: 'phrase' }, p.split(' ').map(w => h('li', {}, w))));
    }), reveal,
    !isExtension && !isApple && [h('h3', {}, 'Chrome extension'), h('a', { class: 'btn', href: '/downloads/sendbloc-chrome.zip', download: true }, 'Download the extension')],
    blocked.length > 0 && [h('h3', {}, 'Blocked'), blocked.map(b => h('div', { class: 'line' }, h('span', { class: 'grow' }, convName(b)), btn('Unblock', async () => { await chat.update(b, { state: 'ok' }); openSheet(settings); })))],
    h('h3', {}, 'How it’s protected'), h('p', { class: 'muted' }, 'Messages are encrypted on your device with X25519 and AES-256-GCM and signed by your wallet. SendBloc’s server stores the encrypted copies for 30 days. It can’t read them or see the sender’s wallet, but it can see the recipient’s address, timing and IP addresses. If someone gets your 12 words, they can read any stored message. This is beta software and has not had an independent security audit.'),
    h('hr'), btn('Lock SendBloc', lock), btn('Delete account', removeAccount, 'danger')] };
}
async function removeAccount() {
  if (!confirm('Delete your encryption key and all stored messages from the server and this device? This can’t be undone.')) return;
  try { await dropPush(); await chat.deleteAccount(); } catch (e) { return toast(e.message); }
  localStorage.removeItem('vault'); await shareWithBackground(null); await unlocked.clear(); location.hash = ''; location.reload();
}

// Web push (website and home screen app). The extension uses its background worker instead.
const canPush = !isExtension && 'serviceWorker' in navigator && 'PushManager' in window;
const swReady = canPush && location.pathname.startsWith('/app') ? navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).then(() => navigator.serviceWorker.ready).catch(() => null) : null;
function pushSection() {
  if (isExtension) return [h('h3', {}, 'Notifications'), h('p', { class: 'muted' }, 'Chrome checks for new messages every minute while it’s open.')];
  const title = h('h3', {}, 'Notifications');
  if (!canPush) return [title, h('p', { class: 'muted' }, isApple && !isInstalled ? 'Add SendBloc to your Home Screen to get notifications.' : 'This browser doesn’t support notifications.')];
  if (Notification.permission === 'denied') return [title, h('p', { class: 'muted' }, 'Notifications are blocked in your browser or device settings.')];
  const on = Notification.permission === 'granted' && localStorage.push === '1';
  return [title, btn(on ? 'Turn off notifications' : 'Turn on notifications', async () => {
    try { on ? await dropPush() : await addPush(); toast(on ? 'Notifications off' : 'Notifications on'); openSheet(settings); } catch (e) { toast(e.message); }
  })];
}
async function addPush() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications weren’t allowed.');
  const sw = await swReady; if (!sw) throw new Error('Notifications aren’t available here.');
  const { key } = await api('pushkey');
  const raw = C.unb64(key.replace(/-/g, '+').replace(/_/g, '/'));
  const sub = await sw.pushManager.getSubscription() || await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
  if (!chat.token) await chat.signIn();
  await api('subscribe', { token: chat.token, sub: sub.toJSON() });
  localStorage.push = '1';
}
async function dropPush() {
  localStorage.removeItem('push');
  const sub = await (await swReady)?.pushManager.getSubscription();
  if (!sub) return;
  if (chat.token) await api('unsubscribe', { token: chat.token, endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
function refreshPush() { if (canPush && localStorage.push === '1' && Notification.permission === 'granted') addPush().catch(() => {}); }

function followLink() {
  const m = location.hash.match(/^#add=(0x[0-9a-fA-F]{40})$/);
  if (!m || !chat) return;
  history.replaceState(null, '', location.pathname);
  openSheet(() => newChat(m[1]));
}
addEventListener('hashchange', followLink);
document.addEventListener('visibilitychange', () => { if (!document.hidden && chat) { if (view) chat.openConv(view).then(render); chat.wake(); } });
addEventListener('online', () => chat?.wake());
addEventListener('pointerdown', () => { if (chat && Date.now() - chat.lastActivity > 60e3) chat.wake(); });

(async () => {
  const phrase = localStorage.vault && await unlocked.get();
  if (phrase) await begin(phrase); else if (localStorage.vault) lockScreen(); else welcome();
})().catch(e => card(h('h1', {}, 'SendBloc couldn’t start'), h('p', { class: 'error' }, e.message), btn('Try again', () => location.reload(), 'primary')));
