/* Pieces every mode shares: inputs, the lot drawing, the corner table, the form view and the dialogs. */
(function () {
const { html, Component, useState, useRef, useEffect } = window.htmPreact;
const L = window.LDC, { st, S, A, view, sorted, UP } = window.STORE, { fmt } = L;
const css = o => Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => k + ':' + v).join(';');

/* text that commits on Enter or when you leave the field, so the drawing never jumps while you type */
function In({ v, on, cls, ...r }) {
  const [t, set] = useState(null);
  return html`<input ...${r} class=${cls} value=${t === null ? v ?? '' : t} autocomplete="off" spellcheck="false"
    onFocus=${e => { set(e.target.value); r.onFocus && r.onFocus(e); }} onInput=${e => set(e.target.value)} onBlur=${e => { const x = e.target.value; set(null); if (UP(x) !== UP(v ?? '')) on(x); }}
    onKeyDown=${e => { if (e.key === 'Enter') { const b = e.target.closest('table'), k = e.target.dataset.k, i = +e.target.dataset.i; const x = b && b.querySelector(`[data-k="${k}"][data-i="${i + 1}"]`); x ? x.focus() : e.target.blur(); } if (e.key === 'Escape') { set(v ?? ''); e.target.value = v ?? ''; e.target.blur(); } }} />`;
}

/* geometry on a w by h sheet */
function G(s, w, h, pad, dx = 0, dy = 0, box) {
  const C = box || s.C; if (!C.length) return null;
  const xs = C.map(c => c.e), ys = C.map(c => c.n), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min((w - 2 * pad) / (x1 - x0 || 1), (h - 2 * pad) / (y1 - y0 || 1)), ox = (w - k * (x1 - x0)) / 2 + dx, oy = (h - k * (y1 - y0)) / 2 + dy;
  const X = e => ox + (e - x0) * k, Y = n => oy + (y1 - n) * k;
  return { k, X, Y, E: x => x0 + (x - ox) / k, N: y => y1 - (y - oy) / k };
}
const P = v => Math.round(v * 10) / 10;
const pathOf = (C, g) => (C.length ? 'M' + C.map(c => P(g.X(c.e)) + ' ' + P(g.Y(c.n))).join('L') + 'Z' : '');
function outDir(s, id, g) { // screen direction that points out of the lot at a corner
  const n = s.C.length, k = s.C.findIndex(c => c.i === id), a = s.C[(k + n - 1) % n], b = s.C[(k + 1) % n], c = s.C[k];
  const u = (p) => { const x = p.e - c.e, y = p.n - c.n, l = Math.hypot(x, y) || 1; return [x / l, y / l]; }; const p = u(a), q = u(b); let x = p[0] + q[0], y = p[1] + q[1], l = Math.hypot(x, y);
  if (l < 0.05) { x = -p[1]; y = p[0]; l = 1; } x /= l; y /= l; const e = 2 / g.k; if (s.inside(c.e + x * e, c.n + y * e)) { x = -x; y = -y; } return [x, -y];
}
/* t: colours and sizes. q: size factor when the sheet is zoomed. */
function Lot({ s, g, t = {}, q = 1, edges = '', nums = true, label = true, pick = true }) {
  if (!g || !s.C.length) return null;
  const F = t.font || 'inherit', ns = (t.ns || 15) * q, es = (t.es || 13) * q, box = [], num = [], hit = (x, y, w, h) => box.some(b => Math.abs(b[0] - x) * 2 < b[2] + w && Math.abs(b[1] - y) * 2 < b[3] + h);
  const at = i => s.C.find(c => c.i === i), sel = at(s.sel), nx = sel && s.C[(s.C.indexOf(sel) + 1) % s.C.length], R = (t.r || 5) * q;
  if (nums) [...s.groups].sort((a, b) => b.ids.includes(s.sel) - a.ids.includes(s.sel)).forEach(c => { const d = outDir(s, c.ids[0], g), o0 = (t.off || 20) * q, room = o => s.away(g.E(g.X(c.e) + d[0] * o), g.N(g.Y(c.n) + d[1] * o)), near = o0 * .7 / g.k, o = t.inn ? (room(-o0) > near ? -o0 : o0) : room(o0) > near || room(o0) > room(-o0) ? o0 : -o0, x = g.X(c.e) + d[0] * o, y = g.Y(c.n) + d[1] * o, tx = c.ids.map(i => i + 1).join(', '), w = tx.length * ns * .62 + 4 * q; if (hit(x, y, w, ns) || (!c.ids.includes(s.sel) && s.groups.some(o => o !== c && Math.abs(g.X(o.e) - x) < w / 2 + R * .8 && Math.abs(g.Y(o.n) - y) < ns / 2 + R * .6))) return; box.push([x, y, w, ns]); num.push([x, y, tx, c]); });
  const lines = edges ? s.edges.filter(e => !e.dup).map(({ a, b, i }) => { const x1 = g.X(a.e), y1 = g.Y(a.n), x2 = g.X(b.e), y2 = g.Y(b.n), len = Math.hypot(x2 - x1, y2 - y1), l = s.LN[i]; if (!l) return null; const both = edges === 'both', need = (both ? 8 : 16) * es * .6; if (len < need) return null;
    let an = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI; if (an > 90) an -= 180; if (an < -90) an += 180; let nx1 = -(y2 - y1) / len, ny1 = (x2 - x1) / len; const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; if (s.inside(g.E(mx + nx1 * 3 * q), g.N(my + ny1 * 3 * q))) { nx1 = -nx1; ny1 = -ny1; } const o = (t.eo || 15) * q;
    const T = (k, c, tx) => html`<text transform=${`translate(${P(mx + nx1 * o * k)} ${P(my + ny1 * o * k)}) rotate(${P(an)})`} y=${es * .35} fill=${c}>${tx}</text>`; return both ? html`${T(1, t.e2 || t.e, l.M.toFixed(2))}${T(-1, t.e, l.b)}` : T(1, t.e, `${l.b} · ${l.M.toFixed(2)}`); }) : null;
  let lb = null; if (label && s.pole) { const nm = t.txt || s.h.lotNo || 'LOT', r = s.pole.r * g.k, z = Math.min(t.ls || 34, r * 2 / (nm.length * .62), r * 1.1) * 1; if (z > 7 * q) { const x = g.X(s.pole.e), y = g.Y(s.pole.n), two = t.sub && z > 15; const fs = Math.max(10, Math.min(t.ss || 15, z * .5)); lb = html`<g text-anchor="middle" fill=${t.lf || t.stroke} style="pointer-events:none"><text x=${x} y=${y + z * (two ? .18 : .35)} font-size=${z} font-weight=${t.lw || 700}>${nm}</text>${two && html`<text x=${x} y=${y + z * .24 + fs * 1.2} font-size=${fs} font-weight="600">${t.sub}</text>`}</g>`; } }
  const badL = s.bad.map(i => s.LN[i] && [at(i), s.C[(s.C.findIndex(c => c.i === i) + 1) % s.C.length]]).filter(Boolean), seg = (a, b, c, w) => html`<path d=${`M${P(g.X(a.e))} ${P(g.Y(a.n))}L${P(g.X(b.e))} ${P(g.Y(b.n))}`} stroke=${c} stroke-width=${w} stroke-linecap="round" fill="none" />`;
  return html`<g font-family=${F}>
    ${t.shadow && html`<path d=${pathOf(s.C, g)} transform=${`translate(${t.shadow[0]} ${t.shadow[1]})`} fill=${t.shadow[2]} fill-rule="evenodd" stroke=${t.shadow[3] || 'none'} stroke-width=${(t.sw || 2) * q} stroke-linejoin="round" />`}
    <path d=${pathOf(s.C, g)} fill=${t.fill || 'none'} fill-opacity=${t.fo ?? 1} fill-rule="evenodd" stroke=${t.stroke} stroke-width=${(t.sw || 2) * q} stroke-linejoin="round" />
    ${badL.map(([a, b]) => seg(a, b, t.bad || '#d40012', (t.sw || 2) * q * 1.8))}${sel && nx && !t.nosel && seg(sel, nx, t.sel || t.stroke, (t.sw || 2) * q * 2.2)}
    ${lb}${lines && html`<g text-anchor="middle" font-size=${es} font-weight=${t.ew || 500} style="pointer-events:none">${lines}</g>`}
    ${!t.nonode && s.groups.map(c => { const on = c.ids.includes(s.sel), x = g.X(c.e), y = g.Y(c.n), r = on ? R * 1.6 : R, bad = c.ids.some(i => s.state(i) === 'bad'); return html`<g key=${c.ids[0]} style=${pick ? 'cursor:pointer' : ''} onClick=${pick ? () => A.sel(c.ids[(c.ids.indexOf(s.sel) + 1) % c.ids.length]) : null}><circle cx=${x} cy=${y} r=${R * 2.6} fill="transparent" />${t.sq ? html`<rect x=${x - r} y=${y - r} width=${2 * r} height=${2 * r} fill=${on ? t.sel || t.stroke : bad ? t.bad || '#d40012' : t.nf || '#fff'} stroke=${t.ns2 || t.stroke} stroke-width=${(t.nw || 2) * q} />` : html`<circle cx=${x} cy=${y} r=${r} fill=${on ? t.sel || t.stroke : bad ? t.bad || '#d40012' : t.nf || '#fff'} stroke=${t.ns2 || t.stroke} stroke-width=${(t.nw || 2) * q} />`}</g>`; })}
    <g text-anchor="middle" font-size=${ns} font-weight="700" fill=${t.num || t.stroke} stroke=${t.halo || 'none'} stroke-width=${ns * .3} paint-order="stroke" style="pointer-events:none">${num.map(([x, y, tx]) => html`<text x=${P(x)} y=${P(y + ns * .35)}>${tx}</text>`)}</g></g>`;
}
const Plot = ({ s, w, h, pad = 40, dx = 0, dy = 0, cls, style, slice, pre, post, ...r }) => { const g = G(s, w, h, pad, dx, dy); return html`<svg class=${cls} style=${style} viewBox=${`0 0 ${w} ${h}`} preserveAspectRatio=${slice || 'xMidYMid meet'} role="img" aria-label=${`DRAWING OF ${s.name}`}>${pre && pre(g)}${g && html`<${Lot} s=${s} g=${g} ...${r} />`}${!s.R && html`<text x=${w / 2} y=${h / 2} text-anchor="middle" font-size="16" fill=${r.t?.num || r.t?.stroke}>ENTER 3 CORNERS TO DRAW THE LOT</text>`}${post && g && post(g)}</svg>`; };

/* wheel to zoom, drag to pan */
class Zoom extends Component {
  constructor() { super(); this.v = { x: 0, y: 0, z: 1 }; }
  pt(e) { const m = this.el.getScreenCTM(); return { x: (e.clientX - m.e) / m.a, y: (e.clientY - m.f) / m.d }; }
  by(f, p) { const { w, h } = this.props, v = this.v, z = Math.max(.15, Math.min(40, v.z * f)); p = p || { x: v.x + w / v.z / 2, y: v.y + h / v.z / 2 }; v.x = p.x - (p.x - v.x) * v.z / z; v.y = p.y - (p.y - v.y) * v.z / z; v.z = z; this.forceUpdate(); }
  fit() { this.v = { x: 0, y: 0, z: 1 }; this.forceUpdate(); }
  componentDidMount() { this.props.api && this.props.api(this); this.wh = e => { e.preventDefault(); this.by(Math.exp(-e.deltaY * .0016), this.pt(e)); }; this.el.addEventListener('wheel', this.wh, { passive: false }); }
  componentWillUnmount() { this.el.removeEventListener('wheel', this.wh); }
  componentDidUpdate(p) { if (p.of !== this.props.of) this.fit(); }
  render({ w, h, cls, style, children, label, slice, cursor }) { const v = this.v; return html`<svg ref=${e => { this.el = e; }} class=${cls} style=${(style || '') + ';touch-action:none;cursor:' + (cursor || 'grab')} viewBox=${`${v.x} ${v.y} ${w / v.z} ${h / v.z}`} preserveAspectRatio=${slice || 'xMidYMid meet'} role="img" aria-label=${label}
    onPointerDown=${e => { this.d = { p: this.pt(e), x: e.clientX, y: e.clientY }; }} onPointerMove=${e => { if (!this.d) return; if (!this.d.on && Math.hypot(e.clientX - this.d.x, e.clientY - this.d.y) < 4) return; if (!this.d.on) { this.d.on = 1; this.el.setPointerCapture(e.pointerId); } const q = this.pt(e); v.x += this.d.p.x - q.x; v.y += this.d.p.y - q.y; this.forceUpdate(); }} onPointerUp=${() => { this.d = null; }} onPointerCancel=${() => { this.d = null; }}>${children(1 / v.z, v)}</svg>`; }
}

/* the corner table. cols are letters: i number, n, e, b form bearing, d form distance, B computed bearing, D computed distance, m match, s description, x remove */
const HEAD = { i: 'COR', n: 'NORTHING', e: 'EASTING', b: 'BEARING', d: 'DIST.', B: 'COMPUTED', D: 'COMPUTED', m: 'MATCHED', s: 'DESC.', x: '' };
function Match({ s, i, on = 'YES', off = 'NO', fx }) { const j = s.J[i], f = s.fixAt(i), c = s.cs[i], ok = j && j.ok; const t = !j ? '—' : c.ok ? 'CHECKED' : f && ok ? fx || `FIXED ${f.from}→${f.to}` : ok === null ? 'NO FORM VALUE' : ok ? on : off;
  return html`<button type="button" class=${'mt ' + (!j || ok === null ? 'na' : ok ? (f && !c.ok ? 'fx' : 'y') : 'n')} title="PRESS TO MARK THIS LINE AS CHECKED BY EYE" aria-pressed=${!!c.ok} onClick=${e => { e.stopPropagation(); A.check(i); }}>${t}</button>`; }
function Corners({ s, cols = 'inebdm', cls = '', head = {}, w = {}, tp = false, pad2 = false, on, off, fx }) {
  const K = [...cols], cell = (k, i, c) => { const l = s.LN[i];
    if (k === 'i') return html`<th scope="row"><button type="button" class="no" onClick=${() => A.sel(i)} aria-label=${'SELECT CORNER ' + (i + 1)}>${pad2 ? String(i + 1).padStart(2, '0') : i + 1}</button></th>`;
    if ('nebds'.includes(k)) return html`<td class=${'c-' + k}><${In} cls="ci" v=${c[k]} data-k=${k} data-i=${i} inputmode=${k === 'b' || k === 's' ? 'text' : 'decimal'} aria-label=${`CORNER ${i + 1} ${HEAD[k]}`} onFocus=${() => st0(i)} on=${v => A.edit(i, k, v.trim())} /></td>`;
    if (k === 'B') return html`<td class=${'c-B' + (s.J[i]?.b === false ? ' off' : '')}>${l ? l.b : '—'}</td>`; if (k === 'D') return html`<td class=${'c-D' + (s.J[i]?.d === false ? ' off' : '')}>${l ? l.M.toFixed(2) : '—'}</td>`;
    if (k === 'm') return html`<td class="c-m"><${Match} s=${s} i=${i} on=${on} off=${off} fx=${fx} /></td>`; return html`<td class="c-x"><button type="button" class="no" aria-label=${'REMOVE CORNER ' + (i + 1)} onClick=${() => A.drop(i)}>×</button></td>`; };
  const st0 = i => { if (s.sel !== i) A.sel(i); }, T = s.T, t = s.tie;
  return html`<table class=${'ct ' + cls}><thead><tr>${K.map(k => html`<th scope="col" class=${'c-' + k} style=${w[k] ? 'width:' + w[k] : ''}>${head[k] ?? HEAD[k]}</th>`)}</tr></thead><tbody>
    ${tp && html`<tr class=${'tp' + (T && T.ok === false ? ' bad' : '')}>${K.map(k => k === 'i' ? html`<th scope="row">TP-1</th>` : 'nebd'.includes(k) ? html`<td class=${'c-' + k}><${In} cls="ci" v=${t[k]} data-k=${k} data-i="-1" aria-label=${'TIE POINT ' + HEAD[k]} on=${v => A.tie(k, v.trim())} /></td>` : k === 'B' ? html`<td>${T ? T.line.b : '—'}</td>` : k === 'D' ? html`<td>${T ? T.line.M.toFixed(2) : '—'}</td>` : k === 'm' ? html`<td class="c-m">${!T ? 'TIE LINE' : T.fix ? html`<button type="button" class="mt n" onClick=${() => A.fix(T.fix)}>USE ${T.fix.now}</button>` : T.ok === false ? 'NO MATCH' : 'TIE LINE'}</td>` : html`<td></td>`)}</tr>`}
    ${s.cs.map((c, i) => html`<tr key=${i} class=${[s.state(i), i === s.sel ? 'on' : ''].join(' ')} onClick=${() => st0(i)}>${K.map(k => cell(k, i, c))}</tr>`)}</tbody></table>`;
}

/* the form: the scan when there is one, otherwise a redrawing of the values */
function Paper({ s, hl = '#1438ff', paper = '#fbfaf4', style, rows }) {
  const n = s.cs.length, rh = Math.max(11, Math.min(22, 330 / n)), fs = Math.min(10, rh * .8), H = 168 + rh * (n + 2), a = 180, y = i => a + rh * (i + 1);
  const T = (x, yy, t, z = fs) => html`<text x=${x} y=${yy} font-size=${z}>${t}</text>`, h = s.h, t = s.tie;
  return html`<svg viewBox=${`0 0 340 ${H + 8}`} style=${style || 'width:100%;height:auto;display:block'} role="img" aria-label="THE FORM REDRAWN FROM ITS VALUES"><rect x="6" y="8" width="334" height=${H} fill="#000" opacity=".13" /><rect width="334" height=${H} fill=${paper} />
    <path d=${`M16 60H318M16 96H318M16 132H318M16 160H318M16 ${H - 14}H318M16 60V${H - 14}M318 60V${H - 14}M52 132V${H - 14}M126 132V${H - 14}M202 132V${H - 14}M262 132V${H - 14}M190 60V132M254 60V96`} fill="none" stroke="#8d8f8c" />
    <g font-family="Arial, sans-serif" font-size="8" fill="#555"><text x="167" y="26" text-anchor="middle" font-size="12" font-weight="700" fill="#222">LOT DATA COMPUTATION</text><text x="167" y="40" text-anchor="middle">REDRAWN FROM THE VALUES IN THIS APP</text>${[[22, 92, 'NAME OF CLAIMANT'], [196, 92, 'LOT NO.'], [260, 92, 'SURVEY NO.'], [22, 128, 'ADDRESS OF CLAIMANT'], [196, 128, 'AREA'], [22, 150, 'COR'], [66, 150, 'NORTHING'], [142, 150, 'EASTING'], [212, 150, 'BEARING'], [270, 150, 'DIST.']].map(([x, yy, q]) => T(x, yy, q, 8))}</g>
    <g font-family="Courier New, monospace" fill="#33373f">${T(22, 78, h.owner.slice(0, 26), 10)}${T(196, 78, h.lotNo, 10)}${T(258, 78, h.survey, 10)}${T(22, 114, h.addr.slice(0, 27), 10)}${T(196, 114, h.area, 10)}${T(20, a, 'TP-1')}${T(58, a, t.n)}${T(134, a, t.e)}${T(208, a, t.b)}${T(268, a, t.d)}
    ${s.cs.map((c, i) => html`<g key=${i} style="cursor:pointer" onClick=${() => A.sel(i)}><rect x="17" y=${y(i) - rh * .75} width="300" height=${rh} fill=${i === s.sel ? '#ff8a00' : 'transparent'} fill-opacity=".2" />${T(i > 8 ? 24 : 28, y(i), i + 1)}${T(58, y(i), c.n)}${T(134, y(i), c.e)}${T(208, y(i), c.b)}${T(268, y(i), c.d)}</g>`)}</g>
    <rect x="53" y=${a + rh * .3} width="148" height=${rh * n} rx="3" fill=${hl} fill-opacity=".06" stroke=${hl} stroke-width="1.6" style="pointer-events:none" />${s.sel < n && html`<rect x="54" y=${y(s.sel) - rh * .75} width="146" height=${rh} fill="none" stroke="#d96f00" stroke-width="1.6" style="pointer-events:none" />`}</svg>`;
}
function Scan({ s, hl, z0 = 1, style = '' }) {
  const [z, set] = useState(z0);
  if (!st.scans.length) return html`<div style=${style}><${Paper} s=${s} hl=${hl} /></div>`;
  return html`<div class="scanv" style=${style}><div class="scans">${st.scans.map((u, i) => html`<img key=${i} src=${u} alt=${'SCANNED FORM, SHEET ' + (i + 1)} style=${`width:${z * 100}%`} />`)}</div><div class="zb"><button type="button" aria-label="ZOOM OUT" onClick=${() => set(Math.max(1, z / 1.4))}>−</button><button type="button" aria-label="ZOOM IN" onClick=${() => set(Math.min(7, z * 1.4))}>+</button></div></div>`;
}

/* ---- dialogs, drawn in the colours of the open mode ---- */
const HF = [['lotNo', 'LOT NO.'], ['sec', 'SECTION'], ['brgy', 'BARANGAY'], ['mun', 'MUNICIPALITY'], ['prov', 'PROVINCE'], ['survey', 'SURVEY NO.'], ['area', 'DECLARED AREA, SQ.M'], ['owner', 'CLAIMANT'], ['addr', 'ADDRESS OF CLAIMANT']];
const Fld = ({ l, v, on, wide, id }) => html`<label class=${'fld' + (wide ? ' wide' : '')}>${l}<${In} id=${id} v=${v} on=${on} /></label>`;
const Details = ({ s }) => html`<div class="flds">${HF.map(([k, l]) => html`<${Fld} key=${k} id=${'f-' + k} l=${l} v=${s.h[k]} on=${v => A.head(k, v.trim())} wide=${k === 'owner' || k === 'addr'} />`)}</div><h3>TIE POINT</h3><div class="flds">${[['label', 'STATION'], ['n', 'NORTHING'], ['e', 'EASTING'], ['b', 'BEARING TO CORNER 1'], ['d', 'DISTANCE']].map(([k, l]) => html`<${Fld} key=${k} id=${'t-' + k} l=${l} v=${s.tie[k]} on=${v => A.tie(k, v.trim())} />`)}</div>${s.T && s.T.drift && html`<p class="warn">THE TIE POINT EASTING IS MORE THAN 5,000 M FROM THE LOT. CHECK FOR A 9 READ AS 3.</p>`}<p>RECORD: ${s.stem}<br />KML: ${s.kml}</p><div class="btns"><button type="button" class="pri" onClick=${A.save}>SAVE RECORD</button><button type="button" onClick=${() => A.open('corners')}>EDIT CORNERS</button><button type="button" onClick=${() => A.open('datum')}>${s.zone.label}</button></div>`;
const CornersD = ({ s }) => html`<div class="scroll"><${Corners} s=${s} cols="inebBdDsmx" tp=${true} cls="dlg" head=${{ b: 'FORM BEARING', d: 'FORM DIST.' }} /></div><div class="btns"><button type="button" class="pri" onClick=${() => A.add()}>ADD CORNER</button><button type="button" onClick=${() => A.add(s.sel + 1)}>INSERT AFTER ${s.sel + 1}</button><button type="button" onClick=${() => A.browse('sheet')}>ADD ANOTHER SHEET</button><button type="button" onClick=${A.undo}>UNDO</button></div>`;
const Datum = ({ s }) => html`${['LUZON 1911', 'PRS92'].map(f => html`<h3>${f}${f === 'LUZON 1911' ? ', FOR FORMS OLDER THAN 1992' : ''}</h3><div class="zones">${Object.values(L.ZONES).filter(z => z.fam === f).map(z => html`<button type="button" key=${z.key} aria-pressed=${z.key === s.zone.key} onClick=${() => A.zone(z.key)}><b>ZONE ${z.z}</b><span>${z.cm}°E</span><small>${z.hint}</small></button>`)}</div>`)}<p>LOT CENTER ON WGS84: ${s.lat}, ${s.lon}. EPSG ${s.zone.epsg}.</p>`;
function Records({ s }) {
  const [q, set] = useState(''), [del, sd] = useState(''), rs = sorted().filter(r => !q || [r.h.lotNo, r.h.owner, r.h.brgy, r.h.sec].some(x => UP(x).includes(UP(q)))), by = {}; rs.forEach(r => (by[r.h.brgy || 'NO BARANGAY'] ||= []).push(r));
  return html`<div class="btns"><input class="find" id="rec-find" aria-label="FIND A LOT OR CLAIMANT" placeholder="FIND A LOT OR CLAIMANT" value=${q} onInput=${e => set(e.target.value)} />${[['lot', 'LOT NO.'], ['sec', 'SECTION'], ['owner', 'CLAIMANT'], ['area', 'AREA']].map(([k, l]) => html`<button type="button" key=${k} aria-pressed=${st.sort === k} onClick=${() => S({ sort: k }, true)}>${l}</button>`)}</div>
    ${Object.keys(by).sort().map(b => html`<h3 key=${b}>${b} (${by[b].length})</h3><div class="scroll"><table class="rt"><thead><tr><th>SECTION</th><th>LOT NO.</th><th>CLAIMANT</th><th>AREA, SQ.M</th><th>CORNERS</th><th></th></tr></thead><tbody>${by[b].map(r => html`<tr key=${r.id} class=${st.key === r.id ? 'on' : ''}><td>${r.h.sec}</td><td><button type="button" class="lk" onClick=${() => A.load(r)}>${r.h.lotNo}</button></td><td>${r.h.owner}</td><td>${r.h.area ? fmt(+r.h.area) : '—'}</td><td>${r.corners.length}</td><td>${del === r.id ? html`<button type="button" class="lk" onClick=${() => { sd(''); A.del(r); }}>DELETE FOR GOOD</button> <button type="button" class="lk" onClick=${() => sd('')}>KEEP</button>` : html`<button type="button" class="lk" onClick=${() => sd(r.id)}>DELETE</button>`}</td></tr>`)}</tbody></table></div>`)}
    ${!st.recs.length && html`<p>${st.store === 'WAIT' ? 'LOADING YOUR RECORDS' : 'NO SAVED LOTS YET. OPEN OR SCAN A LOT, THEN PRESS SAVE.'}</p>`}<h3>SAMPLES ${window.SAMPLES.from}</h3><div class="btns">${window.SAMPLES.map((x, k) => html`<button type="button" key=${k} onClick=${() => A.sample(k)}>LOT ${x.h.lotNo}, ${x.corners.length} CORNERS</button>`)}</div>
    <h3>EXPORT ALL SAVED LOTS</h3><div class="btns"><button type="button" class="pri" onClick=${() => A.kmlAll(st.recs)}>KML FILES</button><button type="button" onClick=${() => A.csv(st.recs)}>CSV LIST</button><button type="button" id="backup" onClick=${A.backup}>BACKUP FILE</button><button type="button" id="restore" onClick=${A.restore}>LOAD A BACKUP</button></div><p>${st.store === 'DEVICE' ? 'RECORDS ARE KEPT IN THIS BROWSER ONLY. SAVE A BACKUP FILE TO MOVE THEM TO ANOTHER COMPUTER.' : 'RECORDS ARE KEPT WITH THIS APP AND OPEN ON ANY DEVICE YOU SIGN IN TO.'}</p>`;
}
const ScanD = ({ s }) => html`<${Scan} s=${s} style="max-height:62vh;overflow:auto" /><div class="btns"><button type="button" class="pri" onClick=${() => A.browse('lot')}>SCAN NEW LOT</button><button type="button" onClick=${() => A.browse('sheet')}>ADD ANOTHER SHEET</button><button type="button" onClick=${() => A.browse('batch')}>SCAN MANY FORMS</button><button type="button" onClick=${A.manual}>MANUAL INPUT</button>${st.scans.length > 0 && html`<button type="button" onClick=${A.turn}>TURN 90°</button><button type="button" onClick=${A.again}>READ AGAIN</button>`}${st.report && html`<button type="button" onClick=${() => A.open('review')}>READING REPORT</button>`}</div><p>JPG, PNG, WEBP OR PDF. YOU CAN ALSO DROP FILES ANYWHERE ON THE PAGE.</p>`;
/* the reading report: what OCR and Claude each saw, with the number cut from the scan */
const NM = { n: 'NORTHING', e: 'EASTING', b: 'BEARING', d: 'DISTANCE' }, who = i => (i < 0 ? 'TIE POINT' : 'CORNER ' + (i + 1));
const fits = (s, i, f, v) => { // how many of the lines at this corner give back the form's values if it held v
  const at = k => (k === i ? { ...s.cs[k], [f]: v } : s.cs[k]), ok = (a, b) => { if ([a.n, a.e, b.n, b.e].some(x => L.num(x) === null)) return null; return L.judge(L.lineOf({ n: +a.n, e: +a.e }, { n: +b.n, e: +b.e }), { ...a, ok: 0 }).auto; };
  if (i < 0) return s.cs[0] ? [ok({ ...s.tie, [f]: v }, s.cs[0])] : []; const n = s.cs.length, p = (i + n - 1) % n; return f === 'b' || f === 'd' ? [ok(at(i), at((i + 1) % n))] : [ok(at(p), at(i)), ok(at(i), at((i + 1) % n))]; };
const Cut = ({ k, l }) => (st.crops[k] ? html`<img class="cut" src=${st.crops[k]} alt=${l + ', CUT FROM THE SCAN'} />` : null);
function Ask({ s, a }) {
  const opts = [...new Set([a.v, a.a, a.o, a.w].filter(Boolean))], l = `${who(a.i)} ${NM[a.f]}`, by = v => [v === a.a && 'CLAUDE', v === a.o && 'OCR'].filter(Boolean).join(' AND ') || (v === a.v ? 'THE CLOSEST FIT' : 'ALSO POSSIBLE'), ref = opts.filter(o => o.length === a.v.length).slice(0, 3), diff = v => [...v].map((c, i) => (ref.some(o => o !== v && o[i] !== c) ? html`<u>${c}</u>` : c));
  return html`<section class="askc"><h3>${l}</h3><${Cut} k=${a.r + a.f} l=${l} /><div class="btns">${opts.map(v => { const q = fits(s, a.i, a.f, v).filter(x => x !== null), g = q.filter(Boolean).length; return html`<button type="button" key=${v} class="opt" aria-pressed=${v === a.v} onClick=${() => A.settle(a, v)}><b>${diff(v)}</b><small>${by(v)}${q.length ? ` · ${g === q.length ? (g > 1 ? 'BOTH LINES MATCH' : 'THE LINE MATCHES') : g ? 'ONE OF 2 LINES MATCHES' : q.length > 1 ? 'NO LINE MATCHES' : 'THE LINE DOES NOT MATCH'}` : ''}</small></button>`; })}<label class="fld">OR TYPE IT<${In} id=${'ask-' + a.r + a.f} v="" aria-label=${'TYPE THE ' + l} inputmode=${a.f === 'b' ? 'text' : 'decimal'} on=${v => A.settle(a, v)} /></label></div></section>`;
}
function Review({ s }) {
  const R = st.report, c = (R && R.count) || {}, list = R ? Object.keys(R.cells).filter(k => /settled|fixed/.test(R.cells[k].st) && (R.cells[k].a !== R.cells[k].v || R.cells[k].o !== R.cells[k].v)).sort((p, q) => parseInt(p) - parseInt(q)) : [], real = list.filter(k => (R.claude ? R.cells[k].a : R.cells[k].o) !== R.cells[k].v), rest = R && R.claude ? list.length - real.length : 0, i0 = r => (r === '-1' ? -1 : s.cs.findIndex(x => x.r === r));
  return html`${R && (R.claude && R.ocr ? html`<div class="tally"><p><b>${c.same || 0}</b>THE SAME IN OCR AND CLAUDE</p><p><b>${(c.settled || 0) + (c.fixed || 0)}</b>SETTLED BY THE BEARINGS AND DISTANCES</p><p><b>${s.asks.length}</b>FOR YOU TO CHECK</p></div>` : html`<p class="warn">${R.claude ? 'ONLY CLAUDE READ THIS FORM. ' : 'ONLY OCR READ THIS FORM, SO THE LOT NUMBER, CLAIMANT AND AREA ARE EMPTY. '}${R.why}</p>`)}
    ${s.asks.length ? s.asks.map(a => html`<${Ask} key=${a.r + a.f} s=${s} a=${a} />`) : html`<p>${R ? 'NOTHING IS LEFT TO CHECK BY EYE. ' : 'THIS REPORT APPEARS AFTER A FORM IS SCANNED. EACH NUMBER IS READ TWICE, BY OCR AND BY CLAUDE, AND THE TWO ARE COMPARED. '}${s.verdict}.</p>`}
    ${real.length > 0 && html`<h3>${R.claude ? 'CLAUDE READ THESE DIFFERENTLY' : 'NUMBERS SETTLED BY THE LINES'}</h3><div class="scroll"><table class="rt rv"><thead><tr><th>NUMBER</th><th>ON THE SCAN</th><th>CLAUDE</th><th>OCR</th><th>USED</th></tr></thead><tbody>${real.map(k => { const x = R.cells[k], f = k.slice(-1), i = i0(k.slice(0, -1)); return html`<tr key=${k}><td><button type="button" class="lk" onClick=${() => { A.close(); if (i >= 0) A.sel(i); }}>${who(i)}<br />${NM[f]}</button></td><td><${Cut} k=${k} l=${who(i) + ' ' + NM[f]} /></td><td>${x.a || '—'}</td><td>${x.o || '—'}</td><td><b>${x.v}</b></td></tr>`; })}</tbody></table></div>`}
    ${rest > 0 && html`<p>${rest === 1 ? 'ONE NUMBER WAS' : rest + ' NUMBERS WERE'} MISREAD OR MISSED BY OCR. THE LINES AGREE WITH CLAUDE THERE.</p>`}
    <div class="btns"><button type="button" class="pri" onClick=${A.close}>${s.asks.length ? 'LATER' : 'DONE'}</button><button type="button" onClick=${() => A.open('scan')}>SEE THE SCAN</button><button type="button" onClick=${() => A.open('corners')}>ALL CORNERS</button><button type="button" onClick=${() => A.open('details')}>LOT DETAILS</button></div>`;
}
const TextD = () => html`<p>YOUR BROWSER BLOCKED THE CLIPBOARD. SELECT ALL AND COPY.</p><textarea id="copytext" readonly rows="14" onFocus=${e => e.target.select()}>${st.text?.t}</textarea>`;
const ModesD = ({ s }) => html`<div class="mgrid">${window.MODES.map((m, i) => { const g = G(s, 92, 64, 8); return html`<button type="button" key=${m.id} aria-pressed=${i === st.mode} style=${`background:${m.t.bg};color:${m.t.ci || m.t.ink};font-family:${m.t.ff}`} onClick=${() => A.mode(i)}><svg viewBox="0 0 92 64" aria-hidden="true">${g && html`<path d=${pathOf(s.C, g)} fill=${m.t.ac} fill-rule="evenodd" stroke=${m.t.ink} stroke-width="2" stroke-linejoin="round" />`}</svg><span><b>${String(i + 1).padStart(2, '0')} ${m.name}</b><small>${m.d}</small></span></button>`; })}</div>`;
const DLG = { details: ['LOT DETAILS', Details], corners: ['CORNERS', CornersD, 1], datum: ['SURVEY DATUM', Datum], records: ['RECORDS', Records, 1], scan: ['SCANNED FORM', ScanD], review: ['READING REPORT', Review, 1], text: ['COPY', TextD], modes: ['CHOOSE A MODE', ModesD, 1] };
function Dialog({ s }) {
  const d = DLG[st.panel], ref = useRef(); useEffect(() => { const last = document.activeElement; ref.current?.focus(); return () => last?.focus?.(); }, [st.panel]); if (!d) return null;
  return html`<div class="ov" onMouseDown=${e => e.target === e.currentTarget && A.close()}><section class=${'dg' + (d[2] ? ' big' : '')} role="dialog" aria-modal="true" aria-label=${d[0]} tabindex="-1" ref=${ref} onKeyDown=${e => e.key === 'Escape' && A.close()}><header><h2>${st.panel === 'text' ? st.text?.title : d[0]}</h2><button type="button" onClick=${A.close}>CLOSE</button></header><div class="db"><${d[1]} s=${s} /></div></section></div>`;
}
function Busy() {
  const [, tick] = useState(0), b = st.busy; useEffect(() => { if (!b) return; const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, [!!b]);
  if (st.err) return html`<div class="busy err" role="alert"><div><b>THE FORM WAS NOT READ</b><p>${st.err}</p><div class="btns"><button type="button" class="pri" onClick=${() => (A.last ? A.again() : A.browse('lot'))}>TRY AGAIN</button><button type="button" onClick=${() => { S({ err: '' }, true); A.manual(); }}>MANUAL INPUT</button><button type="button" onClick=${() => S({ err: '' }, true)}>CLOSE</button></div></div></div>`;
  if (!b) return null; return html`<div class="busy" role="status">${b.img && html`<span class="th"><img src=${b.img} alt="" /></span>`}<div><b>${b.t}</b><p>${Math.round((Date.now() - b.at) / 1000)} SECONDS. THIS CAN TAKE A MINUTE OR TWO.</p><button type="button" onClick=${A.stop}>STOP</button></div></div>`;
}
/* one-line notice about a doubtful or corrected digit, used by many modes */
function Doubt({ s, cls = 'doubt', yes = 'USE', no = 'UNDO' }) {
  const f = s.sug[0], g = s.fixes[s.fixes.length - 1], w = x => (x.i < 0 ? 'TIE POINT' : 'CORNER ' + (x.i + 1)) + (x.f === 'n' ? ' NORTHING' : ' EASTING');
  if (f) return html`<div class=${cls + ' ask'}><span>${w(f)} READS ${f.was}. A ${f.to} IN PLACE OF ${f.from} MAKES BOTH LINES MATCH.</span><button type="button" onClick=${() => A.fix(f)}>${yes} ${f.now}</button></div>`;
  const q = s.asks[0]; if (q) return html`<div class=${cls + ' ask'}><span>${who(q.i)} ${NM[q.f]}: ${q.a && q.o && q.a !== q.o ? `CLAUDE READ ${q.a}, OCR READ ${q.o}.` : `${q.v || 'NOTHING'} IS NOT CERTAIN.`}${s.asks.length > 1 ? ` ${s.asks.length - 1} MORE TO CHECK.` : ''}</span><button type="button" onClick=${() => A.open('review')}>CHECK</button></div>`;
  if (s.bad.length) return html`<div class=${cls + ' ask'}><span>LINE${s.bad.length > 1 ? 'S' : ''} FROM CORNER ${s.bad.map(i => i + 1).join(', ')} ${s.bad.length > 1 ? 'DO' : 'DOES'} NOT MATCH THE FORM.</span><button type="button" onClick=${() => A.sel(s.bad[(s.bad.indexOf(s.sel) + 1) % s.bad.length])}>SHOW</button></div>`;
  if (g) return html`<div class=${cls}><span>${w(g)} WAS READ AS ${g.was}. THE ${g.from} IS A ${g.to}, SO IT IS NOW ${g.now}.</span><button type="button" onClick=${() => A.unfix(g)}>${no}</button></div>`;
  return html`<div class=${cls}><span>${s.lot.note || s.verdict}</span></div>`;
}
window.UI = { html, Component, useState, useRef, useEffect, In, G, P, pathOf, Lot, Plot, Zoom, Corners, Match, Paper, Scan, Dialog, Busy, Doubt, Cut, css };
})();
