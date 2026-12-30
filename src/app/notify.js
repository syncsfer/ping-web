// Alerts for messages that arrive while SendBloc is running but not being looked at. They're made on this device and never
// contain message text. Alerts for when it's closed are in push.js and are turned on separately.
import { isApple, isExtension } from './platform.js';
import { canPush } from './push.js';
export const canAlert = isExtension || ((!isApple || canPush) && 'Notification' in window && 'serviceWorker' in navigator);
export const mayAlert = () => canAlert && (isExtension || Notification.permission === 'granted');
export const alertsOn = () => mayAlert() && localStorage.alerts !== 'off';
export async function turnOnAlerts() {
  if (!isExtension && await Notification.requestPermission() !== 'granted') return false;
  localStorage.alerts = 'on';
  return true;
}
const ID = 'open'; // the extension's background worker uses another id for its own alerts
let waiting = [], target = null, timer;
export function alertAbout(conv, describe) {
  if (!alertsOn()) return;
  waiting.push(conv);
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!waiting.length) return;
    const convs = [...new Set(waiting)], message = describe(waiting.length, convs);
    target = convs.length === 1 ? convs[0] : null;
    await display(message);
  }, 500);
}
// For calls, which can't wait.
export function alertNow(conv, message) { if (alertsOn()) { target = conv; return display(message); } }
async function display(message) {
  try {
    if (isExtension) chrome.notifications.create(ID, { type: 'basic', iconUrl: 'icon-128.png', title: 'SendBloc', message });
    else await (await navigator.serviceWorker.ready).showNotification('SendBloc', { body: message, tag: ID, data: Date.now(), renotify: true, icon: '/app/icon-192.png' }).then(async () => { for (const n of await (await navigator.serviceWorker.ready).getNotifications({ tag: 'push' })) n.close(); });
  } catch {}
}
export async function clearAlerts() {
  waiting = []; clearTimeout(timer);
  try {
    if (isExtension) chrome.notifications.clear(ID);
    else for (const n of await (await navigator.serviceWorker?.getRegistration('/app/'))?.getNotifications() || []) n.close();
  } catch {}
}
export function onAlertClick(open) {
  if (isExtension) chrome.notifications.onClicked.addListener(async id => {
    if (id !== ID) return;
    const tab = await chrome.tabs.getCurrent();
    if (tab) { chrome.tabs.update(tab.id, { active: true }); chrome.windows.update(tab.windowId, { focused: true }); }
    open(target); clearAlerts();
  });
  else navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'alert-clicked') open(target); });
}
