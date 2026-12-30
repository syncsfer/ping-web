// QR codes to print. Each design is one drawing measured in millimetres, so it stays sharp at any size.
import QR from 'qrcode';
export const SIZES = {
  card: { name: 'Business card', w: 85, h: 55, qr: 38, many: 8 },
  sticker: { name: 'Sticker', w: 60, h: 60, qr: 34, many: 12 },
  badge: { name: 'Badge', w: 86, h: 120, qr: 62, many: 4 },
  sign: { name: 'Sign', w: 180, h: 250, qr: 125, many: 1 },
};
export const TINTS = [['Blue', '#1a5ff0'], ['Black', '#14151f'], ['Green', '#0c7a56'], ['Plum', '#7a2b8f']];
const FONT = 'Arial, Helvetica, sans-serif', esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pen = document.createElement('canvas').getContext('2d'), wide = (s, bold) => { pen.font = `${bold ? 700 : 400} 100px ${FONT}`; return pen.measureText(s).width / 100; };
// Breaks text into at most two lines and shrinks it until it fits.
function fit(s, width, size, bold) {
  const words = s.trim().split(/\s+/); let best = null;
  for (let i = 1; i <= words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')].filter(Boolean), long = Math.max(...lines.map(l => wide(l, bold))), z = Math.min(size, width / long);
    if (!best || z > best.z + 0.01 || (z > best.z - 0.01 && (lines.length < best.lines.length || lines.length === best.lines.length && long < best.long))) best = { z, lines, long };
  }
  return best;
}
const words = (s, x, y, width, size, { bold, color = '#fff', mid = true } = {}) => { // returns the drawing and where it ends
  if (!s.trim()) return ['', y]; const { z, lines } = fit(s, width, size, bold);
  return [lines.map((l, i) => `<text x="${x}" y="${(y + z * (0.8 + i * 1.15)).toFixed(2)}" font-family="${FONT}" font-size="${z.toFixed(2)}" font-weight="${bold ? 700 : 400}" fill="${color}"${mid ? ' text-anchor="middle"' : ''}>${esc(l)}</text>`).join(''), y + z * (lines.length * 1.15)];
};
export function design({ size, title, name, tint, link }) {
  const { w, h, qr } = SIZES[size], { size: n, data } = QR.create(link, { errorCorrectionLevel: 'M' }).modules, m = qr / (n + 8); let path = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (data[y * n + x]) { let run = 1; while (x + run < n && data[y * n + x + run]) run++; path += `M${x} ${y}h${run}v1h-${run}z`; x += run; }
  // The white border around the code is part of it: cameras need it
  const code = (x, y) => `<rect x="${x}" y="${y}" width="${qr}" height="${qr}" rx="${qr / 25}" fill="#fff"/><path transform="translate(${x + 4 * m} ${y + 4 * m}) scale(${m})" d="${path}" fill="#000" shape-rendering="crispEdges"/>`;
  const how = 'Scan with your phone’s camera', free = 'No app, account or phone number needed'; let body;
  if (size === 'card') {
    const x = 48, room = w - x - 5, [a, y1] = words(title, x, 9, room, 6, { bold: true, mid: false }), [b, y2] = words(name, x, y1 + 2.5, room, 4, { mid: false }), [c, y3] = words(how, x, Math.max(y2 + 2.5, 33), room, 2.9, { mid: false }), [d] = words(free, x, y3 + 0.6, room, 2.9, { mid: false });
    body = code(5, (h - qr) / 2) + a + b + c + d;
  } else {
    // The code keeps its size, and the text around it shrinks until everything fits, then the whole is centered
    const k = w / 60, room = w * 0.88, all = (t, y0) => {
      const [a, y1] = words(title, w / 2, y0, room, 5.2 * k * t, { bold: true }), top = y1 + (title.trim() ? 1.5 * k : 0), [b, y2] = words(name, w / 2, top + qr + 1.6 * k, room, 3.8 * k * t, { bold: true }), [c, y3] = words(how, w / 2, y2 + 0.4 * k, room, 2.7 * k * t), [d, y4] = size === 'sticker' ? ['', y3] : words(free, w / 2, y3 + 0.4 * k, room, 2.7 * k * t);
      return [a + code((w - qr) / 2, top) + b + c + d, y4];
    };
    let t = 1; while (t > 0.4 && all(t, 0)[1] > h - 6 * k) t -= 0.05;
    body = all(t, (h - all(t, 0)[1]) / 2)[0];
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${tint}"/>${body}</svg>`;
}
export const drawingUrl = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
export async function toPng(svg, size) { // about 300 dots per inch
  const { w, h } = SIZES[size], img = new Image(), c = document.createElement('canvas'); img.src = drawingUrl(svg); await img.decode();
  c.width = w * 12; c.height = h * 12; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Uint8Array(await (await new Promise(ok => c.toBlob(ok, 'image/png'))).arrayBuffer());
}
export async function printMany(svg, size) {
  document.querySelector('.prints')?.remove(); const box = document.createElement('div'); box.className = 'prints';
  for (let i = 0; i < SIZES[size].many; i++) { const img = new Image(); img.alt = ''; img.style.width = SIZES[size].w + 'mm'; img.src = drawingUrl(svg); box.append(img); }
  document.body.append(box); await Promise.all([...box.children].map(i => i.decode())); addEventListener('afterprint', () => box.remove(), { once: true }); print();
}
