import crypto from 'node:crypto';
import { redis, limit } from './_lib.js';
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const found = await redis('GET', `share:${req.query.id}`);
      return found ? res.json(JSON.parse(found)) : res.status(404).json({ error: 'Share link not found' });
    }
    if (req.method !== 'POST') return res.status(405).end();
    const { file, permission = 'view', author = 'Workspace User' } = req.body || {};
    const body = JSON.stringify({ version: 1, permission, author, sharedAt: Date.now(), file });
    if (!file?.payload || body.length > 900000) return res.status(400).json({ error: 'Invalid or too large' });
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
    if (!(await limit(`sh:${ip}`, 30, 3600))) return res.status(429).json({ error: 'Too many shares' });
    const id = crypto.randomBytes(9).toString('base64url');
    await redis('SET', `share:${id}`, body, 'EX', 7776000);
    res.status(201).json({ id });
  } catch (e) { res.status(503).json({ error: e.message }); }
}
