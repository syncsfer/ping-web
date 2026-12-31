// What the app's code expects from a browser, for running it in Node. Nothing here leaks out of the library.
const kept = {};
export const __localStorage = new Proxy(kept, { deleteProperty: (o, k) => delete o[k], get: (o, k) => k === 'removeItem' ? n => { delete o[n]; } : o[k] });
export const __document = { hidden: true, createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 1 }) }) }) };
