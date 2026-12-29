// SendBloc relay. It stores and forwards ciphertext only: it never receives message text,
// private keys or sender addresses.
const crypto = require('node:crypto');
const webpush = require('web-push');
const { redis, config } = require('../lib/redis');
const { signedBy } = require('../lib/wallet');

const DAY = 86400;
const RETENTION = 30 * DAY;      // undelivered and delivered ciphertext is dropped after 30 days
const TOKEN_LIFE = 7 * DAY;
const MAX_ENVELOPE = 48 * 1024;
const MAX_MAILBOX = 5000;
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const isAddress = a => typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a);
const needAddress = a => isAddress(a) ? a : fail(400, 'Invalid wallet address.');

// Server secrets are created once and kept in Redis, so there is nothing to configure by hand.
const cached = {};
async function secret(name, make) {
  if (cached[name]) return cached[name];
  const [, value] = await redis(['SET', 'cfg:' + name, make(), 'NX'], ['GET', 'cfg:' + name]);
  return (cached[name] = value);
}
const tokenSecret = () => secret('token', () => crypto.randomBytes(32).toString('hex'));
const vapid = async () => JSON.parse(await secret('vapid', () => JSON.stringify(webpush.generateVAPIDKeys())));

const mac = (key, s) => crypto.createHmac('sha256', key).update(s).digest('base64url');
async function issueToken(address) {
  const body = address + '.' + (Math.floor(Date.now() / 1000) + TOKEN_LIFE);
  return body + '.' + mac(await tokenSecret(), 'token:' + body);
}
async function authed(token) {
  const [address, exp, sig] = String(token || '').split('.');
  const want = Buffer.from(mac(await tokenSecret(), 'token:' + address + '.' + exp));
  const got = Buffer.from(sig || '');
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got) || Number(exp) < Date.now() / 1000) fail(401, 'Please sign in again.');
  return address;
}
function checkSigned(purpose, { address, ts, sig }) {
  needAddress(address);
  if (!Number.isSafeInteger(ts) || Math.abs(Date.now() - ts) > 5 * 60e3) fail(400, "Your device's clock looks wrong. Check the date and time.");
  if (!signedBy(address, `SendBloc ${purpose} v1\n${address}\n${ts}`, sig)) fail(401, 'Signature check failed.');
}
async function limit(req, bucket, max) {
  const ip = req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'local';
  const key = `rl:${bucket}:${mac(await tokenSecret(), 'ip:' + ip).slice(0, 22)}:${Math.floor(Date.now() / 60e3)}`;
  const [n] = await redis(['INCR', key], ['EXPIRE', key, 90]);
  if (n > max) fail(429, 'Too many requests. Wait a minute and try again.');
}

async function notify(address) {
  const [flat] = await redis(['HGETALL', 'p:' + address]);
  if (!flat || !flat.length) return;
  const keys = await vapid();
  await Promise.all(Array.from({ length: flat.length / 2 }, async (_, i) => {
    try {
      await webpush.sendNotification(JSON.parse(flat[i * 2 + 1]), '{"new":1}', {
        vapidDetails: { subject: 'https://www.sendbloc.com', publicKey: keys.publicKey, privateKey: keys.privateKey },
        TTL: DAY, timeout: 4000, urgency: 'high',
      });
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await redis(['HDEL', 'p:' + address, flat[i * 2]]);
      else console.error('push failed', e.statusCode || e.message);
    }
  }));
}

