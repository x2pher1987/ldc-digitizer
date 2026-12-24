/* OCR in a background thread: PP-OCRv4 on ONNX Runtime Web, both shipped with this app. Nothing leaves the page. */
import * as ort from './ort.js';
import './core.js';
let ready = null;
let got = 0, tell = () => {};
async function get(f) { // a file of this app, counted while it arrives
  const r = await fetch(new URL(f, import.meta.url)); if (!r.ok) throw new Error(f + ' ' + r.status); if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), P = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; P.push(value); n += value.length; got += value.length; tell(); } const o = new Uint8Array(n); let k = 0; for (const x of P) { o.set(x, k); k += x.length; } return o;
}
/* the two networks are kept as base64 text in JSON, a list of 64 KB pieces */
async function net(f) { const L = JSON.parse(new TextDecoder().decode(await get(f))), P = L.map(x => { const s = atob(x), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }), o = new Uint8Array(P.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of P) { o.set(x, k); k += x.length; } return o; }
async function boot(say) {
  got = 0; let last = -1; tell = () => { const m = Math.round(got / 1e6); if (m !== last) { last = m; say(`LOADING THE OCR READER, ${m} OF 23 MB. ONLY THE FIRST TIME.`); } }; tell(); const [w, d, r] = await Promise.all([get('engine.wasm'), net('find.json'), net('read.json')]);
  ort.env.logLevel = 'error'; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmBinary = w; const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  return { det: await ort.InferenceSession.create(d, o), rec: await ort.InferenceSession.create(r, o) };
}
self.onmessage = async ({ data: { id, rgba, w, h } }) => {
  const say = t => self.postMessage({ id, t });
  try {
    if (!rgba) { await (ready ||= boot(say).catch(e => { ready = null; throw e; })); return self.postMessage({ id, res: 'ready' }); }
    const M = await (ready ||= boot(say).catch(e => { ready = null; throw e; }));
    const run = async (k, x, dims) => { const s = M[k], r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, dims) }); return r[s.outputNames[0]]; };
    say('OCR: STRAIGHTENING AND CLEANING THE SCAN'); const r = await self.OCR.readPage(self.OCR.gray(new Uint8Array(rgba), w, h), run, t => say('OCR: ' + t));
    const rows = r.rows.map(q => { const o = { tag: q.tag || '', cy: q.cy }; for (const k of ['n', 'e', 'b', 'd']) if (q[k]) { const c = q[k], a = c.as[k]; o[k] = { s: a.s, alt: a.alt, gap: a.gap, box: [c.x0, c.y0, c.x1, c.y1] }; } return o; });
    const up = r.up.d; self.postMessage({ id, res: { rows, w: r.up.w, h: r.up.h, lh: r.h, cols: r.cols || {}, words: r.words.map(x => x.text), left: Math.min(r.up.w, ...r.words.filter(x => rows.length && x.y1 > rows[0].cy - r.h && x.y0 < rows[rows.length - 1].cy + r.h).map(x => x.x0)), up } }, [up.buffer]);
  } catch (e) { self.postMessage({ id, err: String(e?.message || e).slice(0, 300) }); }
};
