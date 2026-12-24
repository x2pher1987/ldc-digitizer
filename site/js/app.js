/* Mode strip, page wiring and start-up */
(function () {
const { html, Component, Dialog, Busy } = window.UI, { st, S, A, view, onPaint, copyOf, LS } = window.STORE;
const M = window.MODES; A.wall = Math.max(0, M.findIndex(m => m.id === 'batch-wall'));
const root = document.documentElement, fonts = new Set(); let shown = -1;
function dress(m) { // colours, corner radius and typefaces of the open mode
  const t = m.t, v = { bg: t.bg, pn: t.pn, ink: t.ink, ln: t.ln, ac: t.ac, ai: t.ai, bad: t.bad, ff: t.ff, fm: t.fm, rd: t.rd, bd: t.bd, sb: t.sb, si: t.si, fo: t.fo };
  for (const k in v) v[k] ? root.style.setProperty('--' + k, v[k]) : root.style.removeProperty('--' + k);
  if (m.f && !fonts.has(m.f)) { fonts.add(m.f); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = m.f; document.head.append(l); }
  document.title = 'LDC Digitizer';
}
const Arrow = ({ d, l, f }) => html`<button type="button" aria-label=${l} title=${l} onClick=${f}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d=${d} /></svg></button>`;
function Strip({ s, m }) {
  return html`<${Arrow} l="PREVIOUS MODE" d="M9 2L4 7L9 12" f=${() => A.mode(st.mode - 1)} /><button type="button" class="now" id="mode-button" aria-haspopup="dialog" onClick=${() => A.open('modes')}>MODE ${String(st.mode + 1).padStart(2, '0')} · ${m.name}<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M2 4L6 8L10 4" /></svg></button><${Arrow} l="NEXT MODE" d="M5 2L10 7L5 12" f=${() => A.mode(st.mode + 1)} />
  <p>${st.lot.sample ? `SAMPLE LOT ${s.h.lotNo} ${window.SAMPLES.from}${window.SAMPLES.find(x => x.h.lotNo === s.h.lotNo)?.tip || ''} · ` : ''}${s.verdict}</p>${(s.asks.length > 0 || st.report) && html`<button type="button" class=${s.asks.length ? 'chk' : 'u2'} id="review-button" onClick=${() => A.open('review')}>${s.asks.length ? 'CHECK ' + s.asks.length : 'REPORT'}</button>`}<button type="button" class="u2" onClick=${A.undo} disabled=${!st.undo.length}>UNDO</button><button type="button" class="u2" onClick=${() => A.open('records')}>RECORDS</button><button type="button" onClick=${A.save}>SAVE</button>`;
}
class App extends Component {
  constructor() { super(); this.state = { err: null }; }
  componentDidCatch(e) { console.error(e); this.setState({ err: e, at: st.mode }); }
  render(_, { err, at }) {
    const m = M[st.mode], s = view(); if (shown !== st.mode) { dress(m); shown = st.mode; }
    if (err && at === st.mode) return html`<div class="m" style="padding:40px"><h1>THIS MODE HIT A PROBLEM</h1><p>YOUR LOT IS SAFE. PICK ANOTHER MODE FROM THE BUTTON ABOVE.</p></div>`;
    return html`<${m.V} s=${s} key=${m.id} /><${Dialog} s=${s} /><${Busy} />${st.toast && html`<div class="toast" role="status">${st.toast}</div>`}${st.drag && html`<div class="drop">DROP LDC FORMS TO READ THEM</div>`}`;
  }
}
const { render } = window.htmPreact, strip = document.getElementById('strip-in'), app = document.getElementById('app');
const paint = () => { const s = view(); render(html`<${Strip} s=${s} m=${M[st.mode]} />`, strip); render(html`<${App} />`, app); };
app.textContent = ''; onPaint(paint);

/* files: picker, drop, paste */
const file = document.getElementById('file'); file.addEventListener('change', () => { const f = [...file.files]; file.value = ''; if (f.length) A.files(f, file.dataset.why); });
let depth = 0; const has = e => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', e => { if (has(e)) { e.preventDefault(); if (++depth === 1) { window.READ.warm(); S({ drag: true }, true); } } }); addEventListener('dragover', e => has(e) && e.preventDefault());
addEventListener('dragleave', e => { if (has(e) && --depth <= 0) { depth = 0; S({ drag: false }, true); } }); addEventListener('drop', e => { if (!has(e)) return; e.preventDefault(); depth = 0; S({ drag: false }, true); A.files(e.dataTransfer.files, st.mode === A.wall ? 'batch' : 'lot'); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); A.files(f, 'lot'); } });
/* keys: [ and ] change the mode, arrows walk the corners, Ctrl+Z undoes */
addEventListener('keydown', e => { const t = e.target, typing = /INPUT|TEXTAREA|SELECT/.test(t.tagName); if (st.panel || e.altKey) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); A.undo(); return; } if (typing || e.ctrlKey || e.metaKey) return;
  if (e.key === '[') A.mode(st.mode - 1); if (e.key === ']') A.mode(st.mode + 1); if (e.key === 'ArrowRight' && !t.closest?.('.scroll,.tl')) A.sel(st.sel + 1); if (e.key === 'ArrowLeft' && !t.closest?.('.scroll,.tl')) A.sel(st.sel - 1); });
const fromHash = () => { const i = M.findIndex(m => '#' + m.id === location.hash); if (i >= 0 && i !== st.mode) A.mode(i); }; addEventListener('hashchange', fromHash);

/* put back what was open: a live update first, then this browser's draft */
window.claude?.hot?.snapshot?.(() => ({ lot: st.lot, key: st.key, sel: st.sel, mode: st.mode, chat: st.chat.slice(-20) }));
const start = d => { const okLot = l => l && l.h && l.tie && Array.isArray(l.corners) && l.corners.length; const x = okLot(d?.lot) ? d : LS.get('ldc.draft'); if (okLot(x?.lot)) { st.lot = STORE.tidy(copyOf(x.lot)); st.key = x.key || null; st.sel = Math.min(x.sel || 0, st.lot.corners.length - 1); } if (Array.isArray(d?.chat)) st.chat = d.chat; const m = Number.isInteger(d?.mode) ? d.mode : LS.get('ldc.mode'); if (Number.isInteger(m) && M[m]) st.mode = m; fromHash(); S({}); };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
})();