const ops = {
  async health() {
    await redis(['PING']);
    return { ok: true };
  },
  // Publishes a wallet's encryption key. The wallet signature lets every client check it, so the relay cannot swap keys.
  async register(req, { address, pub, sig }) {
    await limit(req, 'reg', 20);
    needAddress(address);
    if (typeof pub !== 'string' || !/^[0-9a-f]{64}$/.test(pub)) fail(400, 'Invalid key.');
    if (!signedBy(address, `SendBloc key v1\n${address}\n${pub}`, sig)) fail(401, 'Signature check failed.');
    await redis(['SET', 'k:' + address, JSON.stringify({ pub, sig })]);
    return { ok: true };
  },
  async key(req, { address }) {
    await limit(req, 'key', 120);
    const [v] = await redis(['GET', 'k:' + needAddress(address)]);
    return v ? JSON.parse(v) : fail(404, "That wallet isn't on SendBloc yet.");
  },
  async login(req, body) {
    await limit(req, 'login', 30);
    checkSigned('login', body);
    return { token: await issueToken(body.address) };
  },
  async send(req, { to, env, quiet }) {
    await limit(req, 'send', 240);
    needAddress(to);
    if (typeof env !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(env)) fail(400, 'Invalid message.');
    if (env.length > MAX_ENVELOPE) fail(413, 'That message is too long.');
    const box = 'm:' + to;
    const [known, size] = await redis(['EXISTS', 'k:' + to], ['XLEN', box]);
    if (!known) fail(404, "That wallet isn't on SendBloc yet.");
    if (size >= MAX_MAILBOX) fail(429, "This person's mailbox is full.");
    const [id] = await redis(
      ['XADD', box, 'MINID', '=', String(Date.now() - RETENTION * 1000), '*', 'e', env, 'q', quiet ? '1' : '0'],
      ['EXPIRE', box, RETENTION]);
    if (!quiet) await notify(to).catch(e => console.error('notify', e.message));
    return { id };
  },
  // Messages stay available for 30 days so each of a person's devices can collect them.
  async inbox(req, { token, after }) {
    const address = await authed(token);
    if (after && !/^\d+-\d+$/.test(after)) fail(400, 'Invalid cursor.');
    const oldest = String(Date.now() - RETENTION * 1000);
    const from = after && Number(after.split('-')[0]) >= Number(oldest) ? '(' + after : oldest;
    const [rows] = await redis(['XRANGE', 'm:' + address, from, '+', 'COUNT', 50]);
    const items = (Array.isArray(rows) ? rows : Object.entries(rows || {})).map(([id, f]) => {
      const o = Array.isArray(f) ? Object.fromEntries(f.map((v, i) => i % 2 ? null : [v, f[i + 1]]).filter(Boolean)) : f;
      return { id, env: String(o.e), quiet: String(o.q) === '1' };
    });
    return { items, more: items.length === 50 };
  },
  async pushkey() { return { key: (await vapid()).publicKey }; },
  async subscribe(req, { token, sub }) {
    const address = await authed(token);
    let u; try { u = new URL(sub.endpoint); } catch { fail(400, 'Invalid subscription.'); }
    if (u.protocol !== 'https:' || u.port || !PUSH_HOSTS.test(u.hostname) || typeof sub.keys?.p256dh !== 'string' || typeof sub.keys?.auth !== 'string') fail(400, 'Invalid subscription.');
    const [n] = await redis(['HLEN', 'p:' + address]);
    if (n >= 10) await redis(['DEL', 'p:' + address]);
    const clean = { endpoint: u.href, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
    await redis(['HSET', 'p:' + address, mac('ep', u.href), JSON.stringify(clean)]);
    return { ok: true };
  },
  async unsubscribe(req, { token, endpoint }) {
    await redis(['HDEL', 'p:' + await authed(token), mac('ep', String(endpoint))]);
    return { ok: true };
  },
  async delete(req, body) {
    checkSigned('delete', body);
    await redis(['DEL', 'k:' + body.address, 'm:' + body.address, 'p:' + body.address]);
    return { ok: true };
  },
};

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (!Object.hasOwn(ops, body.op)) fail(400, 'Unknown operation.');
    if (!config()) fail(503, "SendBloc's message storage isn't connected yet.");
    return res.status(200).json(await ops[body.op](req, body));
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
    console.error(e.message);
    return res.status(500).json({ error: 'The server had a problem. Try again shortly.' });
  }
};
