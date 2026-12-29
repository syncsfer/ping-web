// Differences between the website / home screen app and the Chrome extension.
export const isExtension = location.protocol === 'chrome-extension:';
export const SITE = isExtension ? __SITE__ : location.origin;
export const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = isExtension || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

export const unlocked = isExtension
  ? { get: async () => (await chrome.storage.session.get('phrase')).phrase, set: p => chrome.storage.session.set({ phrase: p }), clear: () => chrome.storage.session.clear() }
  : { get: async () => sessionStorage.getItem('phrase'), set: async p => sessionStorage.setItem('phrase', p), clear: async () => sessionStorage.clear() };

// Lets the extension's background worker count new messages. It gets no decryption keys.
export function shareWithBackground(bg) { if (isExtension) return bg ? chrome.storage.local.set({ bg }) : chrome.storage.local.clear(); }

export async function api(op, data = {}) {
  let r, j;
  try {
    r = await fetch(SITE + '/api/v1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, ...data }) });
  } catch { throw Object.assign(new Error("Can't reach SendBloc. Check your connection."), { status: 0 }); }
  try { j = await r.json(); } catch { j = {}; }
  if (!r.ok) throw Object.assign(new Error(j.error || 'The server had a problem. Try again shortly.'), { status: r.status });
  return j;
}
