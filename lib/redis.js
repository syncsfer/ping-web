// Minimal client for the Upstash Redis REST API (what Vercel's "Upstash for Redis" storage provides).
function findEnv(suffixes) {
  for (const s of suffixes) {
    const key = Object.keys(process.env).find(k => k === s || k.endsWith('_' + s));
    if (key && process.env[key]) return process.env[key];
  }
}
function config() {
  const url = findEnv(['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL']);
  const token = findEnv(['KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN']);
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}
async function redis(...commands) {
  const c = config();
  if (!c) throw Object.assign(new Error('Storage is not connected'), { code: 'NO_STORAGE' });
  const r = await fetch(c.url + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + c.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('Redis HTTP ' + r.status);
  return (await r.json()).map(x => {
    if (x.error) throw new Error('Redis: ' + x.error);
    return x.result;
  });
}
module.exports = { redis, config };
