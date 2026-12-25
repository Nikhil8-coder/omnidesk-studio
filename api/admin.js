import { user, redis } from './_lib.js';
export default async function handler(req, res) {
  const u = await user(req);
  if (!u?.admin) return res.status(403).json({ error: 'Admin only' });
  try {
    const flat = (await redis('HGETALL', 'users')) || [];
    const users = flat.filter((_, i) => i % 2).map((v) => JSON.parse(v)).sort((a, b) => b.last - a.last);
    res.json({ users });
  } catch (e) { res.status(503).json({ error: e.message }); }
}
