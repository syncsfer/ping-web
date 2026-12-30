import jsQR from 'jsqr';
import { blocUrl } from './blocs.js';
const AVATAR = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/, MAX_AVATAR = 7000;
// Pictures from other people must be small JPEGs. '' means the picture was removed.
export const validAvatar = d => typeof d === 'string' && (d === '' || (d.length <= MAX_AVATAR && AVATAR.test(d) && smallJpeg(bytesOf(d))));
const bytesOf = d => { try { return Uint8Array.from(atob(d.slice(23)), c => c.charCodeAt(0)); } catch { return []; } };
export const safePhoto = b => smallJpeg(b, 4096);
// A tiny file can claim to be an enormous picture and use up the device's memory, so its size is read before it's shown.
function smallJpeg(b, max = 256) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return false;
  let sizes = 0;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return false;
    const t = b[i + 1];
    if (t === 0xff) { i++; continue; }
    if (t >= 0xc0 && t <= 0xcf && t !== 0xc4 && t !== 0xc8 && t !== 0xcc) { const h = b[i + 5] * 256 + b[i + 6], w = b[i + 7] * 256 + b[i + 8]; if (!h || !w || h > max || w > max) return false; sizes++; }
    if (t === 0xda) return sizes === 1;
    i += 2 + b[i + 2] * 256 + b[i + 3];
  }
  return false;
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
function toAvatar(c) {
  for (let q = 0.85; q > 0.1; q -= 0.1) { const d = c.toDataURL('image/jpeg', q); if (validAvatar(d)) return d; }
  throw new Error('That picture couldn’t be made small enough. Try another one.');
}
async function load(file) { try { return await createImageBitmap(file); } catch { throw new Error('That file couldn’t be opened as a picture.'); } }
// Re-drawing the photo also drops hidden details such as where it was taken.
export async function photoAvatar(file) {
  const img = await load(file), side = Math.min(img.width, img.height), [c, x] = canvas(128, 128);
  x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.imageSmoothingQuality = 'high';
  x.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
  return toAvatar(c);
}
// A photo made smaller for sending, without its hidden details. The original stays as it is.
export async function photoToSend(file) {
  const img = await load(file), k = Math.min(1, 1600 / Math.max(img.width, img.height)), [c, x] = canvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); img.close();
  for (let q = 0.82; q > 0.2; q -= 0.15) { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (b && (b.size < 900000 || q < 0.4)) return { bytes: new Uint8Array(await b.arrayBuffer()), x: c.width, y: c.height }; }
  throw new Error('That photo couldn’t be prepared.');
}
export const COLORS = [['Peach', '#ffd9b8'], ['Mint', '#cfe8d5'], ['Sky', '#c9dcff'], ['Rose', '#ffd0dc'], ['Lilac', '#e3d6ff'], ['Lemon', '#fff0b3'], ['Aqua', '#bfeeee'], ['Stone', '#d9dbe8'], ['Night', '#2b3050']];
// Only emoji from 2018 or earlier, so older phones can draw them too.
export const PRESETS = {
  Animals: [['Fox', '🦊'], ['Panda', '🐼'], ['Owl', '🦉'], ['Frog', '🐸'], ['Octopus', '🐙'], ['Unicorn', '🦄'], ['Cat', '🐱'], ['Dog', '🐶'], ['Lion', '🦁'], ['Tiger', '🐯'], ['Bear', '🐻'], ['Koala', '🐨'], ['Rabbit', '🐰'], ['Monkey', '🐵'], ['Penguin', '🐧'], ['Turtle', '🐢'], ['Dolphin', '🐬'], ['Butterfly', '🦋'], ['Bee', '🐝'], ['Dragon', '🐲']],
  Characters: [['Ghost', '👻'], ['Robot', '🤖'], ['Alien', '👽'], ['Space invader', '👾'], ['Cool face', '😎'], ['Cowboy', '🤠'], ['Pumpkin', '🎃'], ['Snowman', '⛄']],
  'Food and nature': [['Avocado', '🥑'], ['Pizza', '🍕'], ['Doughnut', '🍩'], ['Watermelon', '🍉'], ['Cactus', '🌵'], ['Sunflower', '🌻'], ['Mushroom', '🍄'], ['Moon', '🌙'], ['Rainbow', '🌈'], ['Wave', '🌊']],
  Things: [['Rocket', '🚀'], ['Gem', '💎'], ['Lightning', '⚡'], ['Fire', '🔥'], ['Game controller', '🎮'], ['Headphones', '🎧'], ['Guitar', '🎸'], ['Football', '⚽'], ['Basketball', '🏀'], ['Crown', '👑']],
};
export function presetAvatar(char, color) {
  const [c, x] = canvas(128, 128);
  x.fillStyle = color; x.fillRect(0, 0, 128, 128); x.fillStyle = '#222';
  x.font = '76px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(char, 64, 70);
  return toAvatar(c);
}

export async function blocAvatar(name, hue) {
  const img = new Image(), [c, x] = canvas(128, 128);
  img.src = blocUrl(name, hue); await img.decode(); x.drawImage(img, 0, 0, 128, 128);
  return toAvatar(c);
}

function readQr(img, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h)), [c, x] = canvas(Math.round(w * k), Math.round(h * k));
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data || null;
}
export async function qrFromFile(file) {
  const img = await load(file);
  for (const max of [800, 1600, 400]) { const t = readQr(img, img.width, img.height, max); if (t) return t; }
  return null;
}
// Reads frames until onText returns true or the video leaves the screen, then turns the camera off.
export async function scanCamera(video, onText) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser can’t use the camera. Choose a picture of the code instead.');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Camera access is off. Allow it for SendBloc in your browser or device settings, or choose a picture of the code.' : e.name === 'NotFoundError' ? 'No camera was found. Choose a picture of the code instead.' : 'The camera couldn’t start. Close other apps using it, or choose a picture of the code.'); }
  const live = () => video.isConnected && video.closest('dialog')?.open;
  try {
    if (!live()) return;
    video.srcObject = stream; await video.play();
    while (live()) {
      if (video.videoWidth && !document.hidden) { const t = readQr(video, video.videoWidth, video.videoHeight, 640); if (t && live() && onText(t)) return; }
      await new Promise(r => setTimeout(r, 150));
    }
  } catch (e) { if (live()) throw new Error('The camera stopped. Close this and try again.'); }
  finally { stream.getTracks().forEach(t => t.stop()); video.srcObject = null; }
}
