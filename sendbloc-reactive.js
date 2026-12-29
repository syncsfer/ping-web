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
// ── 2. SEARCH MODAL (nav-search + "/" key) ──
let searchOpen = false;
$('.nav-search')?.addEventListener('click', openSearch);
document.addEventListener('keydown', e => {
  if (e.key === '/' && !['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)) { e.preventDefault(); openSearch(); }
  if (e.key === 'Escape') { closeSearch(); closeContactPicker(); closeEmojiPicker(); }
});
const contacts = [
  { n:'Maya', a:'sb1q4k...5f8a', c:'#627eea,#3b5998' },
  { n:'Leo', a:'sb1q8z...9c3v', c:'#00d68f,#00a86e' },
  { n:'Nora', a:'sb1q3e...7d6x', c:'#f7931a,#e2820e' },
  { n:'Sam', a:'sb1q5c...7l2e', c:'#0052ff,#003dcf' },
];
function openSearch() {
  if (searchOpen) return;
  searchOpen = true;
  const ov = document.createElement('div');
  ov.id = 'sbSearch';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);backdrop-filter:blur(4px);z-index:200;display:flex;align-items:flex-start;justify-content:center;padding-top:120px;animation:fadeIn .15s ease';
  ov.innerHTML = `<div style="width:480px;max-width:92vw;background:var(--surface);border:1px solid var(--border);border-radius:20px;box-shadow:0 20px 60px rgba(0,0,0,.15);overflow:hidden;animation:fadeUp .2s ease">
    <div style="padding:14px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text3)" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <input autofocus placeholder="Search contacts..." style="flex:1;font-size:15px;background:none;color:var(--text);border:none;outline:none;font-family:var(--font)" id="sbSearchIn"/>
      <button id="sbSearchX" style="padding:3px 10px;border-radius:6px;background:var(--bg-input);border:1px solid var(--border);font-size:11px;color:var(--text3);font-family:var(--mono);cursor:pointer">ESC</button>
    </div>
    <div id="sbSearchRes" style="max-height:300px;overflow-y:auto;padding:8px"><div style="padding:24px;text-align:center;color:var(--text3);font-size:14px">Type a name or contact code</div></div>
  </div>`;
  ov.addEventListener('click', e => { if (e.target === ov) closeSearch(); });
  document.body.appendChild(ov);
  $('#sbSearchX').addEventListener('click', closeSearch);
  setTimeout(() => $('#sbSearchIn')?.focus(), 50);
  $('#sbSearchIn')?.addEventListener('input', e => searchFilter(e.target.value));
}
function closeSearch() { searchOpen = false; $('#sbSearch')?.remove(); }
function searchFilter(q) {
  const box = $('#sbSearchRes');
  if (!box) return;
  if (!q.trim()) { box.innerHTML = '<div style="padding:24px;text-align:center;color:var(--text3);font-size:14px">Type a name or contact code</div>'; return; }
  const ql = q.toLowerCase();
  const hits = contacts.filter(c => c.n.toLowerCase().includes(ql) || c.a.includes(ql));
  if (hits.length) {
    box.innerHTML = hits.map(c => `<div class="sb-sr" data-n="${c.n}" data-a="${c.a}" style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;cursor:pointer;transition:background .15s" onmouseover="this.style.background='var(--bg-input)'" onmouseout="this.style.background=''">
      <div style="width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,${c.c});display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;font-weight:700">${c.n.slice(0,2).toUpperCase()}</div>
      <div style="flex:1"><div style="font-size:14px;font-weight:600">${c.n}</div><div style="font-size:12px;color:var(--text3);font-family:var(--mono)">${c.a}</div></div>
    </div>`).join('');
    box.querySelectorAll('.sb-sr').forEach(r => r.addEventListener('click', () => { selectContact(r.dataset.n, r.dataset.a); closeSearch(); }));
  } else if (/^sb1[0-9a-z]+$/i.test(q)) {
    box.innerHTML = `<div class="sb-sr" data-n="Unknown" data-a="${q.slice(0,10)}..." style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;cursor:pointer" onmouseover="this.style.background='var(--bg-input)'" onmouseout="this.style.background=''">
      <div style="width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--accent-dark));display:flex;align-items:center;justify-content:center;font-size:14px;color:#fff">?</div>
      <div style="flex:1"><div style="font-size:14px;font-weight:600">New contact</div><div style="font-size:12px;color:var(--text3);font-family:var(--mono)">${q.length>14?q.slice(0,6)+'...'+q.slice(-4):q}</div></div>
    </div>`;
    box.querySelector('.sb-sr')?.addEventListener('click', () => { selectContact('New contact', q.slice(0,10)+'...'); closeSearch(); });
  } else {
    box.innerHTML = '<div style="padding:24px;text-align:center;color:var(--text3);font-size:14px">No results found</div>';
  }
}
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
  p.innerHTML = contacts.map(c => `<div class="sb-cp-row" data-n="${c.n}" data-a="${c.a}" style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;cursor:pointer;transition:background .15s" onmouseover="this.style.background='var(--bg-input)'" onmouseout="this.style.background=''">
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
  t.removeAttribute('onclick'); // remove old inline handler
  t.addEventListener('click', () => {
    $$('.card-tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    const tab = t.textContent.trim();
    if (tab === 'Send') showSend();
    else if (tab === 'Group') showGroup();
    else if (tab === 'QR Code') showQR();
  });
});
function showSend() {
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
        ${contacts.map(c => `<label style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--bg-input);border:1px solid var(--border);border-radius:10px;cursor:pointer;transition:border-color .15s" onmouseover="this.style.borderColor='var(--accent)'" onmouseout="this.style.borderColor='var(--border)'">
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
function hideFields() { $$('.card-input,.card-divider,.card-message').forEach(el => el.style.display = 'none'); }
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
// ── 8. NAV TABS (Message / Explore / Contacts / Groups) ──
$$('.nav-tab').forEach(t => {
  t.addEventListener('click', () => {
    $$('.nav-tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    const tab = t.textContent.trim();
    if (tab === 'Message') { showSend(); $$('.card-tab')[0]?.click(); }
    else if (tab === 'Explore') showExplore();
    else if (tab === 'Contacts') showContacts();
    else if (tab === 'Groups') showGroups();
  });
});
function showExplore() {
  hideFields();
  injectCustom(`<div style="padding:40px 20px;text-align:center">
    <div style="font-size:40px;margin-bottom:12px">🔍</div>
    <div style="font-size:17px;font-weight:700;margin-bottom:6px">Explore</div>
    <div style="font-size:14px;color:var(--text2);line-height:1.5">Discover trending wallets, active groups, and popular channels on SendBloc.</div>
  </div>`);
  const cta = $('#cardCta'); cta.className = 'card-cta card-cta-connect'; cta.textContent = 'Coming Soon'; cta.onclick = () => {};
}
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
    const f = contacts.filter(c => c.n.includes(q) || c.a.includes(q));
    const el = $('#sbCList');
    el.innerHTML = f.length ? f.map(cRow).join('') : '<div style="padding:20px;text-align:center;color:var(--text3);font-size:13px">No contacts found</div>';
    el.querySelectorAll('.sb-crow').forEach(r => r.addEventListener('click', () => {
      selectContact(r.dataset.n, r.dataset.a);
      $$('.nav-tab')[0]?.click();
    }));
  });
  $('#sbCList')?.querySelectorAll('.sb-crow').forEach(r => r.addEventListener('click', () => {
    selectContact(r.dataset.n, r.dataset.a);
    $$('.nav-tab')[0]?.click();
  }));
  const cta = $('#cardCta'); cta.className = 'card-cta card-cta-connect'; cta.textContent = '+ Add New Contact'; cta.onclick = () => { toast('In the app, paste a contact code or open an invite link', 'info'); };
}
function cRow(c) {
  return `<div class="sb-crow" data-n="${c.n}" data-a="${c.a}" style="display:flex;align-items:center;gap:10px;padding:10px;border-radius:10px;cursor:pointer;transition:background .15s" onmouseover="this.style.background='var(--bg-input)'" onmouseout="this.style.background=''">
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
    ${groups.map(g => `<div style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:12px;background:var(--bg-input);border:1px solid var(--border);cursor:pointer;transition:border-color .15s" onmouseover="this.style.borderColor='var(--accent)'" onmouseout="this.style.borderColor='var(--border)'">
      <div style="width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,${g.c});display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;font-weight:700">${g.n.slice(0,2).toUpperCase()}</div>
      <div style="flex:1"><div style="font-size:14px;font-weight:600">${g.n}</div><div style="font-size:12px;color:var(--text3)">${g.m} members · Encrypted</div></div>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text3)" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
    </div>`).join('')}
  </div>`);
  const cta = $('#cardCta'); cta.className = 'card-cta card-cta-send'; cta.textContent = '+ Create New Group';
  cta.onclick = () => { $$('.nav-tab')[0]?.click(); setTimeout(() => $$('.card-tab')[1]?.click(), 50); };
}
// ── 9. "VIEW ALL" TRENDING LINK ──
$('.trending-link')?.addEventListener('click', e => { e.preventDefault(); $$('.nav-tab')[2]?.click(); });
// ── 10. TRENDING CARD CLICKS (fix group card) ──
$$('.trending-card').forEach(card => {
  card.style.cursor = 'pointer';
  card.addEventListener('click', () => {
    const name = card.querySelector('.trending-name')?.textContent;
    const addr = card.querySelector('.trending-addr')?.textContent;
    if (addr?.includes('members')) {
      $$('.nav-tab')[3]?.click(); // go to Groups
    } else if (name && addr) {
      $$('.nav-tab')[0]?.click();
      setTimeout(() => selectContact(name, addr), 50);
    }
  });
});
// ── 11. MOBILE HAMBURGER ──
$('.nav-mobile')?.addEventListener('click', () => {
  let drawer = $('#sbMobileNav');
  if (drawer) { drawer.remove(); return; }
  drawer = document.createElement('div');
  drawer.id = 'sbMobileNav';
  drawer.style.cssText = 'position:fixed;top:72px;left:0;right:0;background:var(--surface);border-bottom:1px solid var(--border);box-shadow:0 8px 30px rgba(0,0,0,.08);z-index:99;padding:8px 16px;animation:fadeUp .15s ease;display:flex;flex-direction:column;gap:2px';
  ['Message','Explore','Contacts','Groups'].forEach(t => {
    const a = document.createElement('div');
    a.textContent = t;
    a.style.cssText = 'padding:12px 16px;border-radius:10px;font-size:15px;font-weight:500;cursor:pointer;transition:background .15s';
    a.onmouseover = () => a.style.background = 'var(--bg-input)';
    a.onmouseout = () => a.style.background = '';
    a.onclick = () => { $$('.nav-tab').forEach((nt,i) => { if (nt.textContent.trim()===t) nt.click(); }); drawer.remove(); };
    drawer.appendChild(a);
  });
  document.body.appendChild(drawer);
});
// ── 12. DEMO BUTTON ──
// Nothing here sends a message. The demo always ends by pointing at the real app.
function openApp() { location.href = '/app/'; }
async function finishDemo(cta, done) {
  cta.onclick = null;
  cta.innerHTML = spinner() + ' Running demo...'; cta.style.opacity = '.7';
  await sleep(1200);
  cta.style.opacity = '1';
  cta.innerHTML = check() + ' ' + done + '. Open the App';
  cta.onclick = openApp;
}
function refreshCta() {
  const cta = $('#cardCta');
  if (!cta) return;
  cta.style.opacity = '1';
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
$('#toField')?.addEventListener('input', refreshCta);
// ── SVG HELPERS ──
function spinner() { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="animation:spin .8s linear infinite"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>'; }
function check() { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>'; }
})();
