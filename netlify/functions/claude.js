// Keeps ANTHROPIC_API_KEY on the server. The page posts messages to /api/claude; the model, the answer
// length and the effort are set here, so a visitor cannot choose something more expensive.
// Settings in Netlify: ANTHROPIC_API_KEY (required), LDC_MODEL and LDC_EFFORT (optional).
const SITE_NAME = 'ldc-digitizer';
const ALLOWED_HOSTS = [`${SITE_NAME}.netlify.app`, 'localhost:5173'];
const MAX_BODY = 5.8e6, MAX_IMAGES = 5, MAX_MESSAGES = 40;

function isAllowedOrigin(origin) {
  try { const { host } = new URL(origin); return ALLOWED_HOSTS.includes(host) || host.endsWith(`--${SITE_NAME}.netlify.app`); } catch { return false; }
}
const reply = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json' } });

export default async (req) => {
  if (req.method !== 'POST') return reply(405, 'Method not allowed');
  if (!isAllowedOrigin(req.headers.get('origin'))) return reply(403, 'Forbidden');
  const key = Netlify.env.get('ANTHROPIC_API_KEY');
  if (!key) return reply(500, 'ANTHROPIC_API_KEY is not set');

  const text = await req.text();
  if (text.length > MAX_BODY) return reply(413, 'Too large');
  let b; try { b = JSON.parse(text); } catch { return reply(400, 'Not JSON'); }
  const pics = (Array.isArray(b.messages) ? b.messages : []).flatMap((m) => (Array.isArray(m?.content) ? m.content : [])).filter((c) => c?.type === 'image').length;
  if (!Array.isArray(b.messages) || !b.messages.length || b.messages.length > MAX_MESSAGES || pics > MAX_IMAGES) return reply(400, 'Bad request');

  const stream = b.stream === true;
  const body = {
    model: Netlify.env.get('LDC_MODEL') || 'claude-sonnet-5-6',
    max_tokens: 12000,
    output_config: { effort: Netlify.env.get('LDC_EFFORT') || 'low' }, // Netlify stops a function after 60 seconds
    messages: b.messages,
    stream,
    ...(Array.isArray(b.tools) && b.tools.length && b.tools.length <= 10 ? { tools: b.tools.map(({ name, description, input_schema }) => ({ name, description, input_schema })) } : {}),
  };
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(body),
    });
    if (!r.ok) console.error('Claude answered', r.status, (await r.clone().text()).slice(0, 500));
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error(err);
    return reply(502, 'Claude could not be reached');
  }
};

export const config = { path: '/api/claude', rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
