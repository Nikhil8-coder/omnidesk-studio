import { user, limit } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const u = await user(req);
  if (!u) return res.status(401).json({ error: 'Sign in with Google to use AI' });
  const { prompt, context = '' } = req.body || {};
  if (!prompt) return res.status(400).json({ error: 'Enter a request' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'AI is not configured' });
  try {
    if (!(await limit(`ai:${u.email}:${new Date().toISOString().slice(0, 10)}`, 30, 86400)))
      return res.status(429).json({ error: 'Daily AI limit reached' });
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
        max_tokens: 2000,
        messages: [{ role: 'user', content: `Open file:\n${String(context).slice(0, 30000)}\n\nRequest: ${String(prompt).slice(0, 4000)}` }],
      }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || 'AI request failed');
    res.json({ text: j.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') });
  } catch (e) { res.status(502).json({ error: e.message }); }
}
