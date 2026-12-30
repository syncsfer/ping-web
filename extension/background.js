// Opens SendBloc in Chrome's side panel and checks the relays for new messages once a minute.
// It holds only mailbox labels. Decryption happens in the panel after you unlock it.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
function schedule() { chrome.alarms.create('check', { periodInMinutes: 1 }); }
chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);

function ask(url, bg, found) {
  return new Promise(done => {
    let left = 0, ws; try { ws = new WebSocket(url); } catch { return done(); }
    const t = setTimeout(() => ws.close(), 8000);
    ws.onclose = ws.onerror = () => { clearTimeout(t); done(); };
    ws.onopen = () => { for (let i = 0; i < bg.boxes.length; i += 100) { left++; ws.send(JSON.stringify(['REQ', 'c' + i, { kinds: [1059], '#p': bg.boxes.slice(i, i + 100), since: bg.since }])); } };
    ws.onmessage = e => {
      const [type, , ev] = JSON.parse(e.data);
      if (type === 'EVENT' && ev?.kind === 1059 && found.size < 1000 && ev.tags?.some(t => t[0] === 'p' && bg.boxes.includes(t[1]))) { const id = String(ev.id).slice(0, 20); if (!bg.seen.includes(id)) found.add(id); }
      if ((type === 'EOSE' || type === 'CLOSED') && --left <= 0) ws.close();
    };
  });
}
async function check() {
  const { bg, notified = 0 } = await chrome.storage.local.get(['bg', 'notified']);
  const open = await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL', 'TAB'] });
  if (!bg || open.length) return;
  const found = new Set();
  await Promise.all(bg.relays.map(u => ask(u, bg, found)));
  await chrome.action.setBadgeText({ text: found.size ? String(found.size) : '' });
  if (found.size > notified && !bg.silent) chrome.notifications.create('new', { type: 'basic', iconUrl: 'icon-128.png', title: 'SendBloc', message: 'New encrypted message' });
  if (found.size) await chrome.storage.local.set({ notified: Math.max(found.size, notified) });
}
chrome.alarms.onAlarm.addListener(() => check().catch(() => {}));
chrome.storage.onChanged.addListener(c => { if (c.bg) { chrome.action.setBadgeText({ text: '' }); chrome.storage.local.set({ notified: 0 }); } });
chrome.notifications.onClicked.addListener(id => { if (id !== 'new') return; chrome.notifications.clear('new'); chrome.tabs.create({ url: 'index.html' }); });
