// ═══════════════════════════════════════════════════
// sendbloc-reactive.js
// Drop-in: <script src="sendbloc-reactive.js"></script>
// Place AFTER the existing <script> block or replace it
// ═══════════════════════════════════════════════════
(() => {
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// ── TOAST ──
function toast(msg, type='info') {
  document.querySelectorAll('.sb-toast').forEach(t => t.remove());
  const c = { success:'#00d68f', error:'#e74c3c', info:'#627eea' };
  const el = document.createElement('div');
  el.className = 'sb-toast';
  el.style.cssText = `position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--surface,#fff);border:1px solid var(--border,#eee);border-radius:14px;padding:12px 20px;box-shadow:0 8px 30px rgba(0,0,0,.12);z-index:999;display:flex;align-items:center;gap:8px;font-size:14px;font-weight:500;animation:fadeUp .3s ease`;
  el.innerHTML = `<div style="width:8px;height:8px;border-radius:50%;background:${c[type]||c.info};flex-shrink:0"></div>${msg}`;
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity='0'; el.style.transition='opacity .3s'; setTimeout(() => el.remove(), 300); }, 3000);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeContactPicker(); closeEmojiPicker(); } });
const contacts = [
  { n:'Maya', a:'sb1q4k...5f8a', c:'#627eea,#3b5998' },
  { n:'Leo', a:'sb1q8z...9c3v', c:'#00d68f,#00a86e' },
  { n:'Nora', a:'sb1q3e...7d6x', c:'#f7931a,#e2820e' },
  { n:'Sam', a:'sb1q5c...7l2e', c:'#0052ff,#003dcf' },
];
// ── 5. CONTACT PICKER (To selector) ──
let cpOpen = false;
$$('.card-selector')[1]?.addEventListener('click', e => { e.stopPropagation(); toggleContactPicker(); });
function toggleContactPicker() {
  if (cpOpen) return closeContactPicker();
  cpOpen = true;
  const parent = $$('.card-input')[1];
  if (!parent) return;
  parent.style.position = 'relative';
  const p = document.createElement('div');
  p.id = 'sbCP';
  p.style.cssText = 'position:absolute;top:calc(100% + 4px);left:0;right:0;background:var(--surface);border:1px solid var(--border);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.12);z-index:50;padding:8px;animation:fadeUp .15s ease;max-height:220px;overflow-y:auto';
  p.innerHTML = contacts.map(c => `<div class="sb-cp-row sb-hover" data-n="${c.n}" data-a="${c.a}" style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;cursor:pointer;transition:background .15s">
    <div style="width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,${c.c});display:flex;align-items:center;justify-content:center;font-size:10px;color:#fff;font-weight:700">${c.n.slice(0,2).toUpperCase()}</div>
    <div style="flex:1"><div style="font-size:13px;font-weight:600">${c.n}</div></div>
  </div>`).join('');
  parent.appendChild(p);
  p.querySelectorAll('.sb-cp-row').forEach(r => r.addEventListener('click', () => { selectContact(r.dataset.n, r.dataset.a); closeContactPicker(); }));
  setTimeout(() => document.addEventListener('click', cpOutside), 10);
}
function closeContactPicker() { cpOpen = false; $('#sbCP')?.remove(); document.removeEventListener('click', cpOutside); }
function cpOutside(e) { if (!e.target.closest('#sbCP') && !e.target.closest('.card-selector')) closeContactPicker(); }
// ── 6. CARD TABS (Send / Group / QR Code) ──
$$('.card-tab').forEach(t => {
  t.addEventListener('click', () => {
    $$('.card-tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    const tab = t.textContent.trim();
    if (tab === 'Send') showSend();
    else if (tab === 'Group') showGroup();
    else if (tab === 'QR Code') showQR();
  });
});
function moved() { const c = $('#cardCta'); if (c) { c.run = null; c.style.opacity = '1'; } } // stops a demo that is still running
function showSend() {
  moved();
  $$('.card-input,.card-divider,.card-message').forEach(el => el.style.display = '');
  $('#sbCustom')?.remove();
  refreshCta();
}
function showGroup() {
  hideFields();
  injectCustom(`
    <div style="padding:16px">
      <input id="sbGrpName" placeholder="Group name..." style="width:100%;font-size:15px;padding:12px 16px;background:var(--bg-input);border:1px solid var(--border);border-radius:12px;margin-bottom:12px;font-family:var(--font);color:var(--text);outline:none"/>
      <div style="font-size:13px;color:var(--text3);margin-bottom:8px;font-weight:500">Select members</div>
      <div style="display:flex;flex-direction:column;gap:6px;max-height:200px;overflow-y:auto">
        ${contacts.map(c => `<label class="sb-edge" style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--bg-input);border:1px solid var(--border);border-radius:10px;cursor:pointer;transition:border-color .15s">
          <input type="checkbox" class="sb-gc" style="accent-color:var(--accent);width:16px;height:16px"/>
          <div style="width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,${c.c});display:flex;align-items:center;justify-content:center;font-size:10px;color:#fff;font-weight:700">${c.n.slice(0,2).toUpperCase()}</div>
          <div style="flex:1"><div style="font-size:13px;font-weight:600">${c.n}</div><div style="font-size:11px;color:var(--text3);font-family:var(--mono)">${c.a}</div></div>
        </label>`).join('')}
      </div>
    </div>`);
  const cta = $('#cardCta');
  cta.className = 'card-cta card-cta-send';
  cta.textContent = 'Create Encrypted Group';
  cta.onclick = async () => {
    if (!$('#sbGrpName')?.value.trim()) { toast('Enter a group name', 'error'); return; }
    if ($$('.sb-gc:checked').length < 2) { toast('Select at least 2 members', 'error'); return; }
    await finishDemo(cta, 'Demo group ready');
  };
}
function showQR() {
  hideFields();
  const pattern = [1,1,1,0,1,0,1,0,1,1,1,1,0,1,0,0,1,0,1,1,0,1,1,1,1,0,1,1,1,0,1,1,1,0,0,0,0,1,0,1,0,0,0,0,1,0,1,1,0,1,0,1,1,0,1,0,1,0,0,1,2,1,0,0,1,0,1,0,1,1,0,1,0,1,1,0,1,0,0,0,0,1,0,1,0,0,0,0,1,1,1,0,1,1,0,0,1,1,1,1,0,1,0,0,1,1,1,1,0,1,1,1,1,0,1,0,1,0,1,1,1];
  injectCustom(`
    <div style="padding:24px;text-align:center">
      <div style="margin:0 auto;width:180px;height:180px;background:var(--bg-input);border:1px solid var(--border);border-radius:16px;display:grid;grid-template-columns:repeat(11,1fr);gap:1px;padding:12px;overflow:hidden;margin-bottom:16px">
        ${pattern.map(v => `<div style="border-radius:1.5px;background:${v===2?'var(--accent)':v===1?'var(--text)':'transparent'}"></div>`).join('')}
      </div>
      <div style="font-family:var(--mono);font-size:13px;color:var(--text2);word-break:break-all;max-width:240px;margin:0 auto 8px">sb1q7x...2d4e</div>
      <div style="font-size:13px;color:var(--text3)">Sample only. Your own code is created in the app.</div>
    </div>`);
  const cta = $('#cardCta');
  cta.className = 'card-cta card-cta-send';
  cta.textContent = 'Get Your Contact Code';
  cta.onclick = openApp;
}
// On a phone the card can be off the screen when something further down opens it.
function showCard() { const r = $('#appCard').getBoundingClientRect(); if (r.top < 72 || r.bottom > innerHeight) $('#appCard').scrollIntoView({ block: r.height < innerHeight - 90 ? 'center' : 'start' }); }
function hideFields() { moved(); $$('.card-input,.card-divider,.card-message').forEach(el => el.style.display = 'none'); }
function injectCustom(html) {
  $('#sbCustom')?.remove();
  const d = document.createElement('div'); d.id = 'sbCustom'; d.innerHTML = html;
  const cta = $('#cardCta');
  cta.parentElement.insertBefore(d, cta);
}
// ── 7. MESSAGE ACTIONS (emoji) ──
const msgBtns = $$('.card-msg-action');
// Emoji picker
msgBtns[0]?.addEventListener('click', e => { e.stopPropagation(); toggleEmojiPicker(); });
function toggleEmojiPicker() {
  if ($('#sbEmoji')) { closeEmojiPicker(); return; }
  const emojis = ['👍','❤️','🔥','😂','🚀','💯','🎉','😍','🤝','⚡','🧠','💎','🦄','✅','👀','🙏'];
  const p = document.createElement('div');
  p.id = 'sbEmoji';
  p.style.cssText = 'position:absolute;bottom:48px;left:0;background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.12);padding:8px;display:grid;grid-template-columns:repeat(8,1fr);gap:2px;z-index:20;animation:fadeUp .12s ease';
  emojis.forEach(em => {
    const b = document.createElement('button');
    b.textContent = em;
    b.style.cssText = 'font-size:20px;padding:6px;border:none;background:none;border-radius:8px;cursor:pointer;transition:background .12s';
    b.onmouseover = () => b.style.background = 'var(--bg-input)';
    b.onmouseout = () => b.style.background = '';
    b.onclick = () => { const f = $('#msgField'); if (f) f.value += em; closeEmojiPicker(); };
    p.appendChild(b);
  });
  const area = $('.card-message');
  if (area) { area.style.position = 'relative'; area.appendChild(p); }
  setTimeout(() => document.addEventListener('click', emojiOutside), 10);
}
function closeEmojiPicker() { $('#sbEmoji')?.remove(); document.removeEventListener('click', emojiOutside); }
function emojiOutside(e) { if (!e.target.closest('#sbEmoji') && !e.target.closest('.card-msg-action')) closeEmojiPicker(); }
// ── 8. DEMO PANELS ──
function demoSend() { showSend(); $$('.card-tab')[0]?.click(); }
function showContacts() {
  hideFields();
  injectCustom(`<div style="padding:12px">
    <input id="sbFilterC" placeholder="Search contacts..." style="width:100%;padding:10px 14px;border-radius:10px;background:var(--bg-input);border:1px solid var(--border);font-size:14px;color:var(--text);margin-bottom:10px;font-family:var(--font);outline:none"/>
    <div id="sbCList" style="display:flex;flex-direction:column;gap:4px;max-height:260px;overflow-y:auto">
      ${contacts.map(cRow).join('')}
    </div>
  </div>`);
  $('#sbFilterC')?.addEventListener('input', e => {
    const q = e.target.value.toLowerCase();
    const f = contacts.filter(c => c.n.toLowerCase().includes(q) || c.a.includes(q));
    const el = $('#sbCList');
    el.innerHTML = f.length ? f.map(cRow).join('') : '<div style="padding:20px;text-align:center;color:var(--text3);font-size:13px">No contacts found</div>';
    el.querySelectorAll('.sb-crow').forEach(r => r.addEventListener('click', () => {
      selectContact(r.dataset.n, r.dataset.a);
      demoSend();
    }));
  });
  $('#sbCList')?.querySelectorAll('.sb-crow').forEach(r => r.addEventListener('click', () => {
    selectContact(r.dataset.n, r.dataset.a);
    demoSend();
  }));
  const cta = $('#cardCta'); cta.className = 'card-cta card-cta-connect'; cta.textContent = '+ Add New Contact'; cta.onclick = () => { toast('In the app, paste a contact code or open an invite link', 'info'); };
}
function cRow(c) {
  return `<div class="sb-crow sb-hover" data-n="${c.n}" data-a="${c.a}" style="display:flex;align-items:center;gap:10px;padding:10px;border-radius:10px;cursor:pointer;transition:background .15s">
    <div style="width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,${c.c});display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;font-weight:700">${c.n.slice(0,2).toUpperCase()}</div>
    <div style="flex:1"><div style="font-size:14px;font-weight:600">${c.n}</div><div style="font-size:11px;color:var(--text3);font-family:var(--mono)">${c.a}</div></div>
  </div>`;
}
function showGroups() {
  hideFields();
  const groups = [
    { n:'DeFi Devs', m:12, c:'#fc72ff,#ff2df1' },
    { n:'DAO Governance', m:8, c:'#627eea,#3b5998' },
    { n:'Privacy Research', m:5, c:'#00d68f,#00a86e' },
  ];
  injectCustom(`<div style="padding:12px;display:flex;flex-direction:column;gap:6px;max-height:300px;overflow-y:auto">
    ${groups.map(g => `<div class="sb-edge" style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:12px;background:var(--bg-input);border:1px solid var(--border)">
      <div style="width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,${g.c});display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;font-weight:700">${g.n.slice(0,2).toUpperCase()}</div>
      <div style="flex:1"><div style="font-size:14px;font-weight:600">${g.n}</div><div style="font-size:12px;color:var(--text3)">${g.m} members · Encrypted</div></div>
    </div>`).join('')}
  </div>`);
  const cta = $('#cardCta'); cta.className = 'card-cta card-cta-send'; cta.textContent = '+ Create New Group';
  cta.onclick = () => { demoSend(); setTimeout(() => $$('.card-tab')[1]?.click(), 50); };
}
// ── 9. "VIEW ALL" TRENDING LINK ──
$('.trending-link')?.addEventListener('click', e => { e.preventDefault(); showContacts(); showCard(); });
// ── 10. TRENDING CARD CLICKS (fix group card) ──
$$('.trending-card').forEach(card => {
  card.style.cursor = 'pointer';
  card.addEventListener('click', () => {
    const name = card.querySelector('.trending-name')?.textContent;
    const addr = card.querySelector('.trending-addr')?.textContent;
    if (addr?.includes('members')) {
      showGroups(); showCard();
    } else if (name && addr) {
      demoSend();
      selectContact(name, addr); showCard();
    }
  });
});
// ── 11. MOBILE MENU ──
$('.nav-mobile')?.addEventListener('click', e => {
  const button = e.currentTarget, close = () => { $('#sbMobileNav')?.remove(); button.setAttribute('aria-expanded', 'false'); };
  if ($('#sbMobileNav')) return close();
  const outside = x => { if (x.type === 'resize' ? innerWidth > 768 : x.type === 'keydown' ? x.key === 'Escape' : !x.target.closest('#sbMobileNav,.nav-mobile')) { close(); if (x.type === 'keydown') button.focus(); } if (!$('#sbMobileNav')) ['click', 'keydown', 'resize'].forEach(t => removeEventListener(t, outside)); };
  ['click', 'keydown', 'resize'].forEach(t => addEventListener(t, outside));
  const drawer = document.createElement('div');
  drawer.id = 'sbMobileNav';
  drawer.style.cssText = 'position:fixed;top:72px;left:12px;right:12px;background:var(--surface);border-radius:20px;box-shadow:0 12px 40px rgba(20,24,60,.18);z-index:99;padding:8px;display:grid';
  $$('.nav-tab').forEach(t => { const a = t.cloneNode(true); a.style.cssText = 'padding:14px 16px;font-size:17px;color:var(--text)'; a.addEventListener('click', close); drawer.appendChild(a); });
  document.querySelector('nav').after(drawer); button.setAttribute('aria-expanded', 'true');
});
// ── 12. DEMO BUTTON ──
// Nothing here sends a message. The demo always ends by pointing at the real app.
function openApp() { location.href = '/app/'; }
async function finishDemo(cta, done) {
  cta.onclick = null;
  cta.innerHTML = spinner() + ' Running demo...'; cta.style.opacity = '.7';
  const run = cta.run = {}; await sleep(1200);
  if (cta.run !== run) return; // they've moved on
  cta.style.opacity = '1';
  cta.innerHTML = check() + ' ' + done + '. Open the App';
  cta.onclick = openApp;
}
function refreshCta() {
  const cta = $('#cardCta');
  if (!cta) return;
  moved();
  if (!$('#toField')?.value.trim()) {
    cta.className = 'card-cta card-cta-connect';
    cta.textContent = 'Select a Recipient';
    cta.onclick = e => { e.stopPropagation(); toggleContactPicker(); };
  } else {
    cta.className = 'card-cta card-cta-send';
    cta.textContent = 'Try Sending a Message';
    cta.onclick = () => {
      if (!$('#msgField')?.value.trim()) { $('#msgField')?.focus(); return; }
      finishDemo(cta, 'Demo complete, nothing was sent');
    };
  }
}
refreshCta();
// Update CTA when To field changes
const picker = $$('.card-selector')[1], unpicked = picker.innerHTML;
$('#toField')?.addEventListener('input', e => { if (e.isTrusted) { picker.innerHTML = unpicked; picker.classList.add('card-selector-empty'); } refreshCta(); }); // typing over a picked person
// ── SVG HELPERS ──
function spinner() { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="animation:spin .8s linear infinite"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>'; }
function check() { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>'; }
// ── KEYBOARD ──
const reach = () => [$$('.card-selector')[1], ...$$('.card-tab,.trending-card,.sb-crow,.sb-cp-row')].forEach(el => { if (!el.hasAttribute('tabindex')) { el.tabIndex = 0; el.setAttribute('role', 'button'); } });
reach(); new MutationObserver(reach).observe(document.querySelector('main'), { childList: true, subtree: true });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button]')) { e.preventDefault(); e.target.click(); } });
})();
