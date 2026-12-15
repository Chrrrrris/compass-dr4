'use strict';
// Small canvas plotting library in the user's figure style: Times New Roman, ticks inward on all four sides, minor ticks,
// thick spines, no grid, no titles, frameless legends. Drag = move the view, Shift-drag = zoom into a box, pinch or Cmd/Ctrl-scroll = zoom,
// scroll after clicking the plot = move, +/- buttons, double click = reset.
const FONT = '"Times New Roman", Times, "Nimbus Roman", serif';
const PATH_MAX = 20000;                                             // markers per canvas path (see Plot._pts)
const COL = { blue: '#1E90FF', red: '#CD5C5C', k: '#000000', green: '#E6F2E6', grey: '#C2C6CA', mid: '#83888D' };

// ------------------------------------------------------------------ text with _{sub}, ^{sup}, *italic*
function parseRich(s) {
  const out = []; let it = false, i = 0, buf = ''; const flush = (lv = 0) => { if (buf) out.push({ t: buf, lv, it }); buf = ''; };
  while (i < s.length) {
    const ch = s[i];
    if (ch === '*') { flush(); it = !it; i++; }
    else if ((ch === '_' || ch === '^') && s[i + 1] === '{') { flush(); const j = s.indexOf('}', i); let t = s.slice(i + 2, j), w = it; if (t.startsWith('*') && t.endsWith('*')) { t = t.slice(1, -1); w = true; } out.push({ t, lv: ch === '_' ? -1 : 1, it: w }); i = j + 1; }
    else { buf += ch; i++; }
  }
  flush(); return out;
}
const runFont = (r, size) => `${r.it ? 'italic ' : ''}${r.lv ? size * 0.72 : size}px ${FONT}`;
function richWidth(ctx, s, size) { let w = 0; for (const r of parseRich(s)) { ctx.font = runFont(r, size); w += ctx.measureText(r.t).width; } return w; }
function drawRich(ctx, s, x, y, size, { align = 'center', angle = 0, color = '#000', halo = false } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const w = richWidth(ctx, s, size); let px = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
  for (const r of parseRich(s)) {
    ctx.font = runFont(r, size); const dy = r.lv === 0 ? 0 : r.lv > 0 ? -size * 0.36 : size * 0.2;
    if (halo) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round'; ctx.strokeText(r.t, px, dy); }
    ctx.fillStyle = color; ctx.fillText(r.t, px, dy); px += ctx.measureText(r.t).width;
  }
  ctx.restore();
}

// ------------------------------------------------------------------ ticks
function niceStep(span, n) { const raw = span / Math.max(n, 1), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
function linTicks(a, b, n) {
  const lo = Math.min(a, b), hi = Math.max(a, b), st = niceStep(hi - lo, n), maj = [], min = [], lead = Math.round(st / Math.pow(10, Math.floor(Math.log10(st) + 1e-9))), k = lead === 2 ? 4 : 5;
  for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) maj.push(Math.abs(v) < st * 1e-9 ? 0 : v);
  for (let v = Math.ceil(lo / (st / k) - 1e-9) * st / k; v <= hi + st * 1e-9; v += st / k) min.push(v);
  const dec = Math.max(0, -Math.floor(Math.log10(st) + 1e-9)); return { maj, min, lab: v => fixed(v, dec) };
}
const fixed = (v, d) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
function logLabel(v) { const e = Math.log10(v), r = Math.round(e); if (Math.abs(e - r) < 1e-6) return r >= -2 && r <= 3 ? String(Number(Math.pow(10, r).toPrecision(3))) : `10^{${r < 0 ? '−' : ''}${Math.abs(r)}}`; return String(Number(v.toPrecision(2))); }
function logTicks(a, b) {            // a, b are log10 values
  const lo = Math.min(a, b), hi = Math.max(a, b), maj = [], min = [], dec = hi - lo, e0 = Math.floor(lo), e1 = Math.ceil(hi);
  if (dec < 0.35) { const t = linTicks(Math.pow(10, lo), Math.pow(10, hi), 4); return { maj: t.maj.filter(v => v > 0).map(Math.log10), min: t.min.filter(v => v > 0).map(Math.log10), lab: v => t.lab(Math.pow(10, v)) }; }
  for (let e = e0; e <= e1; e++) for (let m = 1; m < 10; m++) {
    const v = e + Math.log10(m); if (v < lo - 1e-9 || v > hi + 1e-9) continue;
    const isM = m === 1 || (dec < 1.5 && (m === 2 || m === 5)); (isM ? maj : min).push(v);
  }
  return { maj: dec > 8 ? maj.filter(v => Math.round(v) % 2 === 0) : maj, min, lab: v => logLabel(Math.pow(10, v)) };
}

