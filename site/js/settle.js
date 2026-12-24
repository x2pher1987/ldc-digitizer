/* Two independent readings of one form (Claude and OCR) become one set of numbers.
   Same in both: kept. Different: every combination of candidates is tried around the whole boundary, and the one whose
   lines give back the form's own bearings and distances wins. What the lines cannot decide is handed to the user. */
(function (root) {
const L = root.LDC || (typeof require !== 'undefined' ? require('./engine.js') : null), F = ['n', 'e', 'b', 'd'], RAD = Math.PI / 180;
const LOOK = { 3: '985', 9: '347', 8: '306', 5: '63', 6: '580', 1: '74', 7: '19', 4: '91', 0: '68', 2: '7' };
const mid = a => { const b = a.filter(x => isFinite(x) && x).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
const put = (M, v, c, by) => { if (v && !(M.get(v)?.c <= c)) M.set(v, { v, c, by }); };
const swap = (v, p, d) => v.slice(0, p) + d + v.slice(p + 1);

/* the values one cell could hold, each with what it costs to believe it */
function cands(a, o, k, third) {
  const M = new Map(), xy = k === 'n' || k === 'e', os = o?.s || '', conf = p => (o?.alt?.[p] ? o.alt[p][0][1] : 1);
  if (a && os && a === os) { put(M, a, 0, 'both'); if (xy) { [...a].forEach((x, p) => { for (const y of LOOK[x] || '') put(M, swap(a, p, y), 8, 'alt'); (o.alt?.[p] || []).slice(1).forEach(([y, q]) => { if (q > .03 && /\d/.test(y)) put(M, swap(a, p, y), 4.5 + Math.min(3.5, -Math.log(q)), 'alt'); }); }); } }
  else {
    if (a) { put(M, a, .6, 'a'); if (xy) [...a].forEach((x, p) => { for (const y of LOOK[x] || '') put(M, swap(a, p, y), (os ? 7 : 5.6) - (x + y === '39' || x + y === '93' ? 1.2 : 0), 'alt'); }); }
    if (os) {
      let c = 0; if (a && a.length === os.length) { [...os].forEach((x, p) => { if (x !== a[p]) c += 1 - conf(p); }); } else [...os].forEach((x, p) => { c += (1 - conf(p)) * .6; });
      const base = (a ? .9 : .3) + Math.min(3, c * 1.6) + Math.min(2, (o.gap || 0) * 3); put(M, os, base, 'o');
      const alts = []; [...os].forEach((x, p) => (o.alt?.[p] || []).slice(1).forEach(([y, q]) => { if (q > .015) alts.push([p, y, 1.2 + Math.min(5, Math.log(conf(p) / q))]); })); alts.sort((x, y) => x[2] - y[2]);
      alts.slice(0, 14).forEach(([p, y, q], i) => { put(M, swap(os, p, y), base + q, 'alt'); alts.slice(i + 1, 8).forEach(([p2, y2, q2]) => { if (p2 !== p) put(M, swap(swap(os, p, y), p2, y2), base + q + q2, 'alt'); }); });
      if (a && a.length === os.length) { const df = [...a].map((x, p) => (x !== os[p] ? p : -1)).filter(p => p >= 0); if (df.length > 1 && df.length < 6) for (let m = 1; m < (1 << df.length) - 1; m++) { let v = a; df.forEach((p, i) => { if (m >> i & 1) v = swap(v, p, os[p]); }); put(M, v, 1.9, 'mix'); } }
      if (xy && !a) [...os].forEach((x, p) => { for (const y of LOOK[x] || '') put(M, swap(os, p, y), base + 6, 'alt'); });
    }
  }
  if (third) { const h = M.get(third); put(M, third, .8, 'x'); const z = M.get(third); z.c -= third === os && third !== a ? 3 : 1.5; if (h) z.by = h.by; }
  return [...M.values()].sort((x, y) => x.c - y.c);
}
const az = t => { t = String(t || '').toUpperCase(); const q = t.match(/^DUE\s*([NSEW])/); if (q) return { N: 0, E: 5400, S: 10800, W: 16200 }[q[1]]; const m = t.match(/^([NS])\s*0*(\d{1,2})\D+0*(\d{1,2})\D*([EW])$/); if (!m) return null; const v = +m[2] * 60 + +m[3]; if (+m[3] > 59 || v > 5400) return null; return m[1] === 'N' ? (m[4] === 'E' ? v : (21600 - v) % 21600) : m[4] === 'E' ? 10800 - v : 10800 + v; };
const MISS = 4;
function lineCost(p, q, Bs, Ds) { // how badly a line disagrees with the form
  const dn = q.n - p.n, de = q.e - p.e, M = Math.hypot(dn, de); let z = Math.atan2(de, dn) / RAD * 60; if (z < 0) z += 21600; let cb = Bs.length ? MISS : 0, cd = Ds.length ? MISS : 0;
  for (const b of Bs) { if (b.z === null) continue; let x = Math.abs(z - b.z); if (x > 10800) x = 21600 - x; if (x > Math.max(2.5, 60 / M)) continue; const s = Math.max(0, x - .5 - 25 / (M + .1)) / .6; const c = b.c + Math.min(1.5, s * s * .7); if (c < cb) cb = c; }
  for (const d of Ds) { const x = Math.abs(M - d.x); if (x > Math.max(.05, M * .002)) continue; const s = Math.max(0, x - .008) / .02, c = d.c + Math.min(1.5, s * s * .5); if (c < cd) cd = c; }
  return cb + cd;
}
/* cheapest consistent boundary; also the cheapest one through every single candidate, so each choice has a margin */
function solve(rows, tie) {
  const n = rows.length, mN = mid(rows.map(r => +(r.C.n[0]?.v))), mE = mid(rows.map(r => +(r.C.e[0]?.v)));
  const states = (C, tieToo) => { const o = []; for (const a of C.n.slice(0, 40)) for (const b of C.e.slice(0, 40)) { const N = +a.v, E = +b.v, far = tieToo ? (Math.abs(N - mN) > 20000 ? 3 : 0) + (Math.abs(E - mE) > 20000 ? 3 : 0) : (Math.abs(N - mN) > 6000 ? 12 : 0) + (Math.abs(E - mE) > 6000 ? 12 : 0); o.push({ n: N, e: E, a, b, c: a.c + b.c + far }); } o.sort((x, y) => x.c - y.c); return o.slice(0, 90); };
  const S = rows.map(r => states(r.C)), Bs = rows.map(r => r.C.b.map(b => ({ c: b.c, z: az(b.v) }))), Ds = rows.map(r => r.C.d.map(d => ({ c: d.c, x: +d.v }))), T = tie ? states(tie.C, true) : [], tb = tie ? tie.C.b.map(b => ({ c: b.c, z: az(b.v) })) : [], td = tie ? tie.C.d.map(d => ({ c: d.c, x: +d.v })) : [];
  if (n < 3 || S.some(s => !s.length)) return null;
  const tl = T.length ? S[0].map(s => T.map(t => t.c + lineCost(t, s, tb, td))) : null, U = S.map((s, i) => s.map((x, j) => x.c + (i || !tl ? 0 : Math.min(...tl[j]))));
  const W = S.map((s, i) => { const q = S[(i + 1) % n]; return s.map(x => q.map(y => lineCost(x, y, Bs[i], Ds[i]))); });
  let z = 0; S.forEach((s, i) => { if (s.length < S[z].length) z = i; }); const mm = S.map(s => s.map(() => 1e9)); let best = 1e9;
  const at = k => (z + k) % n;
  S[z].forEach((_, s0) => {
    const Fw = [S[z].map((_, j) => (j === s0 ? U[z][j] : 1e9))]; for (let k = 1; k < n; k++) { const p = Fw[k - 1], w = W[at(k - 1)]; Fw.push(S[at(k)].map((_, j) => { let m = 1e9; for (let i = 0; i < p.length; i++) if (p[i] < 1e8) { const v = p[i] + w[i][j]; if (v < m) m = v; } return m + U[at(k)][j]; })); }
    let bw = S[at(n - 1)].map((_, j) => W[at(n - 1)][j][s0]); for (let k = n - 1; k >= 1; k--) { const i = at(k), m = mm[i]; for (let j = 0; j < m.length; j++) { const v = Fw[k][j] + bw[j]; if (v < m[j]) m[j] = v; if (v < best) best = v; } const pi = at(k - 1), w = W[pi]; const nb = S[pi].map((_, a) => { let v = 1e9; for (let j = 0; j < bw.length; j++) { const q = w[a][j] + U[i][j] + bw[j]; if (q < v) v = q; } return v; }); bw = nb; }
    const v = U[z][s0] + bw[s0]; if (v < mm[z][s0]) mm[z][s0] = v;
  });
  const pick = (Q, m) => { let j = 0; m.forEach((v, i) => { if (v < m[j]) j = i; }); const mar = key => { let o = 1e9, w = ''; m.forEach((v, i) => { if (Q[i][key].v !== Q[j][key].v && v < o) { o = v; w = Q[i][key].v; } }); return [o - m[j], w]; }, x = mar('a'), y = mar('b'); return { s: Q[j], m: { n: x[0], e: y[0] }, w: { n: x[1], e: y[1] } }; };
  const P = S.map((s, i) => pick(s, mm[i])); let tp = null; if (T.length) { const j0 = S[0].indexOf(P[0].s); tp = pick(T, T.map((t, k) => tl[j0][k])); }
  return { cost: best, P, tp };
}
/* pair the rows of the two readings by how many digits agree */
function pair(A, O) {
  const like = (a, o) => { let s = 0, t = 0; for (const k of F) { const x = a[k], y = o[k]?.s; if (!x || !y) continue; t += x.length; const m = Math.min(x.length, y.length); for (let i = 0; i < m; i++) if (x[i] === y[i] && /\d/.test(x[i])) s += (k === 'n' || k === 'e') && i < 3 ? .1 : 1; if (x === y) s += 2; } return s - t * .32; };
  const n = A.length, m = O.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)), G = -1.5;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { if (!i && !j) continue; let v = -1e9, b = 0; if (i && j && D[i - 1][j - 1] + like(A[i - 1], O[j - 1]) > v) { v = D[i - 1][j - 1] + like(A[i - 1], O[j - 1]); b = 1; } if (i && D[i - 1][j] + G > v) { v = D[i - 1][j] + G; b = 2; } if (j && D[i][j - 1] + G > v) { v = D[i][j - 1] + G; b = 3; } D[i][j] = v; B[i][j] = b; }
  const out = []; for (let i = n, j = m; i || j;) { const b = B[i][j]; if (b === 1) out.push([--i, --j]); else if (b === 2) out.push([--i, -1]); else out.push([-1, --j]); } return out.reverse();
}
const isTie = r => /T[PF7]|BLL?M|BLBM|MBM|BBM/i.test(r.tag || '');
/* a: {tie:{n,e,b,d}, rows:[{n,e,b,d,s}]} or null; o: {rows:[{tag, n:{s,alt,gap,box}, ...}]} or null; third: values from a closer look, by cell name */
function settle(a, o, third = {}) {
  const OR = (o?.rows || []).filter(r => r.n || r.e); let rows = [], tie = null;
  if (a) {
    const hasT = a.tie && (a.tie.n || a.tie.e), list = (hasT ? [a.tie] : []).concat(a.rows), pr = pair(list, OR), extra = [];
    for (const [i, j] of pr) { if (i < 0) { extra.push([rows.length, j]); continue; } const r = { a: list[i], o: j < 0 ? null : OR[j] }; if (hasT && i === 0) tie = r; else rows.push(r); }
    for (const [at, j] of extra.reverse()) { // a row only OCR saw: keep it only if the boundary closes better with it
      const r = OR[j]; if (isTie(r) && !at && !tie && r.n && r.e) { tie = { a: null, o: r }; continue; } if (!r.n || !r.e || r.n.gap > .4 || r.e.gap > .4 || (isTie(r) && !at)) continue; const near = rows[at - 1]?.o || rows[at]?.o; if (near && ((near.n && near.n.s === r.n.s && near.e && near.e.s === r.e.s))) continue;
      const q = rows.slice(); q.splice(at, 0, { a: null, o: r, added: true }); const c0 = solve(prep(rows), null)?.cost ?? 1e9, c1 = solve(prep(q), null)?.cost ?? 1e9; if (c1 < c0 - 3) rows = q; }
  } else { const q = OR.slice(); if (q.length && (isTie(q[0]) || !q.some(isTie) && q.length > 3)) { const t = { a: null, o: q[0] }, rest = q.slice(1).map(r => ({ a: null, o: r })); if (isTie(q[0])) { tie = t; rows = rest; } else { const c0 = solve(prep([t, ...rest]), null)?.cost ?? 1e9, c1 = (solve(prep(rest), prep([t])[0])?.cost ?? 1e9); if (c1 < c0) { tie = t; rows = rest; } else rows = [t, ...rest]; } } else rows = q.map(r => ({ a: null, o: r })); }
  function prep(R) { return R.map(r => ({ ...r, C: Object.fromEntries(F.map(k => [k, cands(r.a?.[k] || '', r.o?.[k], k, r.x?.[k])])) })); }
  rows.forEach((r, i) => { r.x = Object.fromEntries(F.map(k => [k, third[i + k]]).filter(x => x[1])); }); if (tie) tie.x = Object.fromEntries(F.map(k => [k, third['-1' + k]]).filter(x => x[1]));
  const R = prep(rows), T = tie ? prep([tie])[0] : null, z = solve(R, T), cells = {}, n = R.length, one = !a || !o;
  const line = (p, q) => ({ M: Math.hypot(q.n - p.n, q.e - p.e), z: ((Math.atan2(q.e - p.e, q.n - p.n) / RAD * 60) + 21600) % 21600 });
  const bOk = (v, l) => { const y = az(v); if (y === null) return null; let x = Math.abs(l.z - y); if (x > 10800) x = 21600 - x; return x <= Math.max(2.5, 60 / l.M) ? x : -1; }, dOk = (v, l) => { if (!v) return null; const x = Math.abs(l.M - +v); return x <= Math.max(.05, l.M * .002) ? x : -1; };
  const finish = (r, i, P, l, lp) => { // one row: its four values and how each was decided
    const v = {}, A = r.a || {}, O = r.o || {}; for (const k of F) {
      const x = A[k] || '', y = O[k]?.s || '', box = O[k]?.box, c = { a: x, o: y, x: r.x?.[k] || '', box, sh: r.o?.sh || 0 }; let val, st;
      if (k === 'n' || k === 'e') { const pk = P ? (k === 'n' ? P.s.a : P.s.b) : r.C[k][0], m = P ? P.m[k] : 0; val = pk ? pk.v : ''; const good = q => q && q.ok; c.m = +Math.min(99, m).toFixed(1); c.w = P && m < 6 ? P.w[k] : '';
        st = !val ? 'ask' : x && x === y ? (val === x ? 'same' : m >= 2.5 ? 'fixed' : 'ask') : val !== x && val !== y ? (m >= 2.5 && good(l) && good(lp) ? 'fixed' : 'ask') : x && y ? (m >= 2.5 ? 'settled' : 'ask') : good(l) && good(lp) ? 'settled' : one && a ? 'one' : 'ask'; }
      else { const ok = k === 'b' ? bOk : dOk, L0 = l && l.g, fit = q => (L0 ? ok(q, L0) : null), list = r.C[k]; if (x && x === y) { val = x; st = 'same'; } else { const hit = list.filter(q => { const f = fit(q.v); return f !== null && f >= 0; }).sort((p, q) => (p.c + fit(p.v) * (k === 'b' ? .4 : 12)) - (q.c + fit(q.v) * (k === 'b' ? .4 : 12)))[0]; val = hit ? hit.v : list[0]?.v || ''; st = hit ? (val === x || val === y ? 'settled' : 'fixed') : one && a ? 'one' : val ? 'ask' : 'none'; } }
      c.v = val; c.st = st; v[k] = val; cells[i + k] = c; }
    return v; };
  const pos = z ? z.P.map(p => p.s) : null, Ls = pos ? pos.map((p, i) => { const g = line(p, pos[(i + 1) % n]), k = lineCost(p, pos[(i + 1) % n], R[i].C.b.map(b => ({ c: 0, z: az(b.v) })), R[i].C.d.map(d => ({ c: 0, x: +d.v }))); return { g, ok: k < MISS && (R[i].C.b.length || R[i].C.d.length) }; }) : [];
  const corners = R.map((r, i) => ({ ...finish(r, i, z && z.P[i], Ls[i], Ls[(i + n - 1) % n]), s: r.a?.s || '', ok: false }));
  let tv = null; if (T) { let l = null; if (z && z.tp) { const g = line(z.tp.s, pos[0]), k = lineCost(z.tp.s, pos[0], T.C.b.map(b => ({ c: 0, z: az(b.v) })), T.C.d.map(d => ({ c: 0, x: +d.v }))); l = { g, ok: k < MISS && T.C.b.length > 0 }; } tv = finish(T, -1, z && z.tp, l, l); }
  const cnt = {}; for (const k in cells) cnt[cells[k].st] = (cnt[cells[k].st] || 0) + 1;
  return { corners, tie: tv, cells, count: cnt, cost: z ? z.cost : null, asks: Object.keys(cells).filter(k => cells[k].st === 'ask').sort((p, q) => parseInt(p) - parseInt(q)) };
}
root.SETTLE = { settle, solve, cands, pair, az, isTie }; if (typeof module !== 'undefined') module.exports = root.SETTLE;
})(typeof window !== 'undefined' ? window : globalThis);
