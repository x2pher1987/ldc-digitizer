/* Reads the numbers of an LDC form inside the page: flatten the paper, straighten, drop the ruled lines,
   find the typed words, read them against the shapes a cell can have. No drawing, no network; runs in a worker or in Node. */
const CH = '\'208-7>:],13!|;H./*54(6)su[9SYFDAPT@%"r=q?Jl&xzetb<Lwih+IBN^_M}~ZCoEf\\UapyngQOk$cvWRGdKXm`V#{j';
const ID = {}; [...CH].forEach((c, i) => { ID[c] = i + 1; });
const DIG = [...'0123456789'];

/* ---- picture ---- */
function gray(rgba, w, h) { const g = new Uint8Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 128 + rgba[j + 1] * 112 + rgba[j + 2] * 16) >> 8; return { w, h, d: g }; }
function shrink(p, k) { const w = Math.floor(p.w / k), h = Math.floor(p.h / k), d = new Uint8Array(w * h), n = k * k; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let v = 0; v < k; v++) { let o = (y * k + v) * p.w + x * k; for (let u = 0; u < k; u++) s += p.d[o + u]; } d[y * w + x] = s / n; } return { w, h, d }; }
function slide(p, r, max) { // running max or min, both directions
  const f = (src, n, m, step, jump) => { const o = new Uint8Array(src.length); for (let a = 0; a < m; a++) for (let b = 0; b < n; b++) { let v = max ? 0 : 255; for (let c = Math.max(0, b - r); c <= Math.min(n - 1, b + r); c++) { const q = src[a * jump + c * step]; if (max ? q > v : q < v) v = q; } o[a * jump + b * step] = v; } return o; };
  return { w: p.w, h: p.h, d: f(f(p.d, p.w, p.h, 1, p.w), p.h, p.w, p.w, 1) };
}
function blur(p, r) { const one = (src, n, m, step, jump) => { const o = new Float32Array(src.length); for (let a = 0; a < m; a++) { let s = 0, c = 0; for (let b = -r; b < n; b++) { if (b + r < n) { s += src[a * jump + (b + r) * step]; c++; } if (b - r - 1 >= 0) { s -= src[a * jump + (b - r - 1) * step]; c--; } if (b >= 0) o[a * jump + b * step] = s / c; } } return o; }; let d = p.d; for (let i = 0; i < 2; i++) d = one(one(d, p.w, p.h, 1, p.w), p.h, p.w, p.w, 1); return { w: p.w, h: p.h, d }; }
function flatten(p) { // even out stains and shadows: paper becomes 245 everywhere
  const s = shrink(p, 8), b = blur(slide(slide(s, 4, true), 4, false), 4), d = new Uint8Array(p.d.length);
  for (let y = 0; y < p.h; y++) { const fy = Math.min(s.h - 1.001, Math.max(0, (y - 3.5) / 8)), y0 = fy | 0, ty = fy - y0; for (let x = 0; x < p.w; x++) { const fx = Math.min(s.w - 1.001, Math.max(0, (x - 3.5) / 8)), x0 = fx | 0, tx = fx - x0, o = y0 * s.w + x0, v = (b.d[o] * (1 - tx) + b.d[o + 1] * tx) * (1 - ty) + (b.d[o + s.w] * (1 - tx) + b.d[o + s.w + 1] * tx) * ty; const q = p.d[y * p.w + x] * 245 / v; d[y * p.w + x] = q > 255 ? 255 : q; } }
  return { w: p.w, h: p.h, d };
}
function skew(p) { // the angle at which ruled lines and typed rows line up best
  const s = shrink(p, 4), pts = []; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.d[y * s.w + x] < 212) pts.push(x - s.w / 2, y);
  const st = Math.max(1, Math.ceil(pts.length / 2 / 160000)), H = new Float32Array(s.h * 2), score = a => { H.fill(0); const t = Math.tan(a * Math.PI / 180), off = s.h / 2; for (let i = 0; i < pts.length; i += 2 * st) { const y = pts[i + 1] - pts[i] * t + off, k = y | 0; if (k >= 0 && k + 1 < H.length) { H[k] += 1 - (y - k); H[k + 1] += y - k; } } let v = 0; for (let i = 1; i < H.length; i++) { const q = H[i] - H[i - 1]; v += q * q; } return v; };
  let best = 0, bv = -1; for (let a = -5; a <= 5.01; a += .25) { const v = score(a); if (v > bv) { bv = v; best = a; } } const m = best; for (let a = m - .25; a <= m + .26; a += .05) { const v = score(a); if (v > bv) { bv = v; best = a; } } return best;
}
function rotate(p, a) { if (Math.abs(a) < .04) return p; const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), d = new Uint8Array(p.d.length).fill(245), X = p.w / 2, Y = p.h / 2; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const u = (x - X) * c - (y - Y) * s + X, v = (x - X) * s + (y - Y) * c + Y, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i + 1 >= p.w || j + 1 >= p.h) continue; const f = u - i, g = v - j, o = j * p.w + i; d[y * p.w + x] = (p.d[o] * (1 - f) + p.d[o + 1] * f) * (1 - g) + (p.d[o + p.w] * (1 - f) + p.d[o + p.w + 1] * f) * g; } return { w: p.w, h: p.h, d }; }
function unrule(p) { // long straight dark runs are table lines, not type
  const { w, h, d } = p, m = new Uint8Array(w * h), V = [], T = 206, run = (n, k, at, len, seg) => { for (let a = 0; a < k; a++) { let s = -1, miss = 0, last = 0; for (let b = 0; b <= n; b++) { const [i, j, l] = at(a, b), dark = b < n && (d[i] < T || d[j] < T || d[l] < T); if (dark) { if (s < 0) s = b; miss = 0; last = b; } else if (s >= 0 && (++miss > 3 || b === n)) { if (last - s >= len) { for (let c = s; c <= last; c++) m[at(a, c)[0]] = 1; if (seg) seg.push([a, s, last]); } s = -1; miss = 0; } } } };
  run(w, h, (y, x) => { const o = y * w + Math.min(x, w - 1); return [o, y ? o - w : o, y < h - 1 ? o + w : o]; }, 150); run(h, w, (x, y) => { const o = Math.min(y, h - 1) * w + x; return [o, x ? o - 1 : o, x < w - 1 ? o + 1 : o]; }, 170, V);
  const o = d.slice(); for (let i = 0; i < m.length; i++) if (m[i]) { o[i] = 243; } return { w, h, d: o, m, V };
}