// ------------------------------------------------------------------ markers
function marker(ctx, shape, x, y, r) {
  switch (shape) {
    case 'square': ctx.rect(x - r, y - r, 2 * r, 2 * r); break;
    case 'diamond': ctx.moveTo(x, y - 1.3 * r); ctx.lineTo(x + 1.3 * r, y); ctx.lineTo(x, y + 1.3 * r); ctx.lineTo(x - 1.3 * r, y); ctx.closePath(); break;
    case 'up': ctx.moveTo(x, y - 1.25 * r); ctx.lineTo(x + 1.15 * r, y + 0.9 * r); ctx.lineTo(x - 1.15 * r, y + 0.9 * r); ctx.closePath(); break;
    case 'down': ctx.moveTo(x, y + 1.25 * r); ctx.lineTo(x + 1.15 * r, y - 0.9 * r); ctx.lineTo(x - 1.15 * r, y - 0.9 * r); ctx.closePath(); break;
    case 'plus': ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); break;
    case 'x': ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x - r, y + r); ctx.lineTo(x + r, y - r); break;
    case 'star': for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 0.45 * r : r, u = x + q * Math.cos(a), v = y + q * Math.sin(a); k ? ctx.lineTo(u, v) : ctx.moveTo(u, v); } ctx.closePath(); break;
    default: ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
  }
}

// ------------------------------------------------------------------ marginal histograms (spec.marg): stars per bin along each axis
// Counts the points of the visible layers marked `marg` that fall inside the current view, in equal bins of the plotted
// (log or linear) coordinate. v = view [x left, x right, y bottom, y top] in transformed units (reversed axes allowed).
function margHist(layers, v, lx, ly, nx, ny) {
  const x0 = Math.min(v[0], v[1]), x1 = Math.max(v[0], v[1]), y0 = Math.min(v[2], v[3]), y1 = Math.max(v[2], v[3]);
  const hx = new Array(nx).fill(0), hy = new Array(ny).fill(0); let n = 0;
  for (const l of layers) {
    if (!l.marg || l.hidden || l.type !== 'pts') continue;
    for (let i = 0; i < l.x.length; i++) {
      if (l.mask && !l.mask[i]) continue; let a = l.x[i], b = l.y[i]; if (a == null || b == null) continue; if (lx) a = Math.log10(a); if (ly) b = Math.log10(b);
      if (!(a >= x0 && a <= x1 && b >= y0 && b <= y1)) continue;                       // outside the view, NaN, or <= 0 on a log axis
      hx[Math.min(nx - 1, Math.floor((a - x0) / (x1 - x0) * nx))]++; hy[Math.min(ny - 1, Math.floor((b - y0) / (y1 - y0) * ny))]++; n++;
    }
  }
  return { x: hx, y: hy, n, x0, x1, y0, y1 };
}
const MARG_GAP = 5, MARG_FILL = 'rgba(30,144,255,.35)';

