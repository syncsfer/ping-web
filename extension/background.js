// Opens SendBloc in Chrome's side panel and checks for new messages once a minute.
// It holds only a mailbox token. Decryption happens in the panel after you unlock it.
const API = '__SITE__/api/v1';
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
function schedule() { chrome.alarms.create('check', { periodInMinutes: 1 }); }
chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);

async function check() {
  const { bg, notified } = await chrome.storage.local.get(['bg', 'notified']);
  const open = await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL', 'TAB'] });
  if (!bg || open.length) return;
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'inbox', ...bg }) });
  if (!r.ok) return;
  const fresh = (await r.json()).items.filter(i => !i.quiet);
  await chrome.action.setBadgeText({ text: fresh.length ? String(fresh.length) : '' });
  const last = fresh.at(-1)?.id;
  if (last && last !== notified) {
    await chrome.storage.local.set({ notified: last });
    chrome.notifications.create('new', { type: 'basic', iconUrl: 'icon-128.png', title: 'SendBloc', message: 'New encrypted message' });
  }
}
chrome.alarms.onAlarm.addListener(() => check().catch(() => {}));
chrome.storage.onChanged.addListener(c => { if (c.bg) chrome.action.setBadgeText({ text: '' }); });
chrome.notifications.onClicked.addListener(() => { chrome.notifications.clear('new'); chrome.tabs.create({ url: 'index.html' }); });
