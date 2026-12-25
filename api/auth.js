import { user, redis, hasDb } from './_lib.js';
export default async function handler(req, res) {
  if (req.method === 'GET') return res.json({ clientId: process.env.GOOGLE_CLIENT_ID || null });
  const u = await user(req);
  if (!u) return res.status(401).json({ error: 'Sign-in failed or expired' });
  if (hasDb) {
    try {
      const old = JSON.parse((await redis('HGET', 'users', u.email)) || '{}');
      const now = Date.now();
      await redis('HSET', 'users', u.email, JSON.stringify({ email: u.email, name: u.name, first: old.first || now, last: now, count: (old.count || 0) + 1 }));
    } catch (e) { console.error(e); }
  }
  res.json(u);
}
