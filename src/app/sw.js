const CACHE = 'sendbloc-__VERSION__';
const SHELL = ['/app/', '/app/app.js', '/app/media.js', '/app/style.css', '/app/outfit.woff2', '/app/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/app')) return;
  e.respondWith(fetch(e.request).catch(async () => await caches.match(e.request.mode === 'navigate' ? '/app/' : e.request) || Response.error()));
});
// Asks an open page whether someone is looking at it. Browsers can wrongly report a paused app as in use, but a paused app
// can't answer.
const ask = page => new Promise(done => { const { port1, port2 } = new MessageChannel(); port1.onmessage = e => done(e.data); setTimeout(done, 700, ''); page.postMessage('in-use?', [port2]); });
// An alert from someone's app, sent while SendBloc may be closed. It says only whether it's a message or a call.
self.addEventListener('push', e => e.waitUntil((async () => {
  let k = ''; try { k = e.data.json().k; } catch {}
  const call = k === 'c', came = Date.now(), reg = self.registration;
  const show = () => reg.showNotification('SendBloc', { body: k === 't' ? 'Alerts are working on this device.' : call ? 'Incoming call' : 'New message', tag: k === 't' ? 'test' : call ? 'call' : 'push', renotify: true, requireInteraction: call, icon: '/app/icon-192.png' });
  if (k === 't') return show();
  const pages = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => new URL(c.url).pathname.startsWith('/app')), said = await Promise.all(pages.map(ask));
  const strict = !/Chrome|Firefox/.test(self.navigator.userAgent); // Safari stops alerts for apps that don't show each one
  if (said.includes('yes')) { if (strict) { await show(); for (const n of await reg.getNotifications()) n.close(); } return; }
  // A page running in the background may be about to show a better alert itself. Older alerts don't count.
  if (said.includes('no') && !strict) { await new Promise(r => setTimeout(r, 2000)); if ((await reg.getNotifications({ tag: 'open' })).some(n => n.data > came - 5000)) return; }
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
