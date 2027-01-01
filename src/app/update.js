// Keeps an app that is never closed up to date. An installed app on an iPad or a phone is paused rather than closed, so
// without this it could go on running an old version for days.
const MINE = typeof __VERSION__ === 'undefined' ? '' : __VERSION__, HALF_HOUR = 1800000;
export const version = MINE.slice(0, 6);
export let newer = ''; // the version that is waiting, once it has been downloaded
let on = null, asked = 0, checking = null, touched = 0;
async function latest() {
  const r = await fetch('/app/sw.js', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  return r.ok && (await r.text()).match(/^const CACHE = 'sendbloc-([0-9a-f]{10})'/)?.[1] || ''; // anything else isn't from us, such as a hotel's sign-in page
}
// Resolves to whether we're up to date, or null if that couldn't be found out.
export function check() {
  return checking ||= (async () => {
    asked = Date.now(); const v = await latest(); if (!v) return null; if (v === MINE) { newer = ''; return true; }
    if (v === newer) return false;
    // The service worker saves the new files first, so that the reload can't end up with the old ones.
    try { await (await navigator.serviceWorker.getRegistration('/app/'))?.update(); for (let i = 0; i < 40 && !(await caches.has('sendbloc-' + v) && (await navigator.serviceWorker.getRegistration('/app/'))?.active?.state === 'activated'); i++) await new Promise(r => setTimeout(r, 500)); } catch {}
    newer = v; return false;
  })().catch(() => null).finally(() => { checking = null; });
}
// safe: whether nothing would be lost or interrupted now. reload: starts the new version. ready: offers it instead.
export function keepUpdated(hooks) {
  if (!MINE) return; on = hooks;
  for (const t of ['pointerdown', 'keydown', 'input']) addEventListener(t, () => { touched = Date.now(); }, { capture: true, passive: true });
  const look = async back => {
    if (document.hidden || Date.now() - asked < 60000) return;
    const since = Date.now(); if (await check() !== false) return;
    // By itself only when someone has just come back and hasn't started doing anything, and once for each version.
    if (back && touched < since && !document.hidden && on.safe() && sessionStorage.updatedTo !== newer) { sessionStorage.updatedTo = newer; on.reload(); } else on.ready();
  };
  document.addEventListener('visibilitychange', () => look(true)); addEventListener('online', () => look(false));
  setInterval(() => { if (Date.now() - asked > HALF_HOUR) look(false); }, 60000); look(false);
}
