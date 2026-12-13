// The iMessage form on the homepage posts here; the message goes out by email through Resend.
// Set these in Vercel (Project → Settings → Environment Variables):
//   RESEND_API_KEY  your Resend API key (required)
//   CONTACT_TO      the inbox that receives messages (required)
//   CONTACT_FROM    a sender on a domain verified in Resend, e.g. "Portfolio <hello@yourdomain.com>"
//                   (optional; Resend's test sender only delivers to your own Resend account's address)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = [];
  for await (const c of req) { chunks.push(c); if (chunks.reduce((n, b) => n + b.length, 0) > 20000) break; }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { return {}; }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'method' }); }
  const key = process.env.RESEND_API_KEY, to = process.env.CONTACT_TO;
  if (!key || !to) return res.status(503).json({ ok: false, error: 'not_configured' });

  const body = await readBody(req);
  const from = String(body.email || '').trim().slice(0, 200);
  const message = String(body.message || '').trim().slice(0, 5000);
  if (body.website) return res.status(200).json({ ok: true }); // a bot filled the hidden field
  if (!EMAIL_RE.test(from) || !message) return res.status(400).json({ ok: false, error: 'invalid' });

  const subject = String(body.subject || 'New message from your portfolio').replace(/[\r\n]+/g, ' ').slice(0, 150);
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM || 'Portfolio <onboarding@resend.dev>',
      to: to.split(',').map(s => s.trim()).filter(Boolean),
      reply_to: from,
      subject,
      text: `${message}\n\n— ${from}`,
      html: `<div style="font:15px/1.5 -apple-system,Segoe UI,sans-serif;color:#111"><p style="white-space:pre-wrap;margin:0 0 16px">${esc(message)}</p><p style="color:#666;margin:0">— <a href="mailto:${esc(from)}">${esc(from)}</a></p></div>`
    })
  }).catch(() => null);
  if (!r || !r.ok) return res.status(502).json({ ok: false, error: 'send_failed' });
  return res.status(200).json({ ok: true });
};