/* ---- words ---- */
function detIn(p, k) { const s = k > 1 ? shrink(p, k) : p, w = s.w & ~31, h = s.h & ~31, x = new Float32Array(3 * w * h), M = [.485, .456, .406], S = [.229, .224, .225]; for (let c = 0; c < 3; c++) for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) x[c * w * h + y * w + i] = (s.d[y * s.w + i] / 255 - M[c]) / S[c]; return { x, w, h }; }
function boxes(pr, w, h, k) { // connected blobs of the word map, grown back to the full letter height
  const L = new Int32Array(w * h), out = [], q = []; for (let i = 0; i < pr.length; i++) { if (L[i] || pr[i] < .3) continue; q.length = 0; q.push(i); L[i] = 1; let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0, s = 0; while (q.length) { const a = q.pop(), x = a % w, y = (a / w) | 0; n++; s += pr[a]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const b of [x ? a - 1 : a, x < w - 1 ? a + 1 : a, y ? a - w : a, y < h - 1 ? a + w : a]) if (!L[b] && pr[b] >= .3) { L[b] = 1; q.push(b); } }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (n < 12 || bh < 3 || bw < 4 || s / n < .5) continue; const g = (bw * bh * 1.6) / (2 * (bw + bh)); out.push({ x0: (x0 - g) * k, y0: (y0 - g) * k, x1: (x1 + 1 + g) * k, y1: (y1 + 1 + g) * k }); } return out;
}
function tighten(p, b, pad = 5) { // shrink a box to its ink
  const x0 = Math.max(0, b.x0 | 0), y0 = Math.max(0, b.y0 | 0), x1 = Math.min(p.w, Math.ceil(b.x1)), y1 = Math.min(p.h, Math.ceil(b.y1)), w = x1 - x0, h = y1 - y0; if (w < 6 || h < 6) return null; const C = new Int32Array(w), R = new Int32Array(h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y + y0) * p.w + x + x0; if (p.d[o] < 200) { C[x]++; R[y]++; } }
  let t = 0, u = h - 1, l = 0, r = w - 1; const rm = Math.max(3, w * .015); while (t < u && R[t] < rm) t++; while (u > t && R[u] < rm) u--; while (l < r && C[l] < 2) l++; while (r > l && C[r] < 2) r--; if (u - t < 8 || r - l < 6) return { x0, y0, x1, y1 }; return { x0: Math.max(0, x0 + l - pad - 2), y0: Math.max(0, y0 + t - pad), x1: Math.min(p.w, x0 + r + pad + 3), y1: Math.min(p.h, y0 + u + pad + 1) };
}
function recIn(p, bs) { // a batch of word pictures, 48 high
  const H = 48, ws = bs.map(b => Math.max(16, Math.round((b.x1 - b.x0) * H / (b.y1 - b.y0)))), W = Math.max(...ws), x = new Float32Array(bs.length * 3 * H * W).fill((245 / 255 - .5) / .5);
  bs.forEach((b, n) => { const w = ws[n], sx = (b.x1 - b.x0) / w, sy = (b.y1 - b.y0) / H; for (let y = 0; y < H; y++) for (let i = 0; i < w; i++) { const u = Math.min(p.w - 1.01, Math.max(0, b.x0 + (i + .5) * sx - .5)), v = Math.min(p.h - 1.01, Math.max(0, b.y0 + (y + .5) * sy - .5)), a = u | 0, c = v | 0, f = u - a, g = v - c, o = c * p.w + a, q = (p.d[o] * (1 - f) + p.d[o + 1] * f) * (1 - g) + (p.d[o + p.w] * (1 - f) + p.d[o + p.w + 1] * f) * g, z = (q / 255 - .5) / .5; for (let c3 = 0; c3 < 3; c3++) x[((n * 3 + c3) * H + y) * W + i] = z; } });
  return { x, W, ws };
}

