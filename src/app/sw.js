const CACHE = 'sendbloc-__VERSION__';
const SHELL = ['/app/', '/app/app.js', '/app/media.js', '/app/style.css', '/app/outfit.woff2', '/app/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/app')) return;
  e.respondWith(fetch(e.request).catch(async () => await caches.match(e.request.mode === 'navigate' ? '/app/' : e.request) || Response.error()));
});
// An alert from someone's app, sent while SendBloc may be closed. It says only whether it's a message or a call.
self.addEventListener('push', e => e.waitUntil((async () => {
  let call = false; try { call = e.data.json().k === 'c'; } catch {}
  const show = () => self.registration.showNotification('SendBloc', { body: call ? 'Incoming call' : 'New message', tag: call ? 'call' : 'push', renotify: true, requireInteraction: call, icon: '/app/icon-192.png' });
  const pages = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => new URL(c.url).pathname.startsWith('/app'));
  const strict = !/Chrome|Firefox/.test(self.navigator.userAgent); // Safari stops alerts for apps that don't show each one
  if (pages.some(c => c.focused)) { if (strict) { await show(); for (const n of await self.registration.getNotifications()) n.close(); } return; }
  // The app may be running in the background and about to show a better alert itself.
  if (pages.length && !strict) { await new Promise(r => setTimeout(r, 2500)); if ((await self.registration.getNotifications({ tag: 'open' })).length) return; }
  await show();
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const page = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => new URL(c.url).pathname.startsWith('/app'));
    if (!page) return self.clients.openWindow('/app/');
    page.postMessage('alert-clicked');
    return page.focus();
  })());
});
