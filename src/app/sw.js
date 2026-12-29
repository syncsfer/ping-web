const CACHE = 'sendbloc-__VERSION__';
const SHELL = ['/app/', '/app/app.js', '/app/style.css', '/app/outfit.woff2', '/app/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/app')) return;
  e.respondWith(fetch(e.request).catch(async () => await caches.match(e.request.mode === 'navigate' ? '/app/' : e.request) || Response.error()));
});
// The push carries no message content.
self.addEventListener('push', e => e.waitUntil(self.registration.showNotification('SendBloc', { body: 'New encrypted message', icon: '/app/icon-192.png', tag: 'new', renotify: true })));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(w => w.length ? w[0].focus() : clients.openWindow('/app/')));
});