function cut(b, V) { // two cells read as one word: part them where a ruled line passed between
  const cy = (b.y0 + b.y1) / 2, xs = V.filter(([x, a, z]) => a < cy && z > cy && x > b.x0 + 14 && x < b.x1 - 14).map(v => v[0]).sort((p, q) => p - q), at = []; for (const x of xs) if (!at.length || x - at[at.length - 1] > 20) at.push(x); if (!at.length) return [b];
  const e = [b.x0, ...at, b.x1], out = []; for (let i = 0; i + 1 < e.length; i++) out.push({ ...b, x0: e[i] + (i ? 5 : 0), x1: e[i + 1] - (i + 2 < e.length ? 3 : 0) }); return out;
}

/* ---- letters ---- */
const D = DIG, DOT = ['.'], DASH = ['-'], rep = (n, a) => Array(n).fill(a);
const SHAPES = { n: [[...rep(7, D), DOT, D, D]], e: [[...rep(6, D), DOT, D, D]], b: [[['N', 'S'], D, D, DASH, D, D, ['E', 'W']]], d: [1, 2, 3, 4].map(k => [...rep(k, D), DOT, D, D]) };
function plain(P, T, C) { let s = '', l = 0, v = 0; const at = []; for (let t = 0; t < T; t++) { let b = 0, m = -1; for (let c = 0; c < C; c++) if (P[t * C + c] > m) { m = P[t * C + c]; b = c; } v += Math.log(m + 1e-9); if (b && b !== l) { s += CH[b - 1]; at.push(t); } l = b; } return { s, v: v / T, at }; }
/* best spelling of one shape along the strip, and how sure each place is */
function fit(P, T, C, shape) {
  const n = shape.length, lg = (t, c) => Math.log(P[t * C + c] + 1e-7), B = [], K = []; let pb = new Float64Array(n + 1).fill(-1e9), pk = shape.map(a => new Float64Array(a.length).fill(-1e9)); pb[0] = 0; const tb = [], tk = [];
  for (let t = 0; t < T; t++) { const nb = new Float64Array(n + 1).fill(-1e9), nk = shape.map(a => new Float64Array(a.length)), ub = new Int16Array(n + 1), uk = shape.map(a => new Int16Array(a.length)), l0 = lg(t, 0);
    for (let i = 0; i <= n; i++) { let v = pb[i], u = -1; if (i) pk[i - 1].forEach((x, j) => { if (x > v) { v = x; u = j; } }); nb[i] = v + l0; ub[i] = u; }
    for (let i = 0; i < n; i++) shape[i].forEach((c, j) => { let v = pk[i][j], u = -2; if (pb[i] > v) { v = pb[i]; u = -1; } if (i) pk[i - 1].forEach((x, q) => { if (shape[i - 1][q] !== c && x > v) { v = x; u = q; } }); nk[i][j] = v + lg(t, ID[c]); uk[i][j] = u; });
    pb = nb; pk = nk; tb.push(ub); tk.push(uk); }
  let v = pb[n], i = n, j = -1; pk[n - 1].forEach((x, q) => { if (x > v) { v = x; j = q; } }); if (v < -1e8) return null; const span = shape.map(() => []); let blank = j < 0;
  for (let t = T - 1; t >= 0; t--) { if (blank) { const u = tb[t][i]; if (u >= 0) { blank = false; j = u; } } else { span[i - 1].push(t); const u = tk[t][i - 1][j]; if (u === -2) continue; i--; if (u === -1) blank = true; else j = u; } }
  let s = ''; const alt = shape.map((a, q) => { const z = a.map(c => { let y = 0; for (const t of span[q]) y = Math.max(y, P[t * C + ID[c]]); return [c, y]; }).sort((x, y) => y[1] - x[1]), sum = z.reduce((x, y) => x + y[1], 1e-6); s += z[0][0]; return z.slice(0, 4).map(([c, y]) => [c, y / sum]); });
  return { s, v: v / T, alt };
}
function readCell(P, T, C) { // every shape this strip could be, best first
  const f = plain(P, T, C), out = {}; for (const k in SHAPES) { let b = null; for (const sh of SHAPES[k]) { if (sh.length * 1.05 > T) continue; const r = fit(P, T, C, sh); if (r && (!b || r.v > b.v)) b = r; } if (b) out[k] = { ...b, gap: f.v - b.v }; } return { text: f.s, v: f.v, at: f.at, as: out };
}

