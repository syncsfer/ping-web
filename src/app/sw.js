const CACHE = 'sendbloc-__VERSION__';
const REMINDED = 'sendbloc-reminded'; // which reminders this device has shown
const SHELL = ['/app/', '/app/app.js', '/app/media.js', '/app/style.css', '/app/outfit.woff2', '/app/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== REMINDED).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// The newest version when the site answers properly, or else the saved one: when offline, when the site has a fault, or after
// a few seconds without an answer. A page opened from the saved copy gets the rest of its files from there too.
const savedPages = new Set();
async function load(e) {
  const page = e.request.mode === 'navigate', saved = await (await caches.open(CACHE)).match(page ? '/app/' : e.request, { ignoreSearch: page });
  if (saved && !page && savedPages.has(e.clientId)) return saved;
  const fresh = fetch(e.request).catch(() => null), got = await (saved ? Promise.race([fresh, new Promise(r => setTimeout(r, 4000))]) : fresh);
  if (got && (got.status < 500 || !saved)) return got;
  if (saved && page) savedPages.add(e.resultingClientId);
  return saved || Response.error();
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/app')) return;
  e.respondWith(load(e));
});
// Asks an open page whether someone is looking at it. Browsers can wrongly report a paused app as in use, but a paused app
// can't answer.
const ask = page => new Promise(done => { const { port1, port2 } = new MessageChannel(); port1.onmessage = e => done(e.data); setTimeout(done, 700, ''); page.postMessage('in-use?', [port2]); });
// An alert from someone's app, sent while SendBloc may be closed. It says only whether it's a message, a call or an event.
self.addEventListener('push', e => e.waitUntil((async () => {
  let k = '', id = ''; try { const d = e.data.json(); k = d.k; id = String(d.i || '').slice(0, 80); } catch {}
  const call = k === 'c', came = Date.now(), reg = self.registration;
  const show = () => reg.showNotification('SendBloc', { body: k === 't' ? 'Alerts are working on this device.' : call ? 'Incoming call' : k === 'r' ? 'Event coming up' : 'New message', tag: k === 't' ? 'test' : k === 'r' ? 'remind' : call ? 'call' : 'push', renotify: true, requireInteraction: call, icon: '/app/icon-192.png' });
  if (k === 't') return show();
  const pages = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => new URL(c.url).pathname.startsWith('/app')), said = await Promise.all(pages.map(ask));
  const strict = !/Chrome|Firefox/.test(self.navigator.userAgent); // Safari stops alerts for apps that don't show each one
  if (k === 'r') {
    // Several people's apps can send the same reminder, and a running app shows its own.
    const c = await caches.open(REMINDED), name = '/app/reminded/' + encodeURIComponent(id);
    for (const r of await c.keys()) if (+await (await c.match(r))?.text() < Date.now() - 30 * 86400000) await c.delete(r);
    const had = !!await c.match(name), quiet = had || said.includes('yes') || said.includes('no');
    if (!quiet) await c.put(name, new Response(String(Date.now())));
    if (!quiet || strict) await show();
    if (quiet && strict) for (const n of await reg.getNotifications({ tag: 'remind' })) n.close();
    return;
  }
  if (said.includes('yes')) { if (strict) { await show(); for (const n of await reg.getNotifications()) n.close(); } return; }
  // A page running in the background may be about to show a better alert itself. Older alerts don't count.
  if ((said.includes('no') || said.includes('locked')) && !strict) { await new Promise(r => setTimeout(r, 2000)); if ((await reg.getNotifications({ tag: 'open' })).some(n => n.data > came - 5000)) return; }
  await show();
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const page = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => new URL(c.url).pathname.startsWith('/app'));
    if (!page) return self.clients.openWindow('/app/');
    if (e.notification.tag === 'open') page.postMessage('alert-clicked'); // the page made this alert, so it knows which chat it was about. It can't know that for one from a push
    return page.focus();
  })());
});
