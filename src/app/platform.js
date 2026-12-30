// Differences between the website / home screen app and the Chrome extension.
export const isExtension = location.protocol === 'chrome-extension:';
export const SITE = isExtension ? __SITE__ : location.origin;
export const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = isExtension || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

// The words while SendBloc is unlocked. The extension's session storage stays in memory, but a website's is written to
// disk where a program could read it, so on the web they are only ever held by the open page.
let held = null;
if (!isExtension) sessionStorage.removeItem('phrase'); // stored by earlier versions
export const unlocked = isExtension
  ? { get: async () => (await chrome.storage.session.get('phrase')).phrase, set: p => chrome.storage.session.set({ phrase: p }), clear: () => chrome.storage.session.clear() }
  : { get: async () => held, set: async p => { held = p; }, clear: async () => { held = null; } };

// Lets the extension's background worker count new messages.
export function shareWithBackground(bg) { if (isExtension) return bg ? chrome.storage.local.set({ bg }) : chrome.storage.local.clear(); }

