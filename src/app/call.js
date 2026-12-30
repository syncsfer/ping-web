// Voice and video calls, straight between two devices. The setup messages travel like any other encrypted, signed message,
// so the media keys in them can't be swapped by anyone in the middle. A ring carries no network details:
// both sides reveal their IP address to each other only after the call is answered.
import * as C from './crypto.js';
import { isExtension } from './platform.js';

export const canCallHere = !isExtension && !!globalThis.RTCPeerConnection && !!navigator.mediaDevices?.getUserMedia;
export const callsOn = () => localStorage.calls !== 'off';
// Tells a device its own public address, which two devices on different networks need. It carries no sound or video.
const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const RING = 45000, CONNECT = 30000, PART = 1400; // characters of setup that fit in a message of the standard size

const through = (stream, bytes) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
const pack = async sdp => C.b64(new Uint8Array(await through(new CompressionStream('deflate-raw'), new TextEncoder().encode(sdp))));
async function unpack(s) {
  if (typeof s !== 'string' || s.length > 8000) throw new Error('Bad call');
  return new TextDecoder().decode(await through(new DecompressionStream('deflate-raw'), C.unb64(s)));
}
// facing: which camera to use, or nothing for sound only
async function capture(sound, facing) {
  const what = [facing && 'camera', sound && 'microphone'].filter(Boolean).join(' and ');
  try { return await navigator.mediaDevices.getUserMedia({ audio: sound && { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: !!facing && { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } }); }
  catch (e) { throw new Error(e.name === 'NotFoundError' ? `No ${what} was found.` : e.name === 'NotAllowedError' ? `SendBloc needs your ${what} for this. Allow it for this site in your browser’s settings.` : `Your ${what} couldn’t be used. Another app may be using it.`); }
}
// Only the formats every browser shares, which keeps the setup messages the same size as text messages.
function trim(t, kind) {
  const ok = c => kind === 'audio' ? /opus/i.test(c.mimeType) : /vp8|rtx/i.test(c.mimeType) || (/h264/i.test(c.mimeType) && /packetization-mode=1/.test(c.sdpFmtpLine) && /profile-level-id=42e0/i.test(c.sdpFmtpLine));
  try { t.setCodecPreferences(RTCRtpReceiver.getCapabilities(kind).codecs.filter(ok)); } catch {}
}
const silence = stream => stream?.getTracks().forEach(t => t.stop());

export class Calls {
  // ui: change() redraws, say(text) shows a notice, missed(person) alerts about a missed call
  constructor(chat, ui) { this.chat = chat; this.ui = ui; this.cur = null; this.over = new Set(); chat.onCall = (m, mine) => this.take(m, mine); }
  tell(to, call) { this.chat.post([to], { call }); }
  others(c) { this.tell(this.chat.me.pub, { id: c.id, k: 'taken' }); } // our other devices stop ringing

  // c.video: it began as a video call. c.eye: our camera, while it's on. c.far: their picture. c.theirCam: they say it's on.
  async gather(c, video) {
    const s = await capture(true, video && 'user');
    if (this.cur !== c) { silence(s); return false; }
    c.stream = new MediaStream(s.getAudioTracks()); c.eye = s.getVideoTracks()[0]; c.facing = 'user';
    return true;
  }
  async start(peer, video = false) {
    if (this.cur) throw new Error('You’re already in a call.');
    if (!this.chat.online) throw new Error('No connection. Try again in a moment.');
    const c = this.cur = { id: C.newId(), peer, video, out: true, state: 'asking' };
    this.ui.change();
    try { if (!await this.gather(c, video)) return; } catch (e) { if (this.cur === c) this.clear(); throw e; }
    if (!c.out) return this.connect(c); // they rang us in the meantime
    c.state = 'calling'; this.ui.change();
    this.tell(peer, { id: c.id, k: 'ring', ...(video && { v: 1 }) });
    c.timer = setTimeout(() => this.hangUp(), RING);
  }
  async answer(video = false) {
    const c = this.cur;
    if (c?.state !== 'ringing' || c.opening) return;
    c.opening = true;
    try { if (!await this.gather(c, video)) return; } catch (e) { c.opening = false; throw e; }
    await this.connect(c);
  }
  // The person who answers makes the first offer.
  async connect(c) {
    clearTimeout(c.timer);
    this.others(c);
    try {
      const pc = this.open(c);
      await this.picture(c, pc.addTransceiver('video', { direction: 'sendrecv' }));
      await pc.setLocalDescription(await pc.createOffer());
      await this.sendLocal(c, 'offer');
    } catch { this.fail(c); }
  }
  open(c) {
    c.state = 'connecting'; c.timer = setTimeout(() => this.fail(c), CONNECT);
    const pc = c.pc = new RTCPeerConnection({ iceServers: SERVERS });
    for (const t of c.stream.getAudioTracks()) pc.addTrack(t, c.stream);
    for (const t of pc.getTransceivers()) trim(t, 'audio');
    // Tells the other side when a camera goes on or off
    const line = c.line = pc.createDataChannel('state', { negotiated: true, id: 0 });
    line.onopen = () => { if (this.cur === c) { this.sayCamera(c); this.ui.change(); } };
    line.onmessage = e => { if (this.cur !== c || typeof e.data !== 'string' || e.data.length > 100) return; c.theirCam = e.data === 'camera on'; if (c.theirCam) c.video = true; this.ui.change(); };
    pc.ontrack = e => { if (e.track.kind === 'video') { c.far = e.track; return this.ui.change(); } c.audio ||= Object.assign(new Audio(), { autoplay: true }); c.audio.srcObject = new MediaStream([e.track]); c.audio.play().catch(() => {}); };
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
  // Every call has room for video, so a camera can go on later without setting the call up again.
  async picture(c, t) { t.direction = 'sendrecv'; trim(t, 'video'); c.sender = t.sender; if (c.eye) await t.sender.replaceTrack(c.eye); }
  sayCamera(c) { if (c.line?.readyState === 'open') c.line.send(c.eye ? 'camera on' : 'camera off'); }
  get canFilm() { return !!this.cur?.sender && this.cur.line?.readyState === 'open'; }
  async camera(facing) { // turns it on or off, or switches to the given one
    const c = this.cur;
    if (!c || !this.canFilm || c.turning) return;
    c.turning = true;
    try {
      const off = c.eye && !facing;
      c.eye?.stop(); c.eye = null; // phones can only use one camera at a time
      if (off) await c.sender.replaceTrack(null);
      else {
        let s;
        try { s = await capture(false, facing || c.facing); } catch (e) { await c.sender.replaceTrack(null).catch(() => {}); throw e; }
        if (this.cur !== c) return silence(s);
        c.eye = s.getVideoTracks()[0]; c.facing = facing || c.facing; c.video = true;
        await c.sender.replaceTrack(c.eye);
      }
    } finally { c.turning = false; if (this.cur === c) { this.sayCamera(c); this.ui.change(); } }
  }
  flip() { return this.camera(this.cur?.facing === 'user' ? 'environment' : 'user'); }
  // Waits briefly for network addresses, so they all go in one message.
  async sendLocal(c, k) {
    const pc = c.pc;
    if (pc.iceGatheringState !== 'complete') await new Promise(ok => { const t = setTimeout(ok, 2000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
    const sdp = await pack(pc.localDescription.sdp);
    if (this.cur !== c) return;
    // Devices with many network addresses need more than one message. A bigger one would stand out.
    const of = Math.ceil(sdp.length / PART);
    for (let i = 0; i < of; i++) this.tell(c.peer, { id: c.id, k, i, of, sdp: sdp.slice(i * PART, (i + 1) * PART) });
  }

  async take(m, mine) {
    const { id, k, miss, v } = m.body.call, video = !!v, peer = m.from, c = this.cur;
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
      if (Date.now() - m.ts > RING + 15000) return this.missed(peer, id, m.ts, video);
      if (!canCallHere) return; // the caller's own notice tells us if nobody answered
      if (c?.peer === peer && c.out && ['asking', 'calling'].includes(c.state)) {
        // Both called at once. The lower id wins on both sides.
        if (c.state === 'calling' && id > c.id) return;
        const old = c.id, ready = c.state === 'calling';
        c.id = id; c.out = false;
        if (ready) { this.tell(peer, { id: old, k: 'end' }); this.connect(c); }
        return;
      }
      if (c) { this.tell(peer, { id, k: 'busy' }); return this.missed(peer, id, m.ts, video); }
      const ring = this.cur = { id, peer, video, out: false, state: 'ringing', at: m.ts };
      ring.timer = setTimeout(() => { if (this.cur === ring && !ring.opening) { this.clear(); this.missed(peer, id, m.ts, video); } }, RING + 10000);
      this.ui.change();
    } else if (k === 'end') {
      this.over.add(id);
      if (same) this.finish(c, c.since ? 'ok' : c.state === 'ringing' ? '' : 'failed');
      if (miss) return this.missed(peer, id, m.ts, video);
    } else if (!same) return;
    else if ((k === 'busy' || k === 'no') && c.state === 'calling') { this.ui.say(k === 'busy' ? 'They’re in another call.' : 'They declined the call.'); this.finish(c, 'no'); }
    else if (k === 'offer' && c.out && c.state === 'calling') { const sdp = this.join(c, m.body.call); if (sdp) { clearTimeout(c.timer); this.reply(c, sdp).catch(() => this.fail(c)); } }
    else if (k === 'answer' && !c.out && c.pc?.signalingState === 'have-local-offer') { const sdp = this.join(c, m.body.call); if (sdp) unpack(sdp).then(s => c.pc.setRemoteDescription({ type: 'answer', sdp: s })).catch(() => this.fail(c)); }
  }
  // Collects the parts in any order. Returns the whole text once, when the last one arrives.
  join(c, { k, i = 0, of = 1, sdp }) {
    if (!(Number.isInteger(i) && Number.isInteger(of) && i >= 0 && i < of && of <= 6) || typeof sdp !== 'string') return null;
    const parts = (c.parts ||= {})[k] ||= {};
    if (i in parts) return null;
    parts[i] = sdp;
    return Object.keys(parts).length === of ? Array.from({ length: of }, (_, n) => parts[n]).join('') : null;
  }
  async reply(c, sdp) {
    const pc = this.open(c);
    await pc.setRemoteDescription({ type: 'offer', sdp: await unpack(sdp) });
    const t = pc.getTransceivers().find(x => x.receiver.track.kind === 'video');
    if (t) await this.picture(c, t);
    await pc.setLocalDescription(await pc.createAnswer());
    await this.sendLocal(c, 'answer');
  }

  hangUp() {
    const c = this.cur;
    if (!c) return;
    if (c.state === 'ringing') { this.tell(c.peer, { id: c.id, k: 'no' }); this.others(c); return this.finish(c, 'declined'); }
    if (c.state !== 'asking') this.tell(c.peer, { id: c.id, k: 'end', ...(c.state === 'calling' && { miss: 1, ...(c.video && { v: 1 }) }) });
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
    if (result) this.chat.logCall(c.peer, c.id + (c.out ? 'o' : 'i'), result, Date.now(), c.since ? Math.round((Date.now() - c.since) / 1000) : 0, c.video).catch(() => {});
  }
  async missed(peer, id, ts, video) { if (await this.chat.logCall(peer, id, 'missed', ts, 0, video) && Date.now() - ts < 5 * 60000) this.ui.missed(peer); }
  mute() { const c = this.cur; if (!c?.stream) return; c.muted = !c.muted; for (const t of c.stream.getAudioTracks()) t.enabled = !c.muted; this.ui.change(); }
  clear() {
    const c = this.cur; this.cur = null;
    if (c) { clearTimeout(c.timer); silence(c.stream); c.eye?.stop(); c.pc?.close(); if (c.audio) c.audio.srcObject = null; c.lock?.release().catch(() => {}); }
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