/* a word that still holds two cells, by its spelling: say where to part it */
const LOOSE = /[NS58][0-9lIOo]{2}[-~_][0-9lIOo]{2}[EW]|[0-9lIOo]{6,7}[.,:]?[0-9lIOo]{2}(?![0-9])|[NSEW]?[0-9lIOo]{1,4}[.,:][0-9lIOo]{2}(?![0-9])/g;
function seams(w) { const m = [...w.text.matchAll(LOOSE)], T = w.T, x = t => w.x0 + (w.x1 - w.x0) * (t + .5) / T, out = []; if (!m.length) return out; for (const q of m) { const a = q.index, z = a + q[0].length; if (a > 1) out.push((x(w.at[a - 1]) + x(w.at[a])) / 2); if (z < w.text.length - 1) out.push((x(w.at[z - 1]) + x(w.at[z])) / 2); } return [...new Set(out.map(Math.round))].sort((p, q) => p - q).filter((v, i, a) => v > w.x0 + 14 && v < w.x1 - 14 && (!i || v - a[i - 1] > 14)); }

/* ---- table: rows by height, columns by what they hold ---- */
function table(ws) {
  if (!ws.length) return { rows: [], h: 0 }; const hs = ws.map(w => w.y1 - w.y0).sort((a, b) => a - b), H = hs[hs.length >> 1], W = ws.map(w => ({ ...w, cx: (w.x0 + w.x1) / 2, cy: (w.y0 + w.y1) / 2 })).sort((a, b) => a.cy - b.cy);
  const cand = k => W.filter(w => w.as && w.as[k] && w.as[k].gap < .22 && digits(w.text) >= { n: 6, e: 5, b: 2, d: 2 }[k] && digits(w.text) <= { n: 11, e: 10, b: 7, d: 8 }[k]);
  const col = (k, L, near) => { let best = null; for (const s of L) { const g = L.filter(w => Math.abs((k === 'd' ? w.x1 - s.x1 : w.x0 - s.x0)) < H * 1.4); if (near && !near(s)) continue; const v = g.reduce((a, w) => a + 1 - w.as[k].gap * 2, 0); if (!best || v > best.v) best = { v, g, x: s.x0, x1: s.x1 }; } return best; };
  const N = col('n', cand('n').filter(w => w.as.n.gap <= (w.as.e ? w.as.e.gap : 9))), E = col('e', cand('e').filter(w => !N || !N.g.includes(w)), N ? s => s.x0 > N.x1 - H && s.x0 < N.x1 + H * 9 : null), Bq = col('b', cand('b').filter(w => /[-NSEW]/.test(w.text)));
  const Dq = Bq ? col('d', cand('d').filter(w => !(N && N.g.includes(w)) && !(E && E.g.includes(w))), s => s.x0 > Bq.x1 - H && s.x0 < Bq.x1 + H * 9) : null;
  const all = []; for (const [k, c] of [['n', N], ['e', E], ['b', Bq], ['d', Dq]]) if (c) for (const w of c.g) all.push({ k, w }); all.sort((a, b) => a.w.cy - b.w.cy);
  const rows = []; for (const a of all) { const r = rows.find(r => !r[a.k] && Math.abs(r.cy - a.w.cy) < H * .62); if (r) { r[a.k] = a.w; r.cy = (r.cy * r.m + a.w.cy) / ++r.m; } else rows.push({ cy: a.w.cy, m: 1, [a.k]: a.w }); }
  rows.sort((a, b) => a.cy - b.cy); const mid = a => a.sort((x, y) => x - y)[a.length >> 1], rg = c => c && { x0: mid(c.g.map(w => w.x0)), x1: mid(c.g.map(w => w.x1)) };
  const R = rows.filter(r => r.n || r.e), first = Math.min(...[N, E, Bq, Dq].filter(Boolean).map(c => c.x)); R.forEach(r => { r.tag = W.filter(w => w.x1 < first + H && Math.abs(w.cy - r.cy) < H * .7).map(w => w.text).join(' '); });
  return { rows: R, h: H, cols: { n: rg(N), e: rg(E), b: rg(Bq), d: rg(Dq) } };
}
const digits = s => (s.match(/\d/g) || []).length;

