const CACHE = 'sendbloc-__VERSION__';
const SHELL = ['/app/', '/app/app.js', '/app/media.js', '/app/style.css', '/app/outfit.woff2', '/app/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/app')) return;
  e.respondWith(fetch(e.request).catch(async () => await caches.match(e.request.mode === 'navigate' ? '/app/' : e.request) || Response.error()));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const page = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => new URL(c.url).pathname.startsWith('/app'));
    if (!page) return self.clients.openWindow('/app/');
    page.postMessage('alert-clicked');
    return page.focus();
  })());
});
