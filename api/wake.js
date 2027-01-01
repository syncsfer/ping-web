// Passes an alert to the push service of someone's phone or browser. Browsers can't contact those services directly.
// It has no database, keeps no logs of its own and holds no keys: the sender's app signs and encrypts the alert, so all
// this sees is which push address to deliver to and the connection asking for it.
const HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'content-type'); res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  let b, url; // reading the body throws when it isn't valid JSON
  try { b = req.body; if (typeof b === 'string') b = JSON.parse(b); url = new URL(b.e); } catch { return res.status(400).json({ error: 'Bad request' }); }
  const text = (s, re, max) => typeof s === 'string' && s.length <= max && re.test(s);
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !HOSTS.test(url.hostname) || url.href.length > 1200 || !text(b.auth, /^vapid t=[\w.-]+, k=[\w-]+$/, 800) || !text(b.body, /^[\w-]+$/, 1000) || typeof b.call !== 'boolean' || ![undefined, true].includes(b.remind)) return res.status(400).json({ error: 'Bad request' });
  try {
    const r = await fetch(url.href, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), body: Buffer.from(b.body, 'base64url'),
      headers: { Authorization: b.auth, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: b.call ? '40' : b.remind ? '1800' : '86400', Urgency: 'high', Topic: b.call ? 'call' : b.remind ? 'reminder' : 'message' } });
    return res.status(200).json({ ok: r.ok, gone: r.status === 404 || r.status === 410 });
  } catch { return res.status(200).json({ ok: false, gone: false }); }
};
