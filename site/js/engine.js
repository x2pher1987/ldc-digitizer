/* LDC DIGITIZER ENGINE: traverse, checks, digit repair, datum shift, exports.
   computeTraverse is the same port of the COORDINATES_TEMPLATE.xlsx formulas used in the first LDC Digitizer. */
(function (root) {
const RAD = Math.PI / 180;
const num = v => (v === '' || v === null || v === undefined || !isFinite(Number(v)) ? null : Number(v));
const trimNum = v => String(Math.round(Number(v) * 1000) / 1000);
const fmt = (v, d = 2) => (v === null || v === undefined || !isFinite(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
const fix2 = v => (num(v) === null ? '' : Number(v).toFixed(2));

function computeTraverse(corners) {
  const n = corners.length;
  if (n < 3) return null;
  const lines = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const F = corners[i].n - corners[j].n, G = corners[i].e - corners[j].e;
    const M = Math.sqrt(F * F + G * G);
    const H = G === 0 ? (F > 0 ? 'South' : 'North') : '';
    const J = F === 0 ? (G > 0 ? 'West' : 'East') : '';
    const L = H + J;
    const Ival = H === 'North' ? 2 : 0;
    const Kval = J === 'West' ? 1 : (J === '' ? 0 : 3);
    const O = F === 0 ? 0 : Math.abs((Math.atan(G / F) * 180) / Math.PI);
    const P = Math.trunc(O);
    const Qr = Math.round(Math.round(((O - P) * 60 + Number.EPSILON) * 1e6) / 1e6);
    let R, S, T, U, Wv;
    if (L === '') {
      R = F > 0 ? 'S' : 'N';
      if (Qr === 60) { S = P + 1; T = 0; } else { S = P; T = Qr; }
      U = G > 0 ? 'W' : 'E';
      Wv = S + T / 60;
    } else { R = ''; U = ''; T = L; Wv = 90 * (Ival + Kval); }
    let X;
    if (R === '') X = Wv;
    else if (R === 'N') X = U === 'E' ? 180 + Wv : 180 - Wv;
    else X = U === 'E' ? 360 - Wv : Wv;
    const Y = X * RAD;
    const b = L === '' ? `${R}${String(S).padStart(2, '0')}-${String(T).padStart(2, '0')}${U}` : `DUE ${L.toUpperCase()}`;
    lines.push({ from: i + 1, to: j + 1, F, G, M, AA: -M * Math.cos(Y), AB: -M * Math.sin(Y), b,
      az: ((Math.atan2(-G, -F) / RAD) + 360) % 360, ap: `${trimNum(corners[i].e)},${trimNum(corners[i].n)}` });
  }
  const sum = k => lines.reduce((s, l) => s + l[k], 0);
  const per = sum('M'), LEC = Math.hypot(sum('AA'), sum('AB')), REC = LEC !== 0 ? per / LEC : Infinity;
  let ACC = null;
  if (isFinite(REC) && REC > 0) {
    const to = Math.pow(10, String(Math.trunc(Math.abs(REC))).length - 2);
    ACC = Math.round(REC / to) * to;
  }
  const AN = [lines[0].F];
  for (let i = 1; i < n; i++) AN[i] = AN[i - 1] + lines[i - 1].F + lines[i].F;
  const area = Math.abs(AN.reduce((s, v, i) => s + v * lines[i].G, 0)) / 2;
  return { lines, per, LEC, REC, ACC, area };
}

/* ---- form readings against computed values ---- */
function parseBearing(t) {
  const m = String(t || '').trim().toUpperCase().match(/^([NS])\s*0*(\d{1,2})[°\-\s.]+0*(\d{1,2})['\s]*([EW])$/);
  return m ? { ns: m[1], deg: +m[2], min: +m[3], ew: m[4] } : null;
}
function bearingsMatch(c, f, tol = 2) {
  if (/^DUE /.test(c) && f && String(f).trim().toUpperCase() === c) return true;
  const a = parseBearing(c), b = parseBearing(f);
  if (!a || !b) return null;
  if (a.ns !== b.ns || a.ew !== b.ew) return false;
  return Math.abs(a.deg * 60 + a.min - b.deg * 60 - b.min) <= tol;
}
function distanceMatch(c, f, tol = 0.05) {
  const b = num(f);
  return b === null ? null : Math.abs(c - b) <= Math.max(tol, c * 0.002);
}
function lineOf(a, b) { // one line, same rules as the traverse
  const t = computeTraverse([{ n: a.n, e: a.e }, { n: b.n, e: b.e }, { n: a.n + 1, e: a.e + 7 }]);
  return t.lines[0];
}
function judge(line, form) {
  const b = bearingsMatch(line.b, form.b), d = distanceMatch(line.M, form.d);
  const auto = b === false || d === false ? false : (b === null && d === null ? null : true);
  return { b, d, auto, ok: form.ok ? true : auto };
}

/* ---- digit repair: one look-alike digit that makes both neighbouring lines agree with the form ---- */
const LOOK = { 3: '985', 9: '347', 8: '306', 5: '63', 6: '580', 1: '74', 7: '19', 4: '91', 0: '68', 2: '7' };
function swaps(v) {
  const s = Number(v).toFixed(2), out = [];
  for (let p = 0; p < s.length; p++) {
    if (s[p] === '.') continue;
    for (const c of LOOK[s[p]] || '') out.push({ p, from: s[p], to: c, v: Number(s.slice(0, p) + c + s.slice(p + 1)), rank: (s[p] + c === '39' || s[p] + c === '93') ? 0 : 1 + (LOOK[s[p]].indexOf(c)) });
  }
  return out;
}
function findFixes(corners) {
  const n = corners.length, out = [];
  if (n < 3 || corners.some(c => num(c.n) === null || num(c.e) === null)) return out;
  const C = corners.map(c => ({ ...c, n: +c.n, e: +c.e }));
  const J = C.map((c, i) => judge(lineOf(c, C[(i + 1) % n]), c));
  for (let i = 0; i < n; i++) {
    const h = (i + n - 1) % n, k = (i + 1) % n;
    if (J[h].auto !== false || J[i].auto !== false) continue;
    const hits = [];
    for (const f of ['n', 'e']) for (const s of swaps(C[i][f])) {
      const t = { ...C[i], [f]: s.v }, a = judge(lineOf(C[h], t), C[h]), b = judge(lineOf(t, C[k]), C[i]);
      if (a.b && a.d && b.b && b.d) hits.push({ i, f, was: fix2(C[i][f]), now: fix2(s.v), pos: s.p, from: s.from, to: s.to, rank: s.rank });
    }
    hits.sort((x, y) => x.rank - y.rank);
    if (hits.length) out.push(hits[0]);
  }
  return out;
}
function tieState(tie, c1, corners) {
  const n = num(tie.n), e = num(tie.e);
  if (n === null || e === null || !c1 || num(c1.n) === null || num(c1.e) === null) return null;
  const line = lineOf({ n, e }, { n: +c1.n, e: +c1.e }), j = judge(line, tie);
  const es = corners.map(c => +c.e).filter(isFinite).sort((a, b) => a - b), med = es[es.length >> 1];
  let fix = null;
  if (j.auto === false) for (const f of ['e', 'n']) for (const s of swaps(tie[f])) {
    const t = { n, e, [f]: s.v }, q = judge(lineOf(t, { n: +c1.n, e: +c1.e }), tie);
    if (q.b && q.d && (!fix || s.rank < fix.rank)) fix = { i: -1, f, was: fix2(tie[f]), now: fix2(s.v), pos: s.p, from: s.from, to: s.to, rank: s.rank };
  }
  return { line, ...j, drift: Math.abs(e - med) > 5000, fix };
}
function centroid(C) {
  let A = 0, x = 0, y = 0; const e0 = C[0].e, n0 = C[0].n, n = C.length;
  for (let i = 0; i < n; i++) {
    const a = C[i], b = C[(i + 1) % n], c = (a.e - e0) * (b.n - n0) - (b.e - e0) * (a.n - n0);
    A += c; x += (a.e + b.e - 2 * e0) * c; y += (a.n + b.n - 2 * n0) * c;
  }
  if (Math.abs(A) < 1e-9) return { e: C.reduce((s, c) => s + c.e, 0) / n, n: C.reduce((s, c) => s + c.n, 0) / n };
  return { e: e0 + x / (3 * A), n: n0 + y / (3 * A) };
}

/* ---- datum ---- */
const CLARKE = { a: 6378206.4, f: 1 / 294.978698213898 }, WGS = { a: 6378137, f: 1 / 298.257223563 };
const PRS = { dx: -127.62, dy: -67.24, dz: -47.04, rx: 3.068, ry: -4.903, rz: -1.578, s: -1.06 }; // EPSG:15708, coordinate frame
const LA = { dx: -133, dy: -77, dz: -51 }, LB = { dx: -133, dy: -79, dz: -72 };
const ZONES = {};
[['I', 117, LA, 'WEST OF 118°E'], ['II', 119, LB, 'PALAWAN, SULU'], ['III', 121, LA, 'LUZON, MINDORO, PANAY'], ['IV', 123, LA, 'BICOL, MASBATE, CEBU'], ['V', 125, LB, 'E MINDANAO, SAMAR, BOHOL']].forEach(([z, cm, sh, hint], k) => {
  ZONES['LUZON-' + z] = { key: 'LUZON-' + z, fam: 'LUZON 1911', z, cm, sh, epsg: 25391 + k, hint, label: `LUZON 1911 · ZONE ${z}` };
  ZONES['PRS92-' + z] = { key: 'PRS92-' + z, fam: 'PRS92', z, cm, sh: PRS, epsg: 3121 + k, hint, label: `PRS92 · ZONE ${z}` };
});
function inverseTM(x, y, cm, { a, f }) {
  const e2 = 2 * f - f * f, ep2 = e2 / (1 - e2), q = Math.sqrt(1 - e2), e1 = (1 - q) / (1 + q);
  const mu = y / 0.99995 / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256));
  const p = mu + (1.5 * e1 - 27 / 32 * e1 ** 3) * Math.sin(2 * mu) + (21 / 16 * e1 ** 2 - 55 / 32 * e1 ** 4) * Math.sin(4 * mu) + 151 / 96 * e1 ** 3 * Math.sin(6 * mu) + 1097 / 512 * e1 ** 4 * Math.sin(8 * mu);
  const s = Math.sin(p), c = Math.cos(p), t = Math.tan(p), C1 = ep2 * c * c, T1 = t * t, N1 = a / Math.sqrt(1 - e2 * s * s), R1 = a * (1 - e2) / Math.pow(1 - e2 * s * s, 1.5), D = (x - 500000) / (N1 * 0.99995);
  return { lat: p - N1 * t / R1 * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720),
    lon: cm * RAD + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c };
}
function toWGS84(e, n, zone) {
  const z = ZONES[zone] || ZONES['LUZON-IV'], g = inverseTM(e, n, z.cm, CLARKE), h = z.sh;
  const e2 = 2 * CLARKE.f - CLARKE.f ** 2, v = CLARKE.a / Math.sqrt(1 - e2 * Math.sin(g.lat) ** 2);
  const X = v * Math.cos(g.lat) * Math.cos(g.lon), Y = v * Math.cos(g.lat) * Math.sin(g.lon), Z = v * (1 - e2) * Math.sin(g.lat);
  const k = RAD / 3600, rx = (h.rx || 0) * k, ry = (h.ry || 0) * k, rz = (h.rz || 0) * k, m = 1 + (h.s || 0) * 1e-6;
  const x = h.dx + m * (X + rz * Y - ry * Z), y = h.dy + m * (-rz * X + Y + rx * Z), w = h.dz + m * (ry * X - rx * Y + Z);
  const E2 = 2 * WGS.f - WGS.f ** 2, p = Math.hypot(x, y); let lat = Math.atan2(w, p * (1 - E2));
  for (let i = 0; i < 8; i++) { const N = WGS.a / Math.sqrt(1 - E2 * Math.sin(lat) ** 2); lat = Math.atan2(w + E2 * N * Math.sin(lat), p); }
  return { lat: lat / RAD, lon: Math.atan2(y, x) / RAD };
}

/* ---- names and exports ---- */
const seg = s => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9.\-]+/g, '_').replace(/^_+|_+$/g, '');
const stem = h => [seg(h.brgy) || 'BARANGAY', seg(h.sec) || '000', seg(h.lotNo) || 'LOT'].join('_');
const kmlName = h => [seg(h.mun) || 'MUNICIPALITY', seg(h.brgy) || 'BARANGAY', seg(h.sec) || '000', 'LOT', seg(h.lotNo) || '0'].join('_') + '.kml';
const xml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const clean = cs => cs.map(c => ({ ...c, n: num(c.n), e: num(c.e) })).filter(c => c.n !== null && c.e !== null);
const apText = R => ['PL', ...R.lines.map(l => l.ap)].join('\n');
function labelText(lot, R) {
  const c = centroid(clean(lot.corners)), h = Math.max(0.5, Math.round((Math.sqrt(R.area) / 10) * 100) / 100);
  return ['TEXT', `${trimNum(c.e)},${trimNum(c.n)}`, String(h), '0', lot.h.lotNo || 'LOT', ''].join('\n');
}
function placemark(lot) {
  const C = clean(lot.corners), R = computeTraverse(C), h = lot.h; if (!R) return '';
  const p = C.map(c => toWGS84(c.e, c.n, lot.zone)); p.push(p[0]);
  const area = num(h.area) !== null ? `${fmt(+h.area)} sq.m (declared)` : `${fmt(R.area)} sq.m (computed)`;
  return `<Placemark><name>Lot ${xml(h.lotNo)}</name><description>${xml([h.owner, [h.brgy, h.mun, h.prov].filter(Boolean).join(', '), h.survey, area, ZONES[lot.zone].label + ' to WGS84'].filter(Boolean).join('\n'))}</description><styleUrl>#lot</styleUrl><Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${p.map(q => q.lon.toFixed(8) + ',' + q.lat.toFixed(8) + ',0').join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`;
}
const kml = (lots, name) => `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(name)}</name><Style id="lot"><LineStyle><color>ff00d7ff</color><width>3</width></LineStyle><PolyStyle><color>4000d7ff</color></PolyStyle></Style>${lots.map(placemark).join('\n')}</Document></kml>\n`;
function csv(lots) {
  const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [['BARANGAY', 'SECTION', 'LOT NO.', 'CLAIMANT', 'SURVEY NO.', 'CORNERS', 'DECLARED AREA', 'COMPUTED AREA', 'ACCURACY', 'LATITUDE', 'LONGITUDE', 'KML FILE']];
  for (const l of lots) { const C = clean(l.corners), R = computeTraverse(C); if (!R) continue; const c = centroid(C), g = toWGS84(c.e, c.n, l.zone), h = l.h; rows.push([h.brgy, h.sec, h.lotNo, h.owner, h.survey, C.length, h.area, R.area.toFixed(2), R.ACC ? '1:' + R.ACC : '', g.lat.toFixed(6), g.lon.toFixed(6), kmlName(h)]); }
  return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n');
}
const CRC = (() => { const t = []; for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
function zip(files) { // store-only zip: the save dialog here takes .zip but not .kml
  const enc = new TextEncoder(), parts = [], dir = []; let off = 0; const now = new Date();
  const dt = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), tm = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  for (const f of files) {
    const nm = enc.encode(f.name), d = enc.encode(f.text); let c = 0xffffffff; for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8); c = (c ^ 0xffffffff) >>> 0;
    const core = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint16(6, tm, true); v.setUint16(8, dt, true); v.setUint32(10, c, true); v.setUint32(14, d.length, true); v.setUint32(18, d.length, true); v.setUint16(22, nm.length, true); };
    const a = new Uint8Array(30), va = new DataView(a.buffer); va.setUint32(0, 0x04034b50, true); core(new DataView(a.buffer, 4));
    const b = new Uint8Array(46), vb = new DataView(b.buffer); vb.setUint32(0, 0x02014b50, true); vb.setUint16(4, 20, true); core(new DataView(b.buffer, 6)); vb.setUint32(42, off, true);
    parts.push(a, nm, d); dir.push(b, nm); off += 30 + nm.length + d.length;
  }
  const sz = dir.reduce((s, x) => s + x.length, 0), z = new Uint8Array(22), v = new DataView(z.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, sz, true); v.setUint32(16, off, true);
  const all = [...parts, ...dir, z], o = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of all) { o.set(x, p); p += x.length; }
  return o;
}
const api = { LOOK, num, trimNum, fmt, fix2, computeTraverse, parseBearing, bearingsMatch, distanceMatch, judge, lineOf, findFixes, tieState, centroid, ZONES, toWGS84, stem, kmlName, seg, clean, apText, labelText, kml, csv, zip };
if (typeof module !== 'undefined') module.exports = api; else root.LDC = api;
})(typeof window !== 'undefined' ? window : globalThis);
