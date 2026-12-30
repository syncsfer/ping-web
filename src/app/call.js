// Voice calls, straight between two devices. The setup messages travel like any other encrypted, signed message,
// so the audio keys in them can't be swapped by anyone in the middle. A ring carries no network details:
// both sides reveal their IP address to each other only after the call is answered.
import * as C from './crypto.js';
import { isExtension } from './platform.js';

export const canCallHere = !isExtension && !!globalThis.RTCPeerConnection && !!navigator.mediaDevices?.getUserMedia;
export const callsOn = () => localStorage.calls !== 'off';
// Tells a device its own public address, which two devices on different networks need. It carries no audio.
const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const RING = 45000, CONNECT = 30000;

const through = (stream, bytes) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
const pack = async sdp => C.b64(new Uint8Array(await through(new CompressionStream('deflate-raw'), new TextEncoder().encode(sdp))));
async function unpack(s) {
  if (typeof s !== 'string' || s.length > 8000) throw new Error('Bad call');
  return new TextDecoder().decode(await through(new DecompressionStream('deflate-raw'), C.unb64(s)));
}
async function microphone() {
  try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { throw new Error(e.name === 'NotFoundError' ? 'No microphone was found.' : e.name === 'NotAllowedError' ? 'SendBloc needs your microphone for calls. Allow it for this site in your browser’s settings.' : 'Your microphone couldn’t be used. Another app may be using it.'); }
}
const silence = stream => stream?.getTracks().forEach(t => t.stop());

export class Calls {
  // ui: change() redraws, say(text) shows a notice, missed(person) alerts about a missed call
  constructor(chat, ui) { this.chat = chat; this.ui = ui; this.cur = null; this.over = new Set(); chat.onCall = (m, mine) => this.take(m, mine); }
  tell(to, call) { this.chat.post([to], { call }); }
  others(c) { this.tell(this.chat.me.pub, { id: c.id, k: 'taken' }); } // our other devices stop ringing

