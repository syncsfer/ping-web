// Finds web addresses in a message. Returns its parts in order: text, or { text, url } for something that can be opened.
// Only http and https, so nothing in a message can run code or open another app. What you see is always where it goes.
const ENDS = 'com|org|net|edu|gov|mil|int|info|biz|app|dev|io|ai|co|tv|gg|xyz|eth\\.limo|tech|blog|cloud|pro|wtf|fm|ly|uk|ca|au|nz|de|fr|es|pt|nl|ch|se|dk|fi|pl|cz|gr|ro|hu|ua|tr|il|ae|sa|pk|sg|hk|jp|kr|cn|tw|ph|vn|th|br|mx|ar|cl|pe|za|ng|ke|gh|eg|eu|asia|africa';
// Also ordinary words, as in “I said yes.no reply”. Without https:// or www. they count only if a / follows, as in youtu.be/x.
const WORDS = 'link|live|news|art|design|studio|agency|media|world|life|club|space|website|email|finance|exchange|money|fun|games|music|video|chat|social|network|travel|events|health|law|build|tools|online|shop|store|site|page|to|so|me|us|it|be|at|no|in|my|id|ie';
const TURN = '\\u061c\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069'; // invisible characters that change the direction of text, so they're never part of an address
const FIND = new RegExp(`https?://[^\\s<>"“”${TURN}]+|(?<![\\p{L}\\p{N}@._/:-])(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${ENDS})|www\\.(?:[a-z0-9-]{1,63}\\.)+(?:${WORDS})|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${WORDS})(?=/[^\\s]))(?![\\p{L}\\p{N}@_-]|\\.[\\p{L}\\p{N}])(?::\\d{2,5})?(?:[/?#][^\\s<>"“”${TURN}]*)?`, 'giu');
// A full stop after an address, or the bracket around it, isn't part of it.
function trim(s) {
  const n = {}; for (const c of s) if ('()[]{}'.includes(c)) n[c] = (n[c] || 0) + 1;
  let end = s.length;
  for (; end; end--) {
    const last = s[end - 1], open = { ')': '(', ']': '[', '}': '{' }[last];
    if (open && n[last] > (n[open] || 0)) n[last]--; else if (!/[.,!?;:'’*_…]/.test(last)) break;
  }
  return s.slice(0, end);
}
const known = new Map(); // a chat is drawn again on every change, and its messages stay the same
export function findLinks(text) {
  let out = known.get(text); if (!out) { if (known.size > 2000) known.clear(); known.set(text, out = look(text)); } return out;
}
function look(text) {
  text = text.replace(/[\u202a-\u202e\u2066-\u2069]/g, ''); // these turn text around, and could make one address look like another
  const out = []; let at = 0;
  for (const m of text.matchAll(FIND)) {
    const shown = trim(m[0]); let u; try { u = new URL(/^https?:/i.test(shown) ? shown : 'https://' + shown); } catch { continue; }
    if (!u.hostname || u.username || u.password || !/^https?:$/.test(u.protocol)) continue; // https://bank.com@evil.com goes to evil.com
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push({ text: shown, url: u.href }); at = m.index + shown.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
