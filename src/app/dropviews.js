// The screens for Drop, for the person who sends a file and for the one who opens a link.
import QR from 'qrcode';
import { DROP_ENDS, linkOf, MAX_NOTE, Opening } from './drops.js';
import { MAX_FILE, size } from './files.js';

export function makeDrops(ui) {
  const { h, btn, drawn, openSheet, toast, form, field, saveAs, copy, ends, SITE } = ui, ICONS = new Proxy({}, { get: (_, k) => ui.ICONS[k] });
  const fileRow = (n, bytes) => h('p', { class: 'doc still' }, drawn(ICONS.file, 28), h('span', {}, h('b', {}, n), size(bytes))), url = d => `${SITE}/app/${linkOf(d)}`;
  const chips = (name, title, list, on) => h('fieldset', { class: 'plain' }, h('legend', {}, title), h('div', { class: 'pair chips' }, list.map(([label, v], i) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: i === on }), h('span', {}, label)))));
  const times = n => n === 1 ? 'Downloaded once' : `Downloaded ${n} times`, percent = n => `Getting it ready… ${Math.round((n || 0) * 100)}%`;
  const state = d => d.state === 'sending' ? percent(ui.chat.drops.moving[d.id]) : d.state === 'failed' ? 'Not sent' : d.state === 'over' ? [{ time: 'Ended', got: 'Downloaded, link ended' }[d.why] || 'Deleted', d.why !== 'got' && d.got.length > 0 && times(d.got.length).toLowerCase()].filter(Boolean).join(' · ') : `Ends ${ends(d.x)} · ${d.got.length ? times(d.got.length).toLowerCase() : 'not downloaded yet'}`;
  const live = build => { build.drops = true; openSheet(build); };

  const list = () => { ui.chat.drops.tick(true); live(() => {
    const all = ui.chat.drops.live, pick = h('input', { type: 'file', hidden: true, 'aria-label': 'Choose a file to drop', onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) offer(f); } });
    return { title: 'Drop', body: [h('p', {}, 'Send a file with a link that stops working. The other person doesn’t need an account.'), pick, btn('Choose a file', () => pick.click(), 'primary'),
      all.length > 0 && h('div', { class: 'who-list' }, all.map(d => h('button', { type: 'button', class: 'conv who-row' + (d.state === 'over' ? ' over' : ''), onclick: () => one(d.id) }, h('span', { class: 'conv-main' }, h('b', {}, d.n), h('span', { class: 'conv-last', 'data-drop': d.id }, state(d)))))),
      h('p', { class: 'muted' }, 'Up to 20 MB each. Files are locked on this device before they’re sent, and the key is only in the link. This list stays on this device.')] };
  }); };
  function offer(file) {
    if (file.size > MAX_FILE) return toast(`Files can be up to 20 MB. This one is ${size(file.size)}.`);
    const own = ui.chat, until = ui.until() || Infinity;
    openSheet(() => ({ title: 'Send with a link', body: [fileRow(file.name, file.size), form([
      chips('x', 'Ends after', DROP_ENDS, 1), chips('one', 'Works for', [['One download', 1], ['Any number', 0]], 0),
      field('Message (optional)', { name: 'w', rows: 2, maxlength: MAX_NOTE }),
      field('Password (optional)', { name: 'pw', type: 'password', autocomplete: 'new-password', maxlength: 200 }, 'Tell them the password some other way, not next to the link. It can’t be looked up later.')], 'Make the link', async f => {
      if (ui.chat !== own) throw new Error('You’ve switched to another identity. Choose the file again.');
      const d = await own.drops.add({ bytes: new Uint8Array(await file.arrayBuffer()), name: file.name, note: f.get('w'), x: Math.min(Date.now() + +f.get('x'), until), one: +f.get('one'), password: f.get('pw') }); one(d.id);
    }), h('p', { class: 'muted' }, 'It’s sent exactly as it is, with any hidden details it contains, such as where a photo was taken.')] }));
  }
  const one = id => { ui.chat.drops.tick(true); live(() => {
    const drops = ui.chat.drops, d = drops.find(id); if (!d) return { title: 'Drop', body: [h('p', {}, 'This isn’t here any more.'), btn('Back', list)] };
    const link = url(d), ready = d.state === 'ready', cv = ready && h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR code for this file' }); if (cv) QR.toCanvas(cv, link, { width: 220, margin: 2 });
    const give = async () => { try { await navigator.share({ title: 'SendBloc', text: 'I’ve sent you a file', url: link }); } catch (e) { if (e.name !== 'AbortError') copy(link, 'Link'); } };
    const again = d.state === 'failed' && drops.waiting[id];
    return { title: ready ? 'Your link is ready' : d.state === 'sending' ? 'Making your link' : 'Drop', body: [fileRow(d.n, d.size), cv, h('p', { role: 'status', 'data-drop': id }, state(d)),
      d.error && h('p', { class: 'error' }, d.error), d.state === 'sending' && h('p', { class: 'muted' }, 'Keep SendBloc open until the link is ready.' + (d.size > 4e6 ? ' This can take a minute or two.' : '')), again && btn('Try again', () => drops.send(d), 'primary'),
      ready && [navigator.share && btn('Share link', give, 'primary'), btn('Copy link', () => copy(link, 'Link'), navigator.share ? '' : 'primary'),
        h('p', { class: 'muted' }, `${d.one ? 'It works for one download.' : 'Anyone who has the link can download it.'} ${d.p ? 'They also need the password.' : 'Send it somewhere private, because whoever has it can open the file.'}`)],
      ['ready', 'sending'].includes(d.state) ? btn(ready ? 'Delete now' : 'Cancel', async () => { if (!ready || await ui.ask(`Delete “${d.n}”?`, 'Its link will stop working. Copies people have already downloaded stay with them.', 'Delete', 'danger')) await drops.end(d, 'gone'); }, 'danger') : btn('Remove from this list', async () => { try { await drops.remove(d); list(); } catch (e) { toast(e.message); } }),
      ready && h('details', {}, h('summary', {}, 'What happens when it ends'), h('p', { class: 'muted' }, 'SendBloc stops opening the link, and the relays holding the locked file are asked to delete it. They don’t have to. Someone who kept the link and has the skill to write their own program could still fetch a copy from a relay that didn’t delete it. A password makes that much harder.')), btn('Back', list)] };
  }); };

  // For whoever opens the link. Fills one element as it goes along.
  function receive(pool, link, done) {
    const at = h('div', { class: 'drop-in' }), open = new Opening(pool, link), put = (...kids) => at.replaceChildren(...kids.flat(9).filter(Boolean)), later = btn('Open SendBloc', done);
    const fail = (e, retry) => put(h('p', { role: 'alert' }, e.message), /connection|no longer available|arrived damaged/i.test(e.message) && retry && btn('Try again', retry, 'primary'), later);
    async function look() {
      put(h('p', { role: 'status' }, 'Looking for the file…'));
      try { const c = await open.look(); if (c) inside(c); else ask(); } catch (e) { fail(e, look); }
    }
    const ask = () => put(h('p', {}, 'This file has a password. The person who sent it can tell you what it is.'), form([field('Password', { name: 'pw', type: 'password', required: true, autocomplete: 'off' })], 'Continue', async f => {
      let c; try { c = await open.look(f.get('pw')); } catch (e) { return fail(e); } if (!c) throw new Error('That password isn’t right.'); inside(c); }));
    const inside = c => put(fileRow(c.f.n, c.f.s), c.w && h('blockquote', { class: 'drop-note' }, c.w), h('p', { class: 'muted' }, `Works until ${ends(c.x)}.` + (c.one ? ' You can download it once, so keep this page open until you’ve saved it.' : '')),
      btn('Download', () => get(c), 'primary'), h('p', { class: 'muted' }, 'Only open files you were expecting. SendBloc can’t see what’s inside or who sent it. The sender can see that it was downloaded, and when.'));
    async function get(c) {
      const say = h('p', { role: 'status' }, 'Downloading… 0%'); put(fileRow(c.f.n, c.f.s), say, h('p', { class: 'muted' }, 'Keep this page open.'));
      try {
        const bytes = await open.download(n => { say.textContent = `Downloading… ${Math.round(n * 100)}%`; }), save = () => saveAs(bytes, c.f.n, 'application/octet-stream');
        // Phones only open the share menu when someone has just tapped
        const tap = matchMedia('(pointer:coarse)').matches; if (!tap) save();
        put(fileRow(c.f.n, c.f.s), h('p', { role: 'status' }, tap ? 'It’s here and unlocked. Save it before you close this page.' : 'Downloaded and unlocked. Look in your downloads folder.'), btn(tap ? 'Save file' : 'Save it again', save, 'primary'), later);
      } catch (e) { fail(e, () => get(c)); }
    }
    look(); return at;
  }
  return { list, offer, receive, moved(d, n) { for (const el of document.querySelectorAll(`[data-drop="${d.id}"]`)) el.textContent = percent(n); } };
}
