/* The OCR side of a reading: runs ocr/worker.js, cuts sharper pictures for Claude, and joins the two readings. */
(function () {
const S = window.SETTLE, L = window.LDC, F = ['n', 'e', 'b', 'd'];
let W = null, seq = 0; const wait = new Map();
function drop(err) { for (const q of wait.values()) q.no(err); wait.clear(); W?.terminate(); W = null; }
function post(m, tr, say) {
  if (!W) { W = new Worker(new URL('ocr/worker.js', document.baseURI), { type: 'module' }); W.onerror = () => drop(new Error('THE OCR READER DID NOT START')); W.onmessage = ({ data }) => { const q = wait.get(data.id); if (!q) return; if (data.t) { q.beat(); q.say(data.t); return; } clearTimeout(q.tm); wait.delete(data.id); data.res ? q.ok(data.res) : q.no(new Error(data.err)); }; }
  return new Promise((ok, no) => { const id = ++seq, q = { ok, no, say: say || (() => {}), beat: () => { clearTimeout(q.tm); q.tm = setTimeout(() => drop(new Error('THE OCR READER STOPPED ANSWERING')), 90000); } }; q.beat(); wait.set(id, q); W.postMessage({ id, ...m }, tr || []); });
}
const warm = () => { try { return post({}).catch(() => {}); } catch { return null; } };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; return [c, x]; };
async function ocr(c, say) { // one sheet; the picture it worked on comes back straightened and cleaned
  const k = Math.min(c.width > c.height ? 3000 / c.width : 2400 / c.width, 3600 / c.height), [o, x] = canvas(c.width * k, c.height * k); x.drawImage(c, 0, 0, o.width, o.height); const d = x.getImageData(0, 0, o.width, o.height);
  const r = await post({ rgba: d.data.buffer, w: o.width, h: o.height }, [d.data.buffer], say), [u, y] = canvas(r.w, r.h), im = y.createImageData(r.w, r.h); for (let i = 0, j = 0; i < r.up.length; i++, j += 4) { im.data[j] = im.data[j + 1] = im.data[j + 2] = r.up[i]; im.data[j + 3] = 255; } y.putImageData(im, 0, 0); r.up = u; return r;
}
const cut = (c, x0, y0, x1, y1, k = 1) => { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(c.width, x1); y1 = Math.min(c.height, y1); const [o, x] = canvas((x1 - x0) * k, (y1 - y0) * k); x.drawImage(c, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height); return o; };
function bands(r, max) { // the corner table in a few strips, each overlapping the next by one row
  const R = r.rows; if (R.length < 3) return null; const xs = Object.values(r.cols).filter(Boolean), x1 = Math.max(...xs.map(c => c.x1)) + 60, x0 = Math.min(r.left, ...xs.map(c => c.x0)) - 24, n = Math.max(1, Math.min(max, Math.ceil(R.length / 7))), out = [];
  for (let i = 0; i < n; i++) { const a = Math.max(0, Math.floor(R.length * i / n) - (i ? 1 : 0)), b = Math.min(R.length - 1, Math.ceil(R.length * (i + 1) / n)); out.push(cut(r.up, x0, R[a].cy - r.lh * (i ? 1 : 2.4), x1, R[b].cy + r.lh * (i === n - 1 ? 2.4 : 1))); } return out;
}
const cell = (r, b, p = 7) => cut(r.up, b[0] - p, b[1] - p, b[2] + p, b[3] + p);
function strips(list) { // doubtful numbers, enlarged and numbered, for a second look
  const H = 92, G = 26, pics = list.map(({ r, b }) => { const c = cell(r, b, 10); return [c, H / c.height]; }), w = 90 + Math.max(...pics.map(([c, k]) => c.width * k)) + 20, [o, x] = canvas(w, pics.length * (H + G) + G); x.fillStyle = '#c4001a'; x.font = '700 40px Arial, sans-serif'; x.textBaseline = 'middle';
  pics.forEach(([c, k], i) => { const y = G + i * (H + G); x.fillText(String(i + 1), 18, y + H / 2); x.drawImage(c, 90, y, c.width * k, H); }); return o;
}
const SH = { n: /^\d{7}\.\d\d$/, e: /^\d{6}\.\d\d$/, b: /^([NS]\d\d?-\d\d[EW]|DUE.*)$/, d: /^\d+\.\d\d$/ };
/* what each cell needs for the report: both readings, the choice, and the number cut from the scan */
function report(z, sheets, claude, extra) {
  const crops = {}, cells = {}; for (const k in z.cells) { const { box, sh, ...c } = z.cells[k]; cells[k] = c; if (box && sheets[sh]?.up) crops[k] = cell(sheets[sh], box).toDataURL('image/jpeg', .82); }
  return { report: { claude, ocr: sheets.some(s => s?.rows.length), count: z.count, cells, ...extra }, crops };
}
window.READ = { warm, ocr, bands, strips, report, cut, SH, F };
})();