  async start(peer) {
    if (this.cur) throw new Error('You’re already in a call.');
    if (!this.chat.online) throw new Error('No connection. Try again in a moment.');
    const c = this.cur = { id: C.newId(), peer, out: true, state: 'asking' };
    this.ui.change();
    try { c.stream = await microphone(); } catch (e) { if (this.cur === c) this.clear(); throw e; }
    if (this.cur !== c) return silence(c.stream);
    if (!c.out) return this.connect(c); // they rang us in the meantime
    c.state = 'calling'; this.ui.change();
    this.tell(peer, { id: c.id, k: 'ring' });
    c.timer = setTimeout(() => this.hangUp(), RING);
  }
  async answer() {
    const c = this.cur;
    if (c?.state !== 'ringing' || c.opening) return;
    c.opening = true;
    try { c.stream = await microphone(); } catch (e) { c.opening = false; throw e; }
    if (this.cur !== c) return silence(c.stream);
    await this.connect(c);
  }
  // The person who answers makes the first offer.
  async connect(c) {
    clearTimeout(c.timer);
    this.others(c);
    try {
      const pc = this.open(c);
      await pc.setLocalDescription(await pc.createOffer());
      await this.sendLocal(c, 'offer');
    } catch { this.fail(c); }
  }
  open(c) {
    c.state = 'connecting'; c.timer = setTimeout(() => this.fail(c), CONNECT);
    const pc = c.pc = new RTCPeerConnection({ iceServers: SERVERS });
    for (const t of c.stream.getAudioTracks()) pc.addTrack(t, c.stream);
    pc.ontrack = e => { if (e.track.kind !== 'audio') return; c.audio ||= Object.assign(new Audio(), { autoplay: true }); c.audio.srcObject = new MediaStream([e.track]); c.audio.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (this.cur !== c) return;
      const s = pc.connectionState;
      c.weak = s === 'disconnected';
      if (s === 'connected') { clearTimeout(c.timer); if (!c.since) { c.since = Date.now(); navigator.wakeLock?.request('screen').then(l => { if (this.cur === c) c.lock = l; else l.release(); }).catch(() => {}); } c.state = 'on'; }
      if (s === 'failed') return this.fail(c);
      this.ui.change();
    };
    this.ui.change();
    return pc;
  }
  // Waits briefly for network addresses, so they all go in one message.
  async sendLocal(c, k) {
    const pc = c.pc;
    if (pc.iceGatheringState !== 'complete') await new Promise(ok => { const t = setTimeout(ok, 2000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
    const sdp = await pack(pc.localDescription.sdp);
    if (this.cur === c) this.tell(c.peer, { id: c.id, k, sdp });
  }

  async take(m, mine) {
    const { id, k, sdp, miss } = m.body.call, peer = m.from, c = this.cur;
    if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) return;
    if (mine) {
      if (k !== 'taken') return;
      if (c?.id === id && c.state === 'ringing' && !c.opening) this.clear();
      return this.chat.wipe('notice', id, false); // and it isn't a missed call
    }
    if (this.chat.convs[peer]?.state !== 'ok' || !callsOn()) return; // strangers can't ring, and aren't told anything
    const same = c?.id === id && c.peer === peer;
    if (k === 'ring') {
      if (this.over.has(id) || this.chat.wiped['notice' + id] || same) return;
      if (Date.now() - m.ts > RING + 15000) return this.missed(peer, id, m.ts);
      if (!canCallHere) return; // the caller's own notice tells us if nobody answered
      if (c?.peer === peer && c.out && ['asking', 'calling'].includes(c.state)) {
        // Both called at once. The lower id wins on both sides.
        if (c.state === 'calling' && id > c.id) return;
        const old = c.id, ready = c.state === 'calling';
        c.id = id; c.out = false;
        if (ready) { this.tell(peer, { id: old, k: 'end' }); this.connect(c); }
        return;
      }
      if (c) { this.tell(peer, { id, k: 'busy' }); return this.missed(peer, id, m.ts); }
      const ring = this.cur = { id, peer, out: false, state: 'ringing', at: m.ts };
      ring.timer = setTimeout(() => { if (this.cur === ring && !ring.opening) { this.clear(); this.missed(peer, id, m.ts); } }, RING + 10000);
      this.ui.change();
    } else if (k === 'end') {
      this.over.add(id);
      if (same) this.finish(c, c.since ? 'ok' : c.state === 'ringing' ? '' : 'failed');
      if (miss) return this.missed(peer, id, m.ts);
    } else if (!same) return;
    else if ((k === 'busy' || k === 'no') && c.state === 'calling') { this.ui.say(k === 'busy' ? 'They’re in another call.' : 'They declined the call.'); this.finish(c, 'no'); }
    else if (k === 'offer' && c.out && c.state === 'calling') { clearTimeout(c.timer); this.reply(c, sdp).catch(() => this.fail(c)); }
    else if (k === 'answer' && !c.out && c.pc?.signalingState === 'have-local-offer') unpack(sdp).then(s => c.pc.setRemoteDescription({ type: 'answer', sdp: s })).catch(() => this.fail(c));
  }
  async reply(c, sdp) {
    const pc = this.open(c);
    await pc.setRemoteDescription({ type: 'offer', sdp: await unpack(sdp) });
    await pc.setLocalDescription(await pc.createAnswer());
    await this.sendLocal(c, 'answer');
  }

  hangUp() {
    const c = this.cur;
    if (!c) return;
    if (c.state === 'ringing') { this.tell(c.peer, { id: c.id, k: 'no' }); this.others(c); return this.finish(c, 'declined'); }
    if (c.state !== 'asking') this.tell(c.peer, { id: c.id, k: 'end', ...(c.state === 'calling' && { miss: 1 }) });
    this.finish(c, c.since ? 'ok' : c.state === 'asking' ? '' : c.state === 'calling' ? 'no' : 'failed');
  }
  fail(c) {
    if (this.cur !== c) return;
    this.tell(c.peer, { id: c.id, k: 'end' });
    this.ui.say(c.since ? 'The call was cut off.' : 'The call couldn’t connect. Some office and mobile networks block direct calls. Try another network.');
    this.finish(c, c.since ? 'ok' : 'failed');
  }
  finish(c, result) {
    this.clear();
    // A separate id from the missed call's, which our own "taken" message removes.
    if (result) this.chat.logCall(c.peer, c.id + (c.out ? 'o' : 'i'), result, Date.now(), c.since ? Math.round((Date.now() - c.since) / 1000) : 0).catch(() => {});
  }
  async missed(peer, id, ts) { if (await this.chat.logCall(peer, id, 'missed', ts) && Date.now() - ts < 5 * 60000) this.ui.missed(peer); }
  mute() { const c = this.cur; if (!c?.stream) return; c.muted = !c.muted; for (const t of c.stream.getAudioTracks()) t.enabled = !c.muted; this.ui.change(); }
  clear() {
    const c = this.cur; this.cur = null;
    if (c) { clearTimeout(c.timer); silence(c.stream); c.pc?.close(); if (c.audio) c.audio.srcObject = null; c.lock?.release().catch(() => {}); }
    this.ui.change();
  }
  // Before locking or erasing: hang up, and give the other side's app a moment to hear about it.
  async leave() { if (!this.cur) return; this.hangUp(); for (let i = 0; i < 15 && this.chat.outbox.length; i++) await new Promise(r => setTimeout(r, 100)); }
}

// Sounds are generated here, so there is no file to load. Browsers allow sound only after the page has been touched.
let ctx, playing;
const wake = () => { ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); };
export function readySound() { for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, { once: true, capture: true }); }
export function ringing(kind) { // 'in', 'out' or nothing
  if (playing?.kind === kind) return;
  if (playing) { clearInterval(playing.timer); playing.gain?.disconnect(); navigator.vibrate?.(0); playing = null; }
  if (!kind) return;
  const gain = ctx && ctx.createGain();
  if (gain) { gain.gain.value = kind === 'in' ? 0.25 : 0.06; gain.connect(ctx.destination); }
  const tone = (hz, at, len) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.03); g.gain.setValueAtTime(1, t + len - 0.05); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g).connect(gain); o.start(t); o.stop(t + len); };
  const play = () => { if (gain && ctx.state === 'running') { if (kind === 'in') [[660, 0], [880, 0.2], [660, 0.4], [880, 0.6]].forEach(([hz, at]) => tone(hz, at, 0.18)); else tone(425, 0, 1); } if (kind === 'in') navigator.vibrate?.([400, 200, 400]); };
  playing = { kind, gain, timer: setInterval(play, kind === 'in' ? 2200 : 4000) };
  play();
}
