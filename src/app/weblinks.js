// Finds web addresses in a message. Returns its parts in order: text, or { text, url } for something that can be opened.
// Only http and https, so nothing in a message can run code or open another app. What you see is always where it goes.
const ENDS = 'com|org|net|edu|gov|mil|int|info|biz|app|dev|io|ai|co|tv|gg|xyz|eth\\.limo|tech|blog|cloud|pro|wtf|fm|ly|uk|ca|au|nz|de|fr|es|pt|nl|ch|se|dk|fi|pl|cz|gr|ro|hu|ua|tr|il|ae|sa|pk|sg|hk|jp|kr|cn|tw|ph|vn|th|br|mx|ar|cl|pe|za|ng|ke|gh|eg|eu|asia|africa';
// Also ordinary words, as in “I said yes.no reply”. Without https:// or www. they count only if a / follows, as in youtu.be/x.
const WORDS = 'link|live|news|art|design|studio|agency|media|world|life|club|space|website|email|finance|exchange|money|fun|games|music|video|chat|social|network|travel|events|health|law|build|tools|online|shop|store|site|page|to|so|me|us|it|be|at|no|in|my|id|ie';
const FIND = new RegExp(`https?://[^\\s<>"“”]+|(?<![\\p{L}\\p{N}@._/:-])(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${ENDS})|www\\.(?:[a-z0-9-]{1,63}\\.)+(?:${WORDS})|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${WORDS})(?=/[^\\s]))(?![\\p{L}\\p{N}@_-]|\\.[\\p{L}\\p{N}])(?::\\d{2,5})?(?:[/?#][^\\s<>"“”]*)?`, 'giu');
// A full stop after an address, or the bracket around it, isn't part of it.
function trim(s) {
  for (;;) {
    const last = s.at(-1), open = { ')': '(', ']': '[', '}': '{' }[last];
    if (/[.,!?;:'’*_…]/.test(last) || open && s.split(last).length > s.split(open).length) s = s.slice(0, -1); else return s;
  }
}
export function findLinks(text) {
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