class Plot {
  constructor(host, spec) {
    this.spec = Object.assign({ fs: 14, lab: 17, pad: {} }, spec); this.host = host; host.classList.add('plot');
    host.innerHTML = '<canvas></canvas><div class="legend"></div><div class="tip"></div><div class="tools"><button title="Zoom in">+</button><button title="Zoom out">−</button><button title="Reset (double click)">⌂</button><button title="Save as PNG">PNG</button></div>';
    this.cv = host.querySelector('canvas'); this.ctx = this.cv.getContext('2d'); this.tip = host.querySelector('.tip'); this.leg = host.querySelector('.legend'); this.cache = document.createElement('canvas');
    const b = host.querySelectorAll('.tools button'); b[0].onclick = () => this.zoomBy(1 / 1.5); b[1].onclick = () => this.zoomBy(1.5); b[2].onclick = () => { this.home(); this.draw(); }; b[3].onclick = () => this.png();
    this.layers = []; this.view = null; this.hits = []; this.visible = true; this.dirty = true; this._bind();
    this.ro = new ResizeObserver(() => { this.resize(); this.draw(); }); this.ro.observe(host);
  }
  // ---- scales: view = [x left, x right, y bottom, y top] in transformed units
  fx(v) { return this.spec.x.log ? Math.log10(v) : v; } fy(v) { return this.spec.y.log ? Math.log10(v) : v; }
  px(v) { return this.L + (this.fx(v) - this.view[0]) / (this.view[1] - this.view[0]) * this.W; }
  py(v) { return this.T + this.H - (this.fy(v) - this.view[2]) / (this.view[3] - this.view[2]) * this.H; }
  home() {
    const f = (ax, g) => { let [a, b] = typeof ax.range === 'function' ? ax.range() : ax.range; a = g(a); b = g(b); return ax.rev ? [b, a] : [a, b]; };
    this.view = [...f(this.spec.x, v => this.fx(v)), ...f(this.spec.y, v => this.fy(v))]; if (this.spec.equal) this._equal();
  }
  _equal() { const sx = Math.abs(this.view[1] - this.view[0]) / this.W, sy = Math.abs(this.view[3] - this.view[2]) / this.H, s = Math.max(sx, sy), g = (i, n) => { const m = (this.view[i] + this.view[i + 1]) / 2, h = s * n / 2 * Math.sign(this.view[i + 1] - this.view[i]); this.view[i] = m - h; this.view[i + 1] = m + h; }; g(0, this.W); g(2, this.H); }
  resize() {
    const r = this.host.getBoundingClientRect(), d = window.devicePixelRatio || 1, w = Math.max(60, Math.round(r.width)), h = Math.max(50, Math.round(r.height)); if (w === this.w && h === this.h && d === this.d) return;
    this.w = w; this.h = h; this.d = d; for (const c of [this.cv, this.cache]) { c.width = w * d; c.height = h * d; } this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    this._geom(); this._place();
  }
  _geom() {
    const s = this.spec, p = s.pad; this.MT = s.marg ? Math.round(Math.min(64, Math.max(40, 0.15 * this.h))) : 0; this.MR = s.marg ? Math.round(Math.min(64, Math.max(40, 0.12 * this.w))) : 0;
    this.L = p.l ?? 60; this.R = (p.r ?? (s.cbar ? 66 : 14)) + (this.MR && this.MR + MARG_GAP); this.T = (this._t ?? p.t ?? 12) + (this.MT && this.MT + MARG_GAP); this.B = p.b ?? 48;
    this.W = this.w - this.L - this.R; this.H = this.h - this.T - this.B; if (s.equal && this.view) this._equal();
  }
  setLayers(l) { const hid = new Set(this.layers.filter(q => q.hidden).map(q => q.name)); this.layers = l; for (const q of l) if (q.name && hid.has(q.name)) q.hidden = true; else if (q.name && q.off && !this._known?.has(q.name)) q.hidden = true; this._known = new Set(l.map(q => q.name)); this._legend(); this.draw(); }
  _legend() {
    const it = this.layers.filter(l => l.name && l.legend !== false); this.leg.className = 'legend ' + (this.spec.legendPos === 'out' ? 'out' : ''); this.leg.innerHTML = ''; this._place();
    for (const l of it) {
      const e = document.createElement('div'); e.className = 'li' + (l.hidden ? ' off' : ''); const c = document.createElement('canvas'), d = 2; c.width = 26 * d; c.height = 14 * d; c.style.width = '26px'; c.style.height = '14px'; const x = c.getContext('2d'); x.scale(d, d);
      if (l.type === 'line' || l.type === 'h' || l.type === 'v') { x.strokeStyle = l.color || '#000'; x.lineWidth = Math.min(l.width || 2, 2.6); x.setLineDash(l.dash || []); x.beginPath(); x.moveTo(1, 7); x.lineTo(25, 7); x.stroke(); }
      else if (l.type === 'band' || l.type === 'rects') { x.fillStyle = l.color || COL.green; x.fillRect(1, 2, 24, 10); if (l.edge) { x.strokeStyle = l.edge; x.strokeRect(1, 2, 24, 10); } }
      else { x.beginPath(); marker(x, l.shape, 13, 7, Math.min(l.size || 4, 5)); const f = l.legendFill || (l.lut ? l.lut[Math.floor(l.lut.length * 0.62)] : l.fill); if (f && f !== 'none') { x.fillStyle = f; x.fill(); } if (l.stroke || !f || f === 'none') { x.strokeStyle = l.stroke || l.fill || '#000'; x.lineWidth = l.lw || 1; x.stroke(); } if (l.err) { x.beginPath(); x.strokeStyle = l.stroke || l.fill; x.moveTo(13, 0); x.lineTo(13, 14); x.stroke(); } }
      const t = document.createElement('span'); t.innerHTML = htmlRich(l.name); e.append(c, t); e.onclick = () => { l.hidden = !l.hidden; e.classList.toggle('off', l.hidden); this.draw(); }; this.leg.append(e);
    }
    this._place();
  }
  _place() { const p = this.spec.legendPos || 'tr', st = this.leg.style; st.left = st.right = st.top = st.bottom = ''; if (this.L === undefined) return; if (p === 'out') { st.left = this.L + 'px'; st.right = '6px'; st.top = '1px'; const t = Math.max(this.spec.pad.t ?? 12, this.leg.offsetHeight + 6); if (this.leg.children.length && this._t !== t) { this._t = t; this._geom(); this.draw(); } return; } p[0] === 't' ? st.top = this.T + 9 + 'px' : st.bottom = this.B + 9 + 'px'; p[1] === 'l' ? st.left = this.L + 11 + 'px' : st.right = this.R + 11 + 'px'; }
  draw() { this.dirty = true; if (!this.visible || this._raf) return; const go = () => { if (!this._raf) return; cancelAnimationFrame(this._raf); clearTimeout(this._to); this._raf = 0; if (this.visible) this._draw(); }; this._raf = requestAnimationFrame(go); this._to = setTimeout(go, 150); }      // the timer draws pages that are not on screen
  _draw() { if (!this.w) this.resize(); if (!this.view) this.home(); this.dirty = false; this.hits = []; const c = this.cache.getContext('2d'); c.setTransform(this.d, 0, 0, this.d, 0, 0); this.paint(c); this._overlay(); }
  paint(ctx) {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, this.w, this.h); ctx.save(); ctx.beginPath(); ctx.rect(this.L, this.T, this.W, this.H); ctx.clip();
    for (const l of this.layers) if (!l.hidden) this._layer(ctx, l);
    ctx.restore(); this._axes(ctx); if (this.spec.marg) this._marg(ctx); if (this.spec.cbar) this._cbar(ctx);
    for (const l of this.layers) if (!l.hidden && l.type === 'ann') drawRich(ctx, l.s, this.L + l.fx * this.W, this.T + l.fy * this.H, l.size || 15, { align: l.align || 'left', color: l.color || '#000', halo: l.halo });
    if (this.spec.letter) { const r = (this.spec.legendPos || 'tr') === 'tl' || this.spec.letterRight; drawRich(ctx, `(${this.spec.letter})`, r ? this.L + this.W - 10 : this.L + 10, this.T + 22, 16, { align: r ? 'right' : 'left', halo: true }); }
  }
  _layer(ctx, l) {
    const P = v => this.px(v), Q = v => this.py(v); ctx.globalAlpha = l.alpha ?? 1;
    if (l.type === 'fn') l.fn(ctx, this);
    else if (l.type === 'line') {
      ctx.strokeStyle = l.color || '#000'; ctx.lineWidth = l.width || 2.2; ctx.setLineDash(l.dash || []); ctx.lineJoin = 'round'; ctx.beginPath(); let on = false;
      for (let i = 0; i < l.x.length; i++) { const x = P(l.x[i]), y = Q(l.y[i]); if (!isFinite(x) || !isFinite(y) || (l.brk && i && Math.abs(l.x[i] - l.x[i - 1]) > l.brk)) { on = false; if (!isFinite(x) || !isFinite(y)) continue; } on ? ctx.lineTo(x, y) : ctx.moveTo(x, y); on = true; }
      ctx.stroke(); ctx.setLineDash([]);
    } else if (l.type === 'band') {
      ctx.fillStyle = l.color || COL.green; ctx.beginPath(); const n = l.x.length; for (let i = 0; i < n; i++) { const x = P(l.x[i]), y = Q(l.hi[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } for (let i = n - 1; i >= 0; i--) ctx.lineTo(P(l.x[i]), Q(l.lo[i])); ctx.closePath(); ctx.fill(); if (l.edge) { ctx.strokeStyle = l.edge; ctx.lineWidth = 1; ctx.stroke(); }
    } else if (l.type === 'rects') { ctx.fillStyle = l.color || COL.green; for (const r of l.r) { const x0 = P(r[0]), x1 = P(r[1]), y0 = Q(r[2]), y1 = Q(r[3]); ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 0.6, Math.abs(y1 - y0) + 0.6); } }
    else if (l.type === 'h' || l.type === 'v') { ctx.strokeStyle = l.color || '#000'; ctx.lineWidth = l.width || 1.4; ctx.setLineDash(l.dash || [6, 4]); for (const v of l.at) { ctx.beginPath(); if (l.type === 'h') { const y = Q(v); ctx.moveTo(this.L, y); ctx.lineTo(this.L + this.W, y); } else { const x = P(v); ctx.moveTo(x, this.T); ctx.lineTo(x, this.T + this.H); } ctx.stroke(); } ctx.setLineDash([]); }
    else if (l.type === 'seg') { ctx.strokeStyle = l.color || '#000'; ctx.lineWidth = l.width || 1.2; ctx.beginPath(); for (let i = 0; i < l.x0.length; i++) { const a = P(l.x0[i]), b = Q(l.y0[i]), c = P(l.x1[i]), d = Q(l.y1[i]); if (isFinite(a + b + c + d)) { ctx.moveTo(a, b); ctx.lineTo(c, d); } } ctx.stroke(); }
    else if (l.type === 'text') { for (const t of l.t) { const x = P(t.x) + (t.dx || 0), y = Q(t.y) + (t.dy || 0); if (x < this.L - 40 || x > this.L + this.W + 40 || y < this.T - 20 || y > this.T + this.H + 20) continue; drawRich(ctx, t.s, x, y, t.size || 13, { align: t.align || 'center', color: t.color || '#000', angle: t.angle || 0, halo: t.halo !== false }); } }
    else if (l.type === 'hist') { for (let i = 0; i < l.y.length; i++) { if (!(l.y[i] > 0)) continue; const x0 = P(l.e[i]), x1 = P(l.e[i + 1]), y = Q(l.y[i]), y0 = this.T + this.H; if (l.fill && l.fill !== 'none') { ctx.fillStyle = l.fill; ctx.fillRect(x0, y, x1 - x0, y0 - y); } ctx.strokeStyle = l.stroke || '#000'; ctx.lineWidth = l.lw || 1.6; ctx.strokeRect(x0, y, x1 - x0, y0 - y + 3); } }
    else if (l.type === 'pts') this._pts(ctx, l);
    ctx.globalAlpha = 1;
  }
  _pts(ctx, l) {
    const n = l.x.length, v = this.view, lx = this.spec.x.log, ly = this.spec.y.log, kx = this.W / (v[1] - v[0]), ky = this.H / (v[3] - v[2]), L0 = this.L, B0 = this.T + this.H, r = l.size || 3.4, m = 12, nb = l.lut ? l.lut.length : 0, buckets = l.lut ? Array.from({ length: nb + 1 }, () => []) : [[]];
    for (let i = 0; i < n; i++) {
      if (l.mask && !l.mask[i]) continue; let a = l.x[i], b = l.y[i]; if (a == null || b == null) continue; if (lx) a = Math.log10(a); if (ly) b = Math.log10(b);
      const x = L0 + (a - v[0]) * kx, y = B0 - (b - v[2]) * ky; if (!(x > L0 - m && x < L0 + this.W + m && y > this.T - m && y < B0 + m)) continue;
      buckets[l.lut ? (l.bin[i] < 0 ? 0 : l.bin[i] + 1) : 0].push(x, y, i); if (l.pick && x >= L0 && x <= L0 + this.W && y >= this.T && y <= B0) this.hits.push(x, y, l.idx ? l.idx[i] : i, l);
    }
    if (l.ey || l.ex || l.eyb || l.exb) {
      ctx.strokeStyle = l.errColor || l.stroke || l.fill; ctx.lineWidth = l.errLw || 1.1; ctx.beginPath(); const cap = l.cap ?? 2.5; let np = 0;
      for (const bk of buckets) for (let q = 0; q < bk.length; q += 3) {
        if (++np % PATH_MAX === 0) { ctx.stroke(); ctx.beginPath(); }
        const x = bk[q], y = bk[q + 1], i = bk[q + 2];
        if (l.ey || l.eyb) { const lo = l.eyb ? l.eyb[0][i] : l.y[i] - l.ey[i], hi = l.eyb ? l.eyb[1][i] : l.y[i] + l.ey[i], y0 = this.py(ly ? Math.max(lo, 1e-9) : lo), y1 = this.py(hi); if (isFinite(y0 + y1)) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.moveTo(x - cap, y0); ctx.lineTo(x + cap, y0); ctx.moveTo(x - cap, y1); ctx.lineTo(x + cap, y1); } }
        if (l.ex || l.exb) { const lo = l.exb ? l.exb[0][i] : l.x[i] - l.ex[i], hi = l.exb ? l.exb[1][i] : l.x[i] + l.ex[i], x0 = this.px(lx ? Math.max(lo, 1e-9) : lo), x1 = this.px(hi); if (isFinite(x0 + x1)) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.moveTo(x0, y - cap); ctx.lineTo(x0, y + cap); ctx.moveTo(x1, y - cap); ctx.lineTo(x1, y + cap); } }
      } ctx.stroke();
    }
    // One path per PATH_MAX markers: Chrome silently drops a path of about 200,000 markers, and everything drawn after it (11 Dec 2026)
    buckets.forEach((bk, k) => {
      const open = l.lut && k === 0, line = l.shape === 'x' || l.shape === 'plus';
      for (let q0 = 0; q0 < bk.length; q0 += 3 * PATH_MAX) {
        ctx.beginPath(); for (let q = q0; q < Math.min(bk.length, q0 + 3 * PATH_MAX); q += 3) marker(ctx, l.shape, bk[q], bk[q + 1], l.sizes ? l.sizes[bk[q + 2]] : r);
        if (!open && !line && l.fill !== 'none') { ctx.fillStyle = l.lut ? l.lut[k - 1] : l.fill; ctx.fill(); }
        if (open) { ctx.strokeStyle = '#222'; ctx.lineWidth = 1.3; ctx.stroke(); } else if (l.stroke || line) { ctx.strokeStyle = l.stroke || l.fill; ctx.lineWidth = l.lw || 0.6; ctx.stroke(); }
      }
    });
  }
  _axes(ctx) {
    const s = this.spec, { L, T, W, H } = this, v = this.view; if (s.noFrame) return; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.7; ctx.strokeRect(L, T, W, H); if (s.frameOnly) return;
    const tick = (ax, a, b, len, horiz) => {
      const t = ax.ticks ? ax.ticks(a, b, len) : ax.log ? logTicks(a, b) : linTicks(a, b, Math.max(2, Math.floor(len / (horiz ? 74 : len < 170 ? 30 : 46)))), M = 8, m = 4.5, pos = u => horiz ? L + (u - a) / (b - a) * W : T + H - (u - a) / (b - a) * H;
      ctx.lineWidth = 1.1; ctx.beginPath(); for (const u of t.min) { const p = pos(u); if (horiz) { if (p < L - .5 || p > L + W + .5) continue; ctx.moveTo(p, T + H); ctx.lineTo(p, T + H - m); ctx.moveTo(p, T); ctx.lineTo(p, T + m); } else { if (p < T - .5 || p > T + H + .5) continue; ctx.moveTo(L, p); ctx.lineTo(L + m, p); ctx.moveTo(L + W, p); ctx.lineTo(L + W - m, p); } } ctx.stroke();
      ctx.lineWidth = 1.5; ctx.beginPath(); for (const u of t.maj) { const p = pos(u); if (horiz) { if (p < L - .5 || p > L + W + .5) continue; ctx.moveTo(p, T + H); ctx.lineTo(p, T + H - M); ctx.moveTo(p, T); ctx.lineTo(p, T + M); } else { if (p < T - .5 || p > T + H + .5) continue; ctx.moveTo(L, p); ctx.lineTo(L + M, p); ctx.moveTo(L + W, p); ctx.lineTo(L + W - M, p); } } ctx.stroke();
      let last = -1e9; for (const u of t.maj.slice().sort((q, w) => pos(q) - pos(w))) { const p = pos(u), lab = t.lab(u); if (horiz) { if (p < L - 1 || p > L + W + 1) continue; const w = richWidth(ctx, lab, s.fs); if (p - w / 2 < last + 4 || (ax.noLab)) continue; drawRich(ctx, lab, p, T + H + s.fs + 5, s.fs); last = p + w / 2; } else { if (p < T - 1 || p > T + H + 1 || ax.noLab) continue; drawRich(ctx, lab, L - 7, p + s.fs * 0.33, s.fs, { align: 'right' }); } }
    };
    tick(s.x, v[0], v[1], W, true); tick(s.y, v[2], v[3], H, false);
    if (s.x.label) drawRich(ctx, s.x.label, L + W / 2, T + H + this.B - 8, s.lab); if (s.y.label) drawRich(ctx, s.y.label, 17, T + H / 2, s.lab, { angle: -Math.PI / 2 });
  }
  _cbar(ctx) {
    const c = typeof this.spec.cbar === 'function' ? this.spec.cbar() : this.spec.cbar; if (!c) return; const x = this.L + this.W + (this.MR && this.MR + MARG_GAP) + 9, w = 10, n = c.lut.length, { T, H } = this; for (let i = 0; i < n; i++) { ctx.fillStyle = c.lut[i]; ctx.fillRect(x, T + H - (i + 1) / n * H, w, H / n + 1); }
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1.1; ctx.strokeRect(x, T, w, H); const g = c.lin ? v => v : Math.log10, a = g(c.min), b = g(c.max);      // lin: a linear colour scale
    const lab = c.lin ? v => fixed(v, Math.max(0, Math.min(6, -Math.floor(Math.log10(Math.abs(c.ticks[1] - c.ticks[0]) || 1) + 1e-9)))) : logLabel;
    for (const v of c.ticks) { const u = (g(v) - a) / (b - a); if (u < -0.001 || u > 1.001) continue; const y = T + H - u * H; ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w - 4, y); ctx.stroke(); drawRich(ctx, lab(v), x + w + 3, y + 4, 12, { align: 'left' }); }
    drawRich(ctx, c.label, this.w - 6, T + H / 2, 14, { angle: -Math.PI / 2 });
  }
  _tickset(ax, a, b, len, horiz) { return ax.ticks ? ax.ticks(a, b, len) : ax.log ? logTicks(a, b) : linTicks(a, b, Math.max(2, Math.floor(len / (horiz ? 74 : len < 170 ? 30 : 46)))); }
  // top: stars per bin of x; right: stars per bin of y. Bins follow the current view, so they re-bin on zoom and pan.
  _marg(ctx) {
    const s = this.spec, v = this.view, { L, T, W, H, MT, MR } = this, fs = 11;
    const h = this.margH = margHist(this.layers, v, s.x.log, s.y.log, Math.max(10, Math.min(60, Math.round(W / 9))), Math.max(10, Math.min(60, Math.round(H / 9))));
    const top = { x: L, y: T - MARG_GAP - MT, w: W, h: MT }, right = { x: L + W + MARG_GAP, y: T, w: MR, h: H }; this._mbox = { top, right };
    const X = u => L + (u - v[0]) / (v[1] - v[0]) * W, Y = u => T + H - (u - v[2]) / (v[3] - v[2]) * H;
    const compact = c => c >= 1000 ? `${Number((c / 1000).toPrecision(3))}k` : String(c);
    const one = (counts, lo, hi, box, horiz) => {
      const n = counts.length, du = (hi - lo) / n, cmax = Math.max(1, ...counts) * 1.08, depth = horiz ? box.h : box.w;
      ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip(); ctx.beginPath();
      for (let k = 0; k < n; k++) {
        if (!counts[k]) continue; const d = counts[k] / cmax * depth;
        if (horiz) { const a = X(lo + k * du), b = X(lo + (k + 1) * du); ctx.rect(Math.min(a, b), box.y + box.h - d, Math.abs(b - a), d); }
        else { const a = Y(lo + k * du), b = Y(lo + (k + 1) * du); ctx.rect(box.x, Math.min(a, b), d, Math.abs(b - a)); }
      }
      ctx.fillStyle = MARG_FILL; ctx.fill(); ctx.strokeStyle = COL.blue; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1.4; ctx.strokeRect(box.x, box.y, box.w, box.h);
      const tk = (pos, len, along) => {                                  // inward ticks on both edges of one direction
        if (along) { if (pos < box.x - .5 || pos > box.x + box.w + .5) return; ctx.moveTo(pos, box.y + box.h); ctx.lineTo(pos, box.y + box.h - len); ctx.moveTo(pos, box.y); ctx.lineTo(pos, box.y + len); }
        else { if (pos < box.y - .5 || pos > box.y + box.h + .5) return; ctx.moveTo(box.x, pos); ctx.lineTo(box.x + len, pos); ctx.moveTo(box.x + box.w, pos); ctx.lineTo(box.x + box.w - len, pos); }
      };
      const ax = horiz ? s.x : s.y, ts = this._tickset(ax, horiz ? v[0] : v[2], horiz ? v[1] : v[3], horiz ? W : H, horiz);    // the shared axis: same ticks as the scatter plot, no labels
      ctx.lineWidth = 1; ctx.beginPath(); for (const u of ts.min) tk(horiz ? X(u) : Y(u), 3.5, horiz); ctx.stroke();
      ctx.lineWidth = 1.3; ctx.beginPath(); for (const u of ts.maj) tk(horiz ? X(u) : Y(u), 6, horiz); ctx.stroke();
      const ct = linTicks(0, cmax, 2), cpos = c => horiz ? box.y + box.h - c / cmax * box.h : box.x + c / cmax * box.w;     // the count axis
      ctx.lineWidth = 1; ctx.beginPath(); for (const c of ct.min) tk(cpos(c), 3.5, !horiz); ctx.stroke();
      ctx.lineWidth = 1.3; ctx.beginPath(); for (const c of ct.maj) tk(cpos(c), 6, !horiz); ctx.stroke();
      if (!h.n) return; let last = L + W + 12;                          // right panel: keep clear of the scatter plot's last x label
      for (const c of ct.maj) {
        if (!(c > 0) || Math.abs(c - Math.round(c)) > 1e-9 || c > cmax) continue; const lab = compact(Math.round(c)), q = cpos(c);
        if (horiz) drawRich(ctx, lab, L - 6, q + fs * 0.33, fs, { align: 'right' });
        else { const w = richWidth(ctx, lab, fs); if (q - w / 2 < last + 3) continue; drawRich(ctx, lab, q, T + H + s.fs + 5, fs); last = q + w / 2; }
      }
      if (horiz) drawRich(ctx, 'Stars', 17, box.y + box.h / 2, 13, { angle: -Math.PI / 2 }); else drawRich(ctx, 'Stars', box.x + box.w / 2, T + H + this.B - 8, 13);
    };
    one(h.x, h.x0, h.x1, top, true); one(h.y, h.y0, h.y1, right, false);
  }
  _margTip(p) {                                                          // hover over a bar: its count and range
    const m = this._mbox, h = this.margH; if (!this.spec.marg || !m || !h) return false;
    const inside = b => p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h, horiz = inside(m.top); if (!horiz && !inside(m.right)) return false;
    const [ux, uy] = this._inv(p[0], p[1]), u = horiz ? ux : uy, lo = horiz ? h.x0 : h.y0, hi = horiz ? h.x1 : h.y1, c = horiz ? h.x : h.y, n = c.length;
    const k = Math.min(n - 1, Math.max(0, Math.floor((u - lo) / (hi - lo) * n))), ax = horiz ? this.spec.x : this.spec.y, back = q => ax.log ? Math.pow(10, q) : q;
    const a = back(lo + k * (hi - lo) / n), b = back(lo + (k + 1) * (hi - lo) / n), fmt = q => Number(q.toPrecision(3)).toLocaleString();
    this._showTip(`<b>${c[k].toLocaleString()}</b> of ${h.n.toLocaleString()} stars in view<br>${ax.label ? htmlRich(ax.label) + ': ' : ''}${fmt(Math.min(a, b))} to ${fmt(Math.max(a, b))}`, p);
    return true;
  }
  _overlay() {
    const c = this.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.cache, 0, 0); c.setTransform(this.d, 0, 0, this.d, 0, 0);
    if (this.box) { c.strokeStyle = '#000'; c.setLineDash([5, 4]); c.lineWidth = 1; c.fillStyle = 'rgba(30,144,255,.10)'; const b = this.box; c.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); c.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); c.setLineDash([]); }
    if (this.hov) { c.strokeStyle = '#000'; c.lineWidth = 1.6; c.beginPath(); c.arc(this.hov.x, this.hov.y, 7, 0, 6.3); c.stroke(); }
  }
  _near(x, y) { let best = 100, r = null; const h = this.hits; for (let i = 0; i < h.length; i += 4) { const d = (h[i] - x) ** 2 + (h[i + 1] - y) ** 2, p = h[i + 3].prio || 0; if (d < best - p * 0 && (d < best)) { best = d; r = { x: h[i], y: h[i + 1], idx: h[i + 2], layer: h[i + 3] }; } } return r; }
  zoomBy(k, x, y) { if (!this.view) return; const [ux, uy] = this._inv(x ?? this.L + this.W / 2, y ?? this.T + this.H / 2), v = this.view; v[0] = ux + (v[0] - ux) * k; v[1] = ux + (v[1] - ux) * k; v[2] = uy + (v[2] - uy) * k; v[3] = uy + (v[3] - uy) * k; this.draw(); }
  _inv(x, y) { return [this.view[0] + (x - this.L) / this.W * (this.view[1] - this.view[0]), this.view[2] + (this.T + this.H - y) / this.H * (this.view[3] - this.view[2])]; }
  _bind() {
    const cv = this.cv, at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let st = null;
    cv.addEventListener('pointerdown', e => { if (e.button > 1) return; this.host.classList.add('armed'); const p = at(e); st = { p, v: this.view && this.view.slice(), pan: !e.shiftKey, drag: false }; cv.setPointerCapture(e.pointerId); this._tip(null); });
    cv.addEventListener('pointermove', e => {
      const p = at(e);
      if (st) { const dx = p[0] - st.p[0], dy = p[1] - st.p[1]; if (!st.drag && Math.hypot(dx, dy) < 5) return; st.drag = true; if (this.spec.noZoom) return; cv.style.cursor = st.pan ? 'grabbing' : 'crosshair';
        if (st.pan) { const v = st.v, sx = (v[1] - v[0]) / this.W, sy = (v[3] - v[2]) / this.H; this.view = [v[0] - dx * sx, v[1] - dx * sx, v[2] + dy * sy, v[3] + dy * sy]; this.draw(); }
        else { const cl = (a, lo, hi) => Math.max(lo, Math.min(hi, a)); this.box = [cl(Math.min(p[0], st.p[0]), this.L, this.L + this.W), cl(Math.min(p[1], st.p[1]), this.T, this.T + this.H), cl(Math.max(p[0], st.p[0]), this.L, this.L + this.W), cl(Math.max(p[1], st.p[1]), this.T, this.T + this.H)]; this._overlay(); } return; }
      const onBar = this._margTip(p), h = onBar ? null : this._near(p[0], p[1]); if ((h && h.idx) !== (this.hov && this.hov.idx) || (!h) !== (!this.hov)) { this.hov = h; this._overlay(); } cv.style.cursor = h ? 'pointer' : 'grab'; if (!onBar) this._tip(h, p);
    });
    const end = e => { if (!st) return; const s = st; st = null; if (s.drag && this.box && !s.pan) { const b = this.box; this.box = null; if (b[2] - b[0] > 6 && b[3] - b[1] > 6) { const [x0, y0] = this._inv(b[0], b[3]), [x1, y1] = this._inv(b[2], b[1]); this.view = [x0, x1, y0, y1]; if (this.spec.equal) this._equal(); } this.draw(); } else if (!s.drag) { const h = this._near(s.p[0], s.p[1]); if (h && this.spec.onPick) this.spec.onPick(h.idx, h.layer); else if (this.spec.onClick) this.spec.onClick(s.p[0], s.p[1], this); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', () => { st = null; this.box = null; }); cv.addEventListener('pointerleave', () => { this.host.classList.remove('armed'); if (!st && this.hov) { this.hov = null; this._overlay(); } this._tip(null); });
    cv.addEventListener('dblclick', () => { if (this.spec.noZoom) return; this.home(); this.draw(); });
    cv.addEventListener('wheel', e => {                      // pinch or Cmd/Ctrl/Alt-scroll zooms; plain scroll moves the view once the plot has been clicked
      if (this.spec.noZoom || !this.view) return; const zoom = e.ctrlKey || e.metaKey || e.altKey; if (!zoom && !this.spec.wheel && !this.host.classList.contains('armed')) return; e.preventDefault(); const p = at(e), v = this.view;
      if (zoom) { const k = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022 * (e.ctrlKey ? 3 : 1)), [ux, uy] = this._inv(p[0], p[1]), onX = p[1] > this.T + this.H && !this.spec.equal, onY = p[0] < this.L && !this.spec.equal; if (!onY) { v[0] = ux + (v[0] - ux) * k; v[1] = ux + (v[1] - ux) * k; } if (!onX) { v[2] = uy + (v[2] - uy) * k; v[3] = uy + (v[3] - uy) * k; } }
      else { const f = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.H : 1, sx = (v[1] - v[0]) / this.W, sy = (v[3] - v[2]) / this.H, dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * f, dy = (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * f; v[0] += dx * sx; v[1] += dx * sx; v[2] -= dy * sy; v[3] -= dy * sy; }
      this.draw(); }, { passive: false });
  }
  _tip(h, p) { if (!h || !this.spec.tip) { this.tip.style.display = 'none'; return; } const s = this.spec.tip(h.idx, h.layer); if (!s) { this.tip.style.display = 'none'; return; } this._showTip(s, p); }
  _showTip(s, p) { this.tip.innerHTML = s; this.tip.style.display = 'block'; const w = this.tip.offsetWidth, hh = this.tip.offsetHeight; let x = p[0] + 14, y = p[1] + 14; if (x + w > this.w - 4) x = p[0] - w - 12; if (y + hh > this.h - 4) y = p[1] - hh - 10; this.tip.style.left = Math.max(2, x) + 'px'; this.tip.style.top = Math.max(2, y) + 'px'; }
  png(name) {
    const k = 3, c = document.createElement('canvas'); c.width = this.w * k; c.height = this.h * k; const x = c.getContext('2d'); x.scale(k, k); const h = this.hits; this.hits = []; this.paint(x); this.hits = h; this._pngLegend(x);
    const a = document.createElement('a'); a.download = (name || this.spec.name || 'figure') + '.png'; a.href = c.toDataURL('image/png'); a.click();
  }
  _pngLegend(x) { const r0 = this.host.getBoundingClientRect(); for (const e of this.leg.children) { if (e.classList.contains('off')) continue; const c = e.querySelector('canvas'), t = e.querySelector('span'), rc = c.getBoundingClientRect(), rt = t.getBoundingClientRect(); x.drawImage(c, rc.left - r0.left, rc.top - r0.top, rc.width, rc.height); x.fillStyle = '#000'; x.font = `13px ${FONT}`; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(t.textContent, rt.left - r0.left, rt.top - r0.top + rt.height / 2); } }
}
function htmlRich(s) { return parseRich(s).map(r => { const t = r.t.replace(/&/g, '&amp;').replace(/</g, '&lt;'), u = r.it ? `<i>${t}</i>` : t; return r.lv > 0 ? `<sup>${u}</sup>` : r.lv < 0 ? `<sub>${u}</sub>` : u; }).join(''); }
