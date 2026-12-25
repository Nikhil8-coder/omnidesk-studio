export const ADMIN = 'nikhilgonela18@gmail.com';
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasDb = Boolean(URL_ && TOKEN);
export async function redis(...cmd) {
  if (!hasDb) throw new Error('Database not configured');
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
// Verifies the Google ID token with Google; never trust an email sent by the browser.
export async function user(req) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  if (!t || !process.env.GOOGLE_CLIENT_ID) return null;
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(t));
  if (!r.ok) return null;
  const p = await r.json();
  if (p.aud !== process.env.GOOGLE_CLIENT_ID || String(p.email_verified) !== 'true') return null;
  const email = p.email.toLowerCase();
  return { email, name: p.name || email, picture: p.picture || '', admin: email === ADMIN };
}
export async function limit(key, max, seconds) {
  const n = await redis('INCR', key);
  if (n === 1) await redis('EXPIRE', key, seconds);
  return n <= max;
}
