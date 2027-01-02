// Passes an alert to the push service of someone's phone or browser. Browsers can't contact those services directly.
// It has no database, keeps no logs of its own and holds no keys: the sender's app signs and encrypts the alert, so all
// this sees is which push address to deliver to and the connection asking for it.
const HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
// Limits how often alerts can be sent, per minute: to one device, and from one connection. Only counts are kept, for that minute,
// in memory and under scrambled names, and each running copy of this has its own.
const { createHmac, randomBytes } = require('node:crypto'), salt = randomBytes(32), TO = 60, FROM = 600; let counts = new Map(), minute = 0;
function tooMany(name, most) {
  const m = Math.floor(Date.now() / 60000); if (m !== minute || counts.size > 50000) { minute = m; counts = new Map(); }
  const k = createHmac('sha256', salt).update(name).digest('base64'), n = (counts.get(k) || 0) + 1; counts.set(k, n); return n > most;
}
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'content-type'); res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const ip = req.headers?.['x-real-ip']; if (ip && tooMany('from ' + ip, FROM)) { res.setHeader('Retry-After', '60'); return res.status(429).json({ error: 'Too many requests' }); }
  let b, url; // reading the body throws when it isn't valid JSON
  try { b = req.body; if (typeof b === 'string') b = JSON.parse(b); url = new URL(b.e); } catch { return res.status(400).json({ error: 'Bad request' }); }
  const text = (s, re, max) => typeof s === 'string' && s.length <= max && re.test(s);
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !HOSTS.test(url.hostname) || url.href.length > 1200 || !text(b.auth, /^vapid t=[\w.-]+, k=[\w-]+$/, 800) || !text(b.body, /^[\w-]+$/, 1000) || typeof b.call !== 'boolean' || ![undefined, true].includes(b.remind)) return res.status(400).json({ error: 'Bad request' });
  if (tooMany('to ' + url.href, TO)) { res.setHeader('Retry-After', '60'); return res.status(429).json({ error: 'Too many requests' }); }
  try {
    const r = await fetch(url.href, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), body: Buffer.from(b.body, 'base64url'),
      headers: { Authorization: b.auth, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: b.call ? '40' : b.remind ? '1800' : '86400', Urgency: 'high', Topic: b.call ? 'call' : b.remind ? 'reminder' : 'message' } });
    return res.status(200).json({ ok: r.ok, gone: r.status === 404 || r.status === 410 });
  } catch { return res.status(200).json({ ok: false, gone: false }); }
};