/* ---- the whole reading; `run(name, data, dims)` hands a tensor to the engine ---- */
async function readPage(p0, run, step = () => {}) {
  const f = flatten(p0), a = skew(f), up = rotate(f, a), cl = unrule(up); step('LOOKING FOR THE TYPED WORDS');
  const di = detIn(cl, 2), dr = await run('det', di.x, [1, 3, di.h, di.w]), bs = boxes(dr.data, di.w, di.h, 2).flatMap(b => cut(b, cl.V)).map(b => tighten(cl, b)).filter(Boolean).filter(b => b.x1 - b.x0 > 50 && b.y1 - b.y0 > 14);
  const ws = [], read = async (L, say) => { L.sort((x, y) => (x.x1 - x.x0) / (x.y1 - x.y0) - (y.x1 - y.x0) / (y.y1 - y.y0)); for (let i = 0; i < L.length; i += 8) { const g = L.slice(i, i + 8), ri = recIn(cl, g), o = await run('rec', ri.x, [g.length, 3, 48, ri.W]), [, T, C] = o.dims; g.forEach((b, n) => { const t = Math.min(T, Math.ceil(ri.ws[n] / ri.W * T) + 1); ws.push({ ...b, T: t, ...readCell(o.data.subarray(n * T * C, n * T * C + t * C), t, C) }); }); if (say) step(`READING THE NUMBERS, ${Math.round(Math.min(1, (i + 8) / L.length) * 100)}%`); } };
  await read(bs, true);
  const two = ws.filter(w => { w.cut = seams(w); return w.cut.length; }); if (two.length) { for (const w of two) ws.splice(ws.indexOf(w), 1); await read(two.flatMap(w => { const e = [w.x0, ...w.cut, w.x1]; return e.slice(1).map((x, i) => tighten(cl, { x0: e[i], x1: x, y0: w.y0, y1: w.y1 })); }).filter(b => b && b.x1 - b.x0 > 14)); }
  const tb = table(ws), { rows, cols, h: H } = tb, KS = ['n', 'e', 'b', 'd'].filter(k => cols[k]);
  if (rows.length > 2) { // go back for cells and rows that were too faint to be found as words
    const gaps = rows.slice(1).map((r, i) => r.cy - rows[i].cy).sort((x, y) => x - y), S = gaps[gaps.length >> 1], ink = (y, k) => ws.some(w => Math.abs((w.y0 + w.y1) / 2 - y) < H * .6 && w.x1 > cols[k].x0 + H && w.x0 < cols[k].x1 - H), add = [];
    for (let i = 0; i + 1 < rows.length; i++) { const m = Math.round((rows[i + 1].cy - rows[i].cy) / S); for (let j = 1; j < m; j++) add.push(rows[i].cy + (rows[i + 1].cy - rows[i].cy) * j / m); }
    for (const [o, g] of [[rows[0], -S], [rows[rows.length - 1], S]]) for (let y = o.cy + g, j = 0; j < 12 && y > H && y < cl.h - H && KS.filter(k => ink(y, k)).length > 1; y += g, j++) add.push(y);
    for (const y of add) rows.push({ cy: y, m: 0, tag: ws.filter(w => w.x1 < Math.min(...KS.map(k => cols[k].x0)) + H && Math.abs((w.y0 + w.y1) / 2 - y) < H * .7).map(w => w.text).join(' '), late: true }); rows.sort((x, y) => x.cy - y.cy);
    const miss = []; for (const r of rows) for (const k of KS) if (!r[k]) { const b = tighten(cl, { x0: cols[k].x0 - (k === 'd' ? H * .9 : H * .25), x1: cols[k].x1 + H * .25, y0: r.cy - H * .78, y1: r.cy + H * .78 }); if (b && b.x1 - b.x0 > 50) miss.push({ ...b, r, k }); }
    const n0 = ws.length; await read(miss, false); for (const w of ws.splice(n0)) if (w.as[w.k] && w.as[w.k].gap < 1.1 && digits(w.text) > 1) { const { r, k } = w; delete w.r; r[k] = { ...w, late: true }; }
    tb.rows = rows.filter(r => r.n && r.e || (r.n || r.e) && (r.b || r.d));
  }
  return { w: p0.w, h: p0.h, angle: a, up, words: ws, ...tb };
}
const OCR = { gray, shrink, flatten, skew, rotate, unrule, detIn, boxes, tighten, recIn, fit, plain, readCell, table, readPage, SHAPES, CH };
if (typeof module !== 'undefined') module.exports = OCR; else globalThis.OCR = OCR;
