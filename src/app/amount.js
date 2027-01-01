// A box for an amount of money that fills from the right, like a card machine: 5124 becomes 51.24, and 512400 becomes 5,124.00.
// Someone who types the decimal sign themselves gets what they typed (50. is 50), and a pasted amount is read as it's written.
import { decimals, readMoney } from './boards.js';
const DOT = (() => { try { return new Intl.NumberFormat([]).formatToParts(1.5).find(p => p.type === 'decimal').value === ',' ? ',' : '.'; } catch { return '.'; } })(), COMMA = DOT === ',' ? '.' : ',';
const MOST = 11, bare = s => s.replace(/\D/g, ''), strip = s => bare(s).replace(/^0+/, ''), group = s => s.replace(/\B(?=(\d{3})+$)/g, COMMA);
export const example = c => { const d = decimals(c); return d ? '0' + DOT + '0'.repeat(d) : '0'; };
// Turns an input into such a box. currency() says which one is chosen; call the result when that changes.
export function amountBox(box, currency) {
  let n = '', part = null, was = ''; // n: the digits. part: what comes after a decimal sign they typed, and then n is what comes before it
  const show = () => {
    const d = decimals(currency()), s = n.padStart(d + 1, '0');
    was = box.value = part !== null ? group(n || '0') + DOT + part : !n ? '' : group(s.slice(0, s.length - d)) + (d ? DOT + s.slice(-d) : '');
  };
  box.addEventListener('input', e => {
    const v = box.value, d = decimals(currency()), at = box.selectionStart ?? v.length, after = bare(v.slice(at)).length, before = [n, part], kind = e.inputType || '';
    const own = part !== null && v.includes(DOT), halves = () => { const i = v.indexOf(DOT); n = strip(v.slice(0, i)); part = bare(v.slice(i)).slice(0, d); };
    if (kind.startsWith('delete')) { if (own) halves(); else { part = null; n = strip(v); } }
    else if (kind === 'insertCompositionText' || kind === 'insertText' && e.data?.length === 1) {
      if (/[.,٫]/.test(v[at - 1]) && bare(v) === bare(was)) { if (part === null && d) { n = strip(n); part = ''; } }
      else if (own) halves(); else { part = null; n = strip(v) || (bare(v) && '0'); }
      if (n.length > (part === null ? MOST : MOST - d)) [n, part] = before;
    } else { part = null; const a = readMoney(v, currency()); if (!a) { n = strip(v); was = v; return; } n = String(a); } // pasted. If it isn't an amount, leave it for them to see
    show();
    let i = box.value.length; for (let k = after; i > 0 && k > 0; i--) if (/\d/.test(box.value[i - 1])) k--;
    if (document.activeElement === box) box.setSelectionRange(i, i);
  });
  const again = () => { const d = decimals(currency()); box.placeholder = example(currency()); if (part !== null) { if (d) part = part.slice(0, d); else part = null; } show(); };
  box.placeholder = example(currency()); return again;
}
