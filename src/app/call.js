// Voice and video calls, straight between two devices. The setup messages travel like any other encrypted, signed message,
// so the media keys in them can't be swapped by anyone in the middle. A ring carries no network details:
// both sides reveal their IP address to each other only after the call is answered.
// In a group call everyone connects to everyone else, so there is no server in the middle there either.
import * as C from './crypto.js';
import { isExtension } from './platform.js';

export const canCallHere = !isExtension && !!globalThis.RTCPeerConnection && !!navigator.mediaDevices?.getUserMedia;
export const callsOn = () => localStorage.calls !== 'off';
// Tells a device its own public address, which two devices on different networks need. It carries no sound or video.
const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];
export const MAX_CALL = 6; // each person sends their picture to all the others, which phones can't do for many more
const ROOM = 3 * 3600000; // a group call nobody has said anything about for this long is over
// Browsers that let us encrypt sound and video ourselves can make quantum-safe calls. Setup messages say so with q.
const canShield = !!globalThis.RTCRtpScriptTransform && 'transform' in RTCRtpSender.prototype, SHIELD = canShield ? { q: 1 } : {};
const RING = 45000, CONNECT = 30000, PART = 1400; // characters of setup that fit in a message of the standard size

const through = (stream, bytes) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
const pack = async sdp => C.b64(new Uint8Array(await through(new CompressionStream('deflate-raw'), new TextEncoder().encode(sdp))));
async function unpack(s) {
  if (typeof s !== 'string' || s.length > 8000) throw new Error('Bad call');
  return new TextDecoder().decode(await through(new DecompressionStream('deflate-raw'), C.unb64(s)));
}
// facing: which camera to use, or nothing for sound only
async function capture(sound, facing, small) {
  const what = [facing && 'camera', sound && 'microphone'].filter(Boolean).join(' and ');
  try { return await navigator.mediaDevices.getUserMedia({ audio: sound && { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: !!facing && { facingMode: facing, width: { ideal: small ? 640 : 1280 }, height: { ideal: small ? 480 : 720 } } }); }
  catch (e) { throw new Error(e.name === 'NotFoundError' ? `No ${what} was found.` : e.name === 'NotAllowedError' ? `SendBloc needs your ${what} for this. Allow it for this site in your browser’s settings.` : `Your ${what} couldn’t be used. Another app may be using it.`); }
}
// Only the formats every browser shares, which keeps the setup messages the same size as text messages.
// Our own encryption needs VP8: browsers look inside H.264 while sending it.
function trim(t, kind, safe) {
  const ok = c => safe && /h264/i.test(c.mimeType) ? false : kind === 'audio' ? /opus/i.test(c.mimeType) : /vp8|rtx/i.test(c.mimeType) || (/h264/i.test(c.mimeType) && /packetization-mode=1/.test(c.sdpFmtpLine) && /profile-level-id=42e0/i.test(c.sdpFmtpLine));
  try { t.setCodecPreferences(RTCRtpReceiver.getCapabilities(kind).codecs.filter(ok)); } catch {}
}
const silence = stream => stream?.getTracks().forEach(t => t.stop());

export class Calls {
  // ui: change() redraws, say(text) shows a notice, missed(person) alerts about a missed call
  constructor(chat, ui) { this.chat = chat; this.ui = ui; this.cur = null; this.over = new Set(); chat.onCall = (m, mine) => this.take(m, mine); chat.onParty = (m, mine) => this.takeParty(m, mine); }
  tell(to, call) { this.chat.post([to], { call }); }
  others(c) { this.tell(this.chat.me.pub, { id: c.id, k: 'taken' }); } // our other devices stop ringing

  // c.video: it began as a video call. c.eye: our camera, while it's on. c.far: their picture. c.theirCam: they say it's on.
  async gather(c, video) {
    const s = await capture(true, video && 'user', c.group);
    if (this.cur !== c) { silence(s); return false; }
    c.stream = new MediaStream(s.getAudioTracks()); c.eye = s.getVideoTracks()[0]; c.facing = 'user';
    return true;
  }
  async start(peer, video = false) {
    if (this.cur?.state === 'ringing' && this.cur.peer === peer) return this.answer(video); // they were a moment faster
    if (this.cur) throw new Error('You’re already in a call.');
    if (!this.chat.online) throw new Error('No connection. Try again in a moment.');
    const c = this.cur = { id: C.newId(), peer, video, out: true, state: 'asking' };
    this.ui.change();
    try { if (!await this.gather(c, video)) return; } catch (e) { if (this.cur === c) this.clear(); throw e; }
    if (!c.out) return this.connect(c); // they rang us in the meantime
    c.state = 'calling'; this.ui.change();
    this.tell(peer, { id: c.id, k: 'ring', ...SHIELD, ...(video && { v: 1 }) }); this.chat.wakeUp([peer], true);
    c.timer = setTimeout(() => this.hangUp(), RING);
  }
  async answer(video = false) {
    const c = this.cur;
    if (c?.state !== 'ringing' || c.opening) return;
    c.opening = true;
    try { if (!await this.gather(c, video)) return; } catch (e) { c.opening = false; throw e; }
    if (c.group) return this.enter(c);
    await this.connect(c);
  }
  // Quantum-safe media. q.safe is decided before the connection is made and never changes, so nothing can turn it off later.
  shield(c, q) {
    if (!q.safe) return;
    q.worker = new Worker('media.js');
    q.worker.onerror = () => { if (this.cur === c) c.group ? this.lose(c, q) : this.fail(c); };
  }
  guard(q, t, kind) {
    if (!q.safe) return;
    t.sender.transform = new RTCRtpScriptTransform(q.worker, { kind, dir: 'out' });
    t.receiver.transform = new RTCRtpScriptTransform(q.worker, { kind, dir: 'into' });
  }
  propose(q) { if (q.safe) { q.eph = C.callOffer(); q.extra = C.b64(q.eph.publicKey); } }
  setKeys(c, q, shared, offering, ek, ct) {
    const me = this.chat.me.pub, them = q.pub || c.peer, key = C.callKeys(shared, { id: c.id, offerer: offering ? me : them, answerer: offering ? them : me, ek, ct });
    q.worker.postMessage({ out: { audio: key(me, 'audio'), video: key(me, 'video') }, into: { audio: key(them, 'audio'), video: key(them, 'video') } });
    q.eph = null;
  }
  // Their offer: q.safe follows from whether it has a key. We only get one after saying we can use it.
  meet(q, text) { const [sdp, ek] = text.split('.'); q.safe = canShield && !!ek; if (ek && !q.safe) throw new Error('Bad call'); return [sdp, ek && C.unb64(ek)]; }
  agree(c, q, ek) { if (!q.safe) return; const { cipherText, sharedSecret } = C.callAnswer(ek); this.setKeys(c, q, sharedSecret, false, ek, cipherText); q.extra = C.b64(cipherText); }
  async settle(c, q, text) {
    const [sdp, ct] = text.split('.');
    if (q.safe) { if (!ct) throw new Error('Bad call'); const box = C.unb64(ct); this.setKeys(c, q, C.callOpen(box, q.eph), true, q.eph.publicKey, box); }
    await q.pc.setRemoteDescription({ type: 'answer', sdp: await unpack(sdp) });
  }
  get safe() { const l = this.cur ? this.links(this.cur).filter(q => q.state !== 'lost') : []; return l.length > 0 && l.every(q => q.safe); }

  // The person who answers makes the first offer.
  async connect(c) {
    clearTimeout(c.timer);
    this.others(c);
    try {
      this.propose(c);
      const pc = this.open(c);
      await this.picture(c, pc.addTransceiver('video', { direction: 'sendrecv' }));
      await pc.setLocalDescription(await pc.createOffer());
      await this.sendLocal(c, 'offer');
    } catch { this.fail(c); }
  }
  open(c) {
    c.state = 'connecting'; c.timer = setTimeout(() => this.fail(c), CONNECT);
    const pc = this.plug(c, c);
    pc.onconnectionstatechange = () => {
      if (this.cur !== c) return;
      const s = pc.connectionState;
      c.weak = s === 'disconnected';
      if (s === 'connected') { clearTimeout(c.timer); this.begun(c); }
      if (s === 'failed') return this.fail(c);
      this.ui.change();
    };
    this.ui.change();
    return pc;
  }
  begun(c) {
    c.state = 'on';
    if (c.since) return;
    c.since = Date.now();
    navigator.wakeLock?.request('screen').then(l => { if (this.cur === c) c.lock = l; else l.release(); }).catch(() => {});
  }
  // Opens the connection to one person. q holds what belongs to them; in a call between two that is the call itself.
  plug(c, q) {
    const live = () => this.cur === c && (q === c || c.peers.get(q.pub) === q);
    const pc = q.pc = new RTCPeerConnection({ iceServers: SERVERS });
    for (const t of c.stream.getAudioTracks()) pc.addTrack(t, c.stream);
    this.shield(c, q);
    for (const t of pc.getTransceivers()) { trim(t, 'audio'); this.guard(q, t, 'audio'); }
    // Tells the other side when a camera goes on or off
    const line = q.line = pc.createDataChannel('state', { negotiated: true, id: 0 });
    line.onopen = () => { if (live()) { this.sayCamera(c); this.ui.change(); } };
    line.onmessage = e => { if (!live() || typeof e.data !== 'string' || e.data.length > 100) return; q.theirCam = e.data === 'camera on'; if (q.theirCam) c.video = true; this.ui.change(); };
    pc.ontrack = e => { if (e.track.kind === 'video') { q.far = e.track; return this.ui.change(); } if (!live()) return; q.audio ||= Object.assign(new Audio(), { autoplay: true }); q.audio.srcObject = new MediaStream([e.track]); q.audio.play().catch(() => {}); };
    return pc;
  }
  unplug(q) { clearTimeout(q.timer); q.worker?.terminate(); q.eph = null; q.pc?.close(); if (q.audio) q.audio.srcObject = null; }
  links(c) { return c.group ? [...c.peers.values()] : [c]; }
  // Every call has room for video, so a camera can go on later without setting the call up again.
  async picture(c, t, q = c) { t.direction = 'sendrecv'; trim(t, 'video', q.safe); this.guard(q, t, 'video'); q.sender = t.sender; if (c.eye) await t.sender.replaceTrack(c.eye); }
  sayCamera(c) { for (const q of this.links(c)) if (q.line?.readyState === 'open') q.line.send(c.eye ? 'camera on' : 'camera off'); }
  film(c) { return Promise.all(this.links(c).map(q => q.sender?.replaceTrack(c.eye || null).catch(() => {}))); }
  get canFilm() { return !!this.cur && this.links(this.cur).some(q => q.sender && q.line?.readyState === 'open'); }
  async camera(facing) { // turns it on or off, or switches to the given one
    const c = this.cur;
    if (!c || !this.canFilm || c.turning) return;
    c.turning = true;
    try {
      const off = c.eye && !facing;
      c.eye?.stop(); c.eye = null; // phones can only use one camera at a time
      if (off) await this.film(c);
      else {
        let s;
        try { s = await capture(false, facing || c.facing, c.group); } catch (e) { await this.film(c); throw e; }
        if (this.cur !== c) return silence(s);
        c.eye = s.getVideoTracks()[0]; c.facing = facing || c.facing; c.video = true;
        await this.film(c);
      }
    } finally { c.turning = false; if (this.cur === c) { this.sayCamera(c); this.ui.change(); } }
  }
  flip() { return this.camera(this.cur?.facing === 'user' ? 'environment' : 'user'); }
  // Waits briefly for network addresses, so they all go in one message.
  async sendLocal(c, k) { for (const part of await this.local(c)) if (this.cur === c) this.tell(c.peer, { id: c.id, k, ...part }); }
  async local({ pc, extra }) {
    if (pc.iceGatheringState !== 'complete') await new Promise(ok => { const t = setTimeout(ok, 2000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
    const sdp = await pack(pc.localDescription.sdp) + (extra ? '.' + extra : '');
    // Devices with many network addresses need more than one message. A bigger one would stand out.
    const of = Math.ceil(sdp.length / PART);
    return Array.from({ length: of }, (_, i) => ({ i, of, sdp: sdp.slice(i * PART, (i + 1) * PART) }));
  }

  async take(m, mine) {
    const { id, k, miss, v, q } = m.body.call, safe = canShield && !!q, video = !!v, peer = m.from, c = this.cur;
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
        c.id = id; c.out = false; c.safe = safe;
        if (ready) { this.tell(peer, { id: old, k: 'end' }); this.connect(c); }
        return;
      }
      if (c) { this.tell(peer, { id, k: 'busy' }); return this.missed(peer, id, m.ts, video); }
      const ring = this.cur = { id, peer, video, safe, out: false, state: 'ringing', at: m.ts };
      ring.timer = setTimeout(() => { if (this.cur === ring && !ring.opening) { this.clear(); this.missed(peer, id, m.ts, video); } }, RING + 10000);
      this.ui.change();
    } else if (k === 'end') {
      this.over.add(id);
      if (same) this.finish(c, c.since ? 'ok' : c.state === 'ringing' ? '' : 'failed');
      if (miss) return this.missed(peer, id, m.ts, video);
    } else if (!same) return;
    else if ((k === 'busy' || k === 'no') && c.state === 'calling') { this.ui.say(k === 'busy' ? 'They’re in another call.' : 'They declined the call.'); this.finish(c, 'no'); }
    else if (k === 'offer' && c.out && c.state === 'calling') { const sdp = this.join(c, m.body.call); if (sdp) { clearTimeout(c.timer); this.reply(c, sdp).catch(() => this.fail(c)); } }
    else if (k === 'answer' && !c.out && c.pc?.signalingState === 'have-local-offer') { const sdp = this.join(c, m.body.call); if (sdp) this.settle(c, c, sdp).catch(() => this.fail(c)); }
  }
  // Collects the parts in any order. Returns the whole text once, when the last one arrives.
  join(c, { k, i = 0, of = 1, sdp }) {
    if (!(Number.isInteger(i) && Number.isInteger(of) && i >= 0 && i < of && of <= 9) || typeof sdp !== 'string') return null;
    const parts = (c.parts ||= {})[k] ||= {};
    if (i in parts) return null;
    parts[i] = sdp;
    return Object.keys(parts).length === of ? Array.from({ length: of }, (_, n) => parts[n]).join('') : null;
  }
  async reply(c, text) {
    const [sdp, ek] = this.meet(c, text), pc = this.open(c);
    this.agree(c, c, ek);
    await pc.setRemoteDescription({ type: 'offer', sdp: await unpack(sdp) });
    const t = pc.getTransceivers().find(x => x.receiver.track.kind === 'video');
    if (t) await this.picture(c, t);
    await pc.setLocalDescription(await pc.createAnswer());
    await this.sendLocal(c, 'answer');
  }

  hangUp() {
    const c = this.cur;
    if (!c) return;
    if (c.group) return this.quit(c);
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
  // Group calls. There is no host: anyone in the group can walk in or out while somebody is in the call.
  // 'ring' starts one, 'here' says we're in it, 'bye' that we left. Of every two people, the one with the lower key makes
  // the offer. s marks one visit by one device, so replies meant for an earlier visit or another device are ignored.
  mates(conv) { const cv = this.chat.convs[conv], me = this.chat.me.pub; return cv ? cv.members.filter(p => p !== me && !cv.gone?.includes(p) && this.chat.convs[p]?.state !== 'blocked') : []; }
  say(c, to, party) { return this.saying = this.chat.signal(to, { party: { id: c.id, g: c.conv.slice(2), s: c.s, ...party } }); }
  static group(id, conv, more) { return { id, conv, peer: conv, group: true, peers: new Map(), s: C.newId().slice(0, 8), at: Date.now(), ...more }; }
  // The call going on in a group, if any, and who is in it as far as we've heard.
  room(conv) {
    const mates = this.mates(conv);
    for (const [id, r] of Object.entries(this.chat.rooms)) {
      if (r.conv !== conv) continue;
      const who = mates.filter(p => r.who[p]?.on && r.who[p].t > Date.now() - ROOM);
      if (who.length) return { id, who, v: r.v };
    }
    return null;
  }
  inside(c) { return !!c?.group && ['calling', 'connecting', 'on'].includes(c.state); }
  async startGroup(conv, video = false) {
    if (this.cur?.state === 'ringing' && this.cur.peer === conv) return this.answer(video);
    if (this.cur) throw new Error('You’re already in a call.');
    if (!this.chat.online) throw new Error('No connection. Try again in a moment.');
    const c = this.cur = Calls.group(C.newId(), conv, { video, out: true, state: 'asking' });
    this.ui.change();
    try { if (!await this.gather(c, video)) return; } catch (e) { if (this.cur === c) this.clear(); throw e; }
    const room = this.room(conv);
    if (room) { c.id = room.id; c.out = false; return this.enter(c); }
    c.state = 'calling'; this.ui.change();
    this.say(c, this.mates(conv), { k: 'ring', ...(video && { v: 1 }) }); this.chat.wakeUp(this.mates(conv), true);
    c.timer = setTimeout(() => { if (!c.peers.size) this.quit(c); }, RING);
  }
  enter(c) {
    clearTimeout(c.timer); c.state = 'connecting';
    this.chat.signal([this.chat.me.pub], { party: { id: c.id, g: c.conv.slice(2), k: 'taken', s: c.s } });
    this.say(c, this.mates(c.conv), { k: 'here', ...SHIELD });
    c.timer = setTimeout(() => { if (this.cur !== c || c.peers.size) return; delete this.chat.rooms[c.id]; this.ui.say('Nobody is in this call any more.'); this.quit(c); }, CONNECT);
    this.ui.change();
  }
  quit(c) {
    if (c.state === 'ringing') { this.chat.signal([this.chat.me.pub], { party: { id: c.id, g: c.conv.slice(2), k: 'taken', s: c.s } }); return this.finish(c, 'declined'); }
    if (c.state !== 'asking') this.say(c, this.mates(c.conv), { k: 'bye' });
    this.finish(c, c.since ? 'ok' : c.state === 'calling' ? 'no' : '');
  }
  seat(c, pub, s) {
    const old = c.peers.get(pub);
    if (old) this.unplug(old);
    const q = { pub, s, state: 'connecting' };
    c.peers.set(pub, q);
    q.timer = setTimeout(() => this.lose(c, q), CONNECT);
    this.ui.change();
    return q;
  }
  // Their place stays, marked as not connected, until they leave or try again.
  lose(c, q) { if (this.cur !== c || c.peers.get(q.pub) !== q) return; this.unplug(q); q.state = 'lost'; q.theirCam = false; if (!this.alone(c)) this.ui.change(); }
  alone(c) {
    if ([...c.peers.values()].some(q => q.state !== 'lost')) return false;
    if (!c.peers.size && !c.since) return false;
    this.ui.say(c.since ? 'Everyone else has left the call.' : 'The call couldn’t connect. Some office and mobile networks block direct calls. Try another network.');
    this.quit(c); return true;
  }
  drop(c, q) { this.unplug(q); c.peers.delete(q.pub); if (!this.alone(c)) this.ui.change(); }
  link(c, q) {
    const pc = this.plug(c, q);
    pc.onconnectionstatechange = () => {
      if (this.cur !== c || c.peers.get(q.pub) !== q) return;
      const s = pc.connectionState;
      if (s === 'failed') return this.lose(c, q);
      if (s === 'connected') { clearTimeout(q.timer); clearTimeout(c.timer); this.begun(c); this.slim(q); }
      if (s === 'connected' || s === 'disconnected') q.state = s === 'connected' ? 'on' : 'weak';
      this.ui.change();
    };
    return pc;
  }
  slim(q) { try { const p = q.sender.getParameters(); if (p.encodings?.[0]) { p.encodings[0].maxBitrate = 400000; q.sender.setParameters(p).catch(() => {}); } } catch {} }
  async invite(c, q) {
    this.propose(q);
    const pc = this.link(c, q);
    await this.picture(c, pc.addTransceiver('video', { direction: 'sendrecv' }), q);
    await pc.setLocalDescription(await pc.createOffer());
    await this.pass(c, q, 'offer');
  }
  async accept(c, q, text) {
    const [sdp, ek] = this.meet(q, text), pc = this.link(c, q);
    this.agree(c, q, ek);
    await pc.setRemoteDescription({ type: 'offer', sdp: await unpack(sdp) });
    const t = pc.getTransceivers().find(x => x.receiver.track.kind === 'video');
    if (t) await this.picture(c, t, q);
    await pc.setLocalDescription(await pc.createAnswer());
    await this.pass(c, q, 'answer');
  }
  async pass(c, q, k) { for (const part of await this.local(q)) if (this.cur === c && c.peers.get(q.pub) === q) this.say(c, [q.pub], { k, r: q.s, ...part }); }
  async takeParty(m, mine) {
    const b = m.body.party, { id, g, k, s, r, v } = b, conv = 'g:' + g, from = m.from, chat = this.chat, c = this.cur;
    if (![id, g].every(x => typeof x === 'string' && /^[0-9a-f]{32}$/.test(x)) || typeof s !== 'string' || s.length > 16) return;
    const here = c?.group && c.id === id && c.conv === conv;
    if (mine) {
      if (k !== 'taken') return;
      if (here && c.state === 'ringing' && !c.opening) this.clear();
      else if (here && this.inside(c) && s !== c.s && m.ts > c.at) { this.clear(); this.ui.say('You joined this call on another device.'); }
      return chat.wipe('notice', id, false);
    }
    if (chat.convs[conv]?.state !== 'ok' || !this.mates(conv).includes(from) || !callsOn()) return;
    if (['ring', 'here', 'bye'].includes(k) && m.ts > Date.now() - ROOM) {
      const ids = Object.keys(chat.rooms), seen = x => Math.max(...Object.values(chat.rooms[x].who).map(p => p.t), 0);
      if (!chat.rooms[id] && ids.length >= 100) delete chat.rooms[ids.sort((x, y) => seen(x) - seen(y))[0]];
      const room = chat.rooms[id] ||= { conv, who: {} };
      if (room.conv !== conv) return;
      if (v) room.v = 1;
      if (!(room.who[from]?.t > m.ts)) room.who[from] = { t: Math.min(m.ts, Date.now()), on: k !== 'bye' };
      this.ui.room();
    }
    const q = here && c.peers.get(from);
    if (k === 'ring') {
      if (chat.wiped['notice' + id] || here) return;
      if (Date.now() - m.ts > RING + 15000 || !this.room(conv)) return this.missed(conv, id, m.ts, !!v);
      // A contact can add us to a group with strangers. Those can't ring us until we've accepted it or taken part.
      if (chat.convs[from]?.state !== 'ok' && !chat.convs[conv].accepted) return;
      if (!canCallHere) { setTimeout(() => this.missed(conv, id, m.ts, !!v), RING); return; } // removed again if another device answers
      if (c?.conv === conv && c.state === 'asking') return; // we'll join theirs
      if (c?.conv === conv && c.group && c.state !== 'ringing') {
        // Two people started one at the same moment. Everybody ends up in the one with the lower id.
        // Only before anybody has joined, or one member could pull people out of a call that is going on.
        if (id > c.id || c.state !== 'calling' || c.peers.size) return;
        this.say(c, this.mates(conv), { k: 'bye' });
        c.peers.forEach(x => this.unplug(x)); c.peers.clear();
        c.id = id; c.s = C.newId().slice(0, 8); c.out = false;
        return this.enter(c);
      }
      if (c && !(c.group && c.conv === conv && c.state === 'ringing' && id < c.id)) return c.conv === conv ? undefined : this.missed(conv, id, m.ts, !!v);
      if (c) this.clear();
      const ring = this.cur = Calls.group(id, conv, { caller: from, video: !!v, out: false, state: 'ringing', ts: m.ts });
      ring.timer = setTimeout(() => { if (this.cur === ring && !ring.opening) { this.clear(); this.missed(conv, id, m.ts, !!v); } }, RING + 10000);
      return this.ui.change();
    }
    if (k === 'bye') {
      if (here && c.state === 'ringing' && !c.opening && !this.room(conv)) { this.clear(); return this.missed(conv, id, c.ts, c.video); }
      if (q && q.s === s) this.drop(c, q);
      return;
    }
    if (!here || !this.inside(c)) return;
    if (k === 'full' && r === c.s && c.state === 'connecting' && !c.peers.size) { this.ui.say(`This call is full. Up to ${MAX_CALL} people can be in one.`); return this.quit(c); }
    if (k === 'here') {
      if (q?.s === s) return;
      if (!q && c.peers.size >= MAX_CALL - 1) return void this.say(c, [from], { k: 'full', r: s });
      const n = this.seat(c, from, s); n.safe = canShield && !!b.q;
      if (chat.me.pub < from) this.invite(c, n).catch(() => this.lose(c, n)); else this.say(c, [from], { k: 'here', ...SHIELD });
    } else if (k === 'offer' && r === c.s && from < chat.me.pub) {
      if (!q && c.peers.size >= MAX_CALL - 1) return;
      const n = q?.s === s ? q : this.seat(c, from, s);
      const sdp = !n.pc && this.join(n, b);
      if (sdp) this.accept(c, n, sdp).catch(() => this.lose(c, n));
    } else if (k === 'answer' && r === c.s && q?.s === s && q.pc?.signalingState === 'have-local-offer') {
      const sdp = this.join(q, b);
      if (sdp) this.settle(c, q, sdp).catch(() => this.lose(c, q));
    }
  }
  // After any change to a group: people who are no longer in it leave the call too.
  check() {
    const c = this.cur;
    if (!c) return;
    if (!c.group) { if (this.chat.convs[c.peer]?.state !== 'ok') this.hangUp(); return; }
    if (this.chat.convs[c.conv]?.state !== 'ok') return this.quit(c);
    const mates = this.mates(c.conv);
    for (const q of [...c.peers.values()]) if (this.cur === c && !mates.includes(q.pub)) this.drop(c, q);
  }
  mute() { const c = this.cur; if (!c?.stream) return; c.muted = !c.muted; for (const t of c.stream.getAudioTracks()) t.enabled = !c.muted; this.ui.change(); }
  clear() {
    const c = this.cur; this.cur = null;
    if (c) { clearTimeout(c.timer); silence(c.stream); c.eye?.stop(); this.links(c).forEach(q => this.unplug(q)); c.lock?.release().catch(() => {}); }
    this.ui.change();
  }
  // Before locking or erasing: hang up, and give the other side's app a moment to hear about it.
  async leave() { if (!this.cur) return; this.hangUp(); await this.saying; for (let i = 0; i < 15 && this.chat.outbox.length; i++) await new Promise(r => setTimeout(r, 100)); }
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
