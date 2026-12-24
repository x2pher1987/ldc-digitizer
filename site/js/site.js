/* Claude for the website: same calls as inside claude.ai, sent to /api/claude, where the key is kept. */
(function () {
const fail = (code, ui) => Object.assign(new Error(code), { code, ui });
const picture = async b => { // at most about 1.5 megapixels each, so five fit in one request
  const im = await createImageBitmap(b), k = Math.min(1, Math.sqrt(1.5e6 / (im.width * im.height)), 2400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); im.close?.();
  return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', .86).split(',')[1] } }; };
async function turn(messages, o) { // one answer, read as it arrives
  let r; try { r = await fetch('/api/claude', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ stream: true, messages, ...(o.tools ? { tools: o.tools } : {}) }), signal: o.signal }); } catch (e) { throw o.signal?.aborted ? fail('cancelled') : fail('offline', 'NO CONNECTION TO CLAUDE. CHECK YOUR INTERNET, THEN TRY AGAIN.'); }
  if (!r.ok || !r.body) { const s = r.status; throw s === 429 || s === 529 || s === 503 ? fail('rate_limited', 'CLAUDE IS BUSY RIGHT NOW. TRY AGAIN IN A FEW MINUTES.') : s === 413 ? fail('too_large', 'THE SCAN IS TOO LARGE TO SEND. TRY A SMALLER PICTURE.') : fail('server', 'THIS SITE COULD NOT REACH CLAUDE. THE SITE OWNER SHOULD CHECK THE CLAUDE KEY AND CREDIT.'); }
  const rd = r.body.getReader(), td = new TextDecoder(), B = []; let buf = '', stop = '', text = '';
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; buf += td.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data:')) continue; const e = JSON.parse(l.slice(5));
    if (e.type === 'content_block_start') { B[e.index] = { ...e.content_block }; if (e.content_block.type === 'tool_use') B[e.index].input = ''; } else if (e.type === 'content_block_delta') { const b = B[e.index], d = e.delta; if (d.type === 'text_delta') { b.text += d.text; text += d.text; o.onText?.({ text }); } else if (d.type === 'input_json_delta') b.input += d.partial_json; else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + d.thinking; else if (d.type === 'signature_delta') b.signature = (b.signature || '') + d.signature; }
    else if (e.type === 'message_delta') stop = e.delta.stop_reason || stop; else if (e.type === 'error') throw fail(e.error?.type === 'overloaded_error' ? 'rate_limited' : 'server', 'CLAUDE STOPPED BEFORE THE END. TRY AGAIN.'); } } }
  catch (e) { throw o.signal?.aborted ? fail('cancelled') : e.code ? e : fail('cut', 'THE CONNECTION TO CLAUDE WAS CUT. TRY AGAIN.'); }
  if (!stop) throw fail('cut', 'CLAUDE TOOK TOO LONG ON THIS SCAN. TRY AGAIN.'); B.forEach(b => { if (b.type === 'tool_use') b.input = b.input ? JSON.parse(b.input) : {}; }); return { content: B.filter(Boolean), stop, text };
}
async function sample(messages, o = {}) {
  const M = messages.slice(), tools = o.tools?.map(({ name, description, inputSchema }) => ({ name, description, input_schema: inputSchema })); let said = '';
  for (let k = 0; k < 6; k++) { const r = await turn(M, { ...o, tools, onText: o.onText && (({ text }) => o.onText({ text: said + text })) }); said += r.text; if (r.stop !== 'tool_use') return { text: said, truncated: r.stop === 'max_tokens' };
    M.push({ role: 'assistant', content: r.content }); const out = []; for (const b of r.content) if (b.type === 'tool_use') { let v, bad = false; try { v = await o.tools.find(t => t.name === b.name).execute(b.input); } catch (e) { v = e.message; bad = true; } out.push({ type: 'tool_result', tool_use_id: b.id, content: typeof v === 'string' ? v : JSON.stringify(v ?? 'ok'), ...(bad ? { is_error: true } : {}) }); } M.push({ role: 'user', content: out }); if (said) said += ' '; }
  return { text: said, truncated: true };
}
sample.limits = async () => ({ images: { maxCount: 5 }, tools: { maxCount: 10 } });
sample.json = async (prompt, o = {}) => { const pics = await Promise.all((o.images || []).map(picture)), { text } = await sample([{ role: 'user', content: [...pics, { type: 'text', text: prompt }] }], { signal: o.signal }), t = text.replace(/```(?:json)?/gi, ''), a = t.search(/[[{]/), z = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']')); try { return JSON.parse(t.slice(a, z + 1)); } catch { throw fail('invalid_json'); } };
window.LDC_SITE = { sample };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
