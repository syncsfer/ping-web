// Updates what's on the screen instead of rebuilding it, so that a message arriving doesn't interrupt anyone who is typing,
// selecting text, pressing a button or using a keyboard. Works on elements made by h(), which keep their handlers in _on and
// a field's value in _val, and on symbols. Lists match their items by data-key or data-id, buttons by what they're called.
const known = n => n.nodeType === 3 || !!n._on || n.namespaceURI === 'http://www.w3.org/2000/svg';
const nameOf = n => n.nodeType !== 1 ? n.nodeName : [n.nodeName, n.getAttribute('data-key') ?? n.getAttribute('data-id') ?? (n.nodeName === 'BUTTON' && n.getAttribute('aria-label') || ''), (n.getAttribute('class') || '').split(' ')[0]].join('|');
const fire = e => e.currentTarget._on[e.type]?.call(e.currentTarget, e);
export function listen(el, type, f) { el._on[type] = f; el.addEventListener(type, fire); }

let stood = [];
// For something that must stay the same element, such as a photo already on the screen. It isn't moved until it has to be.
export function keep(el) { if (!el?.isConnected) return el; const c = document.createComment(''); c.real = el; stood.push(c); return c; }
export function update(now, next) {
  patch(now, next);
  for (const c of stood) if (c.isConnected) c.replaceWith(c.real); stood = [];
}
function patch(a, b) {
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(name === 'style' && a.nodeName === 'TEXTAREA')) a.removeAttribute(name); // its height
  if (b._on) { for (const type in b._on) if (!(type in a._on)) a.addEventListener(type, fire); const gone = Object.keys(a._on).filter(t => !(t in b._on)); a._on = { ...b._on, ...Object.fromEntries(gone.map(t => [t, undefined])) }; }
  if ('_val' in b) { if (a.value !== b._val) a.value = b._val; a._val = b._val; }
  if (/^(checkbox|radio)$/.test(a.type)) a.checked = b.checked;
  const old = new Map(), left = new Set(a.childNodes), plan = [];
  for (const n of left) { const k = nameOf(n); if (!old.has(k)) old.set(k, []); old.get(k).push(n); }
  for (const n of [...b.childNodes]) {
    const was = n.real ? (left.has(n.real) ? n.real : null) : known(n) && old.get(nameOf(n))?.find(x => left.has(x) && known(x));
    if (was) left.delete(was); plan.push([was, n]);
  }
  for (const n of left) n.remove();
  let at = a.firstChild;
  for (const [was, n] of plan) {
    if (was && !n.real) patch(was, n);
    if (was && was === at) at = at.nextSibling; else a.insertBefore(was || n, at);
  }
}
