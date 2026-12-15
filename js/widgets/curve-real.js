// y² = x³ + 7 over the real numbers. Drag P and Q, watch P + Q (or 2P) being built:
// draw a line, find the third crossing, flip it over the x-axis.
import { h, s, frame, css, seg, btn, reducedMotion } from '../ui/dom.js?v=99d03820';

css('curve-real', `
.cr-svg { width: 100%; height: auto; touch-action: none; user-select: none; background: var(--bg-2); border-radius: var(--r-lg); border: 1px solid var(--border); }
.cr-grid line { stroke: var(--border); stroke-width: 1; }
.cr-axis { stroke: var(--border-2); stroke-width: 1.5; }
.cr-curve { fill: none; stroke: var(--accent); stroke-width: 2.5; stroke-linecap: round; }
.cr-line { stroke: var(--text-2); stroke-width: 1.5; }
.cr-vert { stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 6 5; }
.cr-pt { stroke: var(--surface); stroke-width: 3; transition: r .15s var(--ease); }
.cr-pt.drag { cursor: grab; }
.cr-pt.drag:hover { r: 11; }
.cr-p { fill: var(--info); } .cr-q { fill: var(--good); } .cr-r { fill: var(--muted); } .cr-s { fill: var(--accent-fill); }
.cr-lbl { font: 600 14px var(--sans); paint-order: stroke; stroke: var(--bg-2); stroke-width: 4px; }
@media (max-width: 560px) { .cr-lbl { font-size: 26px; stroke-width: 7px; } }
.cr-lbl.p { fill: var(--info); } .cr-lbl.q { fill: var(--good); } .cr-lbl.r { fill: var(--muted); } .cr-lbl.s { fill: var(--accent); }
.cr-hide { opacity: 0; }
.cr-fade { transition: opacity .2s var(--ease); }
.cr-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
@media (max-width: 600px) { .cr-steps { grid-template-columns: 1fr; } }
.cr-step { padding: 9px 12px; border-radius: var(--r); border: 1px solid var(--border); background: var(--surface-2); font-size: 14px; color: var(--muted); transition: border-color .2s var(--ease), color .2s var(--ease); }
.cr-step b { display: block; color: var(--text-2); font-size: 14px; font-weight: 600; margin-bottom: 2px; }
.cr-step.on { border-color: var(--accent-fill); color: var(--text); }
.cr-step.on b { color: var(--accent); }
.cr-read { font: 14px/1.6 var(--mono); color: var(--muted); margin-top: 10px; }
.cr-read b { color: var(--text); font-weight: 600; }
`);

const W = 640, H = 420;
const X0 = -3, X1 = 6, Y0 = -16, Y1 = 16;
const XMIN = -Math.cbrt(7); // where the curve crosses y = 0
const sx = (x) => ((x - X0) / (X1 - X0)) * W;
const sy = (y) => H - ((y - Y0) / (Y1 - Y0)) * H;
const ix = (px) => X0 + (px / W) * (X1 - X0);
const iy = (py) => Y0 + ((H - py) / H) * (Y1 - Y0);
const yOf = (x) => Math.sqrt(Math.max(0, x * x * x + 7));

export default function curveReal(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Point addition', sub: 'Drag P and Q along the curve', tag: 'Real numbers' });
  let mode = opts.mode || 'add';
  const P = { x: -1.2, s: 1 }, Q = { x: 1.6, s: -1 };

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cr-svg' });
  const grid = s('g', { class: 'cr-grid' });
  for (let x = Math.ceil(X0); x <= X1; x++) grid.append(s('line', { x1: sx(x), y1: 0, x2: sx(x), y2: H }));
  for (let y = Y0; y <= Y1; y += 4) grid.append(s('line', { x1: 0, y1: sy(y), x2: W, y2: sy(y) }));
  svg.append(grid, s('line', { class: 'cr-axis', x1: 0, y1: sy(0), x2: W, y2: sy(0) }), s('line', { class: 'cr-axis', x1: sx(0), y1: 0, x2: sx(0), y2: H }));

  // curve path: lower branch right→left, then upper branch left→right
  let d = '';
  const steps = 400;
  const xs = [];
  for (let i = 0; i <= steps; i++) { const t = i / steps; xs.push(XMIN + (X1 - XMIN) * t * t); }
  const pts = [...xs.slice().reverse().map((x) => [x, -yOf(x)]), ...xs.map((x) => [x, yOf(x)])];
  pts.forEach(([x, y], i) => { d += `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`; });
  const curve = s('path', { class: 'cr-curve', d });
  svg.append(curve);

  const line = s('line', { class: 'cr-line cr-fade' });
  const vert = s('line', { class: 'cr-vert cr-fade' });
  const rPt = s('circle', { class: 'cr-pt cr-r cr-fade', r: 7 });
  const sPt = s('circle', { class: 'cr-pt cr-s cr-fade', r: 9 });
  const pPt = s('circle', { class: 'cr-pt cr-p drag', r: 9 });
  const qPt = s('circle', { class: 'cr-pt cr-q drag', r: 9 });
  const lbl = (c) => s('text', { class: `cr-lbl ${c} cr-fade` });
  const pL = lbl('p'), qL = lbl('q'), rL = lbl('r'), sL = lbl('s');
  svg.append(line, vert, rPt, sPt, pPt, qPt, pL, qL, rL, sL);

  const stepEls = [
    h('div.cr-step', h('b', '1 · Draw a line'), ''),
    h('div.cr-step', h('b', '2 · Third crossing'), 'The line hits the curve once more.'),
    h('div.cr-step', h('b', '3 · Flip it'), 'Mirror over the x-axis: that is the sum.'),
  ];
  const read = h('div.cr-read');
  const modeSeg = seg([['add', 'P + Q'], ['double', 'P + P (double)']], mode, (v) => { mode = v; update(); animate(); });
  body.append(h('div.row', { style: { marginBottom: '12px' } }, modeSeg), svg, h('div.cr-steps', stepEls), read);
  setFoot(btn('Replay animation', () => animate(), { cls: 'btn-primary btn-sm' }), btn('Reset', () => { P.x = -1.2; P.s = 1; Q.x = 1.6; Q.s = -1; update(); animate(); }, { cls: 'btn-sm btn-ghost' }), h('span.grow'), h('span', 'Ethereum uses the same rules, with whole numbers mod a huge prime.'));

  const pos = (pt) => ({ x: pt.x, y: pt.s * yOf(pt.x) });
  let geo = null;

  const compute = () => {
    const a = pos(P), b = pos(Q);
    let m;
    if (mode === 'double') {
      if (Math.abs(a.y) < 1e-6) return { a, inf: true };
      m = (3 * a.x * a.x) / (2 * a.y);
    } else {
      if (Math.abs(a.x - b.x) < 1e-6) return { a, b, inf: true };
      m = (b.y - a.y) / (b.x - a.x);
    }
    const x3 = m * m - a.x - (mode === 'double' ? a.x : b.x);
    const y3 = a.y + m * (x3 - a.x); // third intersection (on the line)
    return { a, b, m, r: { x: x3, y: y3 }, sum: { x: x3, y: -y3 } };
  };

  const place = (c, p) => { c.setAttribute('cx', sx(p.x)); c.setAttribute('cy', sy(p.y)); };
  const placeL = (t, p, text, dx = 12, dy = -12) => { t.setAttribute('x', sx(p.x) + dx); t.setAttribute('y', sy(p.y) + dy); t.textContent = text; };

  const update = () => {
    geo = compute();
    const { a, b } = geo;
    place(pPt, a); placeL(pL, a, 'P');
    qPt.style.display = qL.style.display = mode === 'double' ? 'none' : '';
    if (mode === 'add') { place(qPt, b); placeL(qL, b, 'Q'); }
    stepEls[0].lastChild.textContent = mode === 'double' ? 'Tangent to the curve at P.' : 'Through P and Q.';
    if (geo.inf) {
      [line, vert, rPt, sPt, rL, sL].forEach((e) => e.classList.add('cr-hide'));
      read.innerHTML = 'The line is vertical, so it never meets the curve again. The result is the special <b>point at infinity</b> (the “zero” of point addition).';
      return;
    }
    // line spans across view
    const { m, r, sum } = geo;
    const xa = X0 - 1, xb = X1 + 1;
    line.setAttribute('x1', sx(xa)); line.setAttribute('y1', sy(a.y + m * (xa - a.x)));
    line.setAttribute('x2', sx(xb)); line.setAttribute('y2', sy(a.y + m * (xb - a.x)));
    place(rPt, r); placeL(rL, r, '−(P+Q)'.replace('Q', mode === 'double' ? 'P' : 'Q'), 12, r.y > 0 ? -12 : 22);
    vert.setAttribute('x1', sx(r.x)); vert.setAttribute('y1', sy(r.y)); vert.setAttribute('x2', sx(sum.x)); vert.setAttribute('y2', sy(sum.y));
    place(sPt, sum); placeL(sL, sum, mode === 'double' ? '2P' : 'P + Q', 12, sum.y > 0 ? -12 : 22);
    const off = sum.x > X1 || Math.abs(sum.y) > Y1;
    const f = (n) => n.toFixed(3);
    read.innerHTML = `P = (<b>${f(a.x)}</b>, <b>${f(a.y)}</b>)${mode === 'add' ? ` · Q = (<b>${f(b.x)}</b>, <b>${f(b.y)}</b>)` : ''} · slope m = <b>${f(m)}</b><br>` +
      `${mode === 'double' ? '2P' : 'P + Q'} = (m² − x<sub>P</sub> − x<sub>${mode === 'double' ? 'P' : 'Q'}</sub>, …) = (<b>${f(sum.x)}</b>, <b>${f(sum.y)}</b>)${off ? ' <span style="color:var(--accent)">(off screen: drag closer)</span>' : ''}`;
  };

  let timers = [];
  const show = (els, on) => els.forEach((e) => e.classList.toggle('cr-hide', !on));
  const animate = () => {
    timers.forEach(clearTimeout); timers = [];
    if (!geo || geo.inf) return;
    const fast = reducedMotion();
    show([line, rPt, rL, vert, sPt, sL], fast);
    stepEls.forEach((s) => s.classList.remove('on'));
    if (fast) { stepEls.forEach((s) => s.classList.add('on')); return; }
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    at(100, () => { stepEls[0].classList.add('on'); show([line], true); drawLine(line); });
    at(1000, () => { stepEls[1].classList.add('on'); show([rPt, rL], true); });
    at(1800, () => { stepEls[2].classList.add('on'); show([vert], true); drawLine(vert); });
    at(2500, () => { show([sPt, sL], true); sPt.animate([{ r: 2 }, { r: 9 }], { duration: 220, easing: 'ease-out' }); });
  };
  const drawLine = (ln) => {
    const len = Math.hypot(ln.x2.baseVal.value - ln.x1.baseVal.value, ln.y2.baseVal.value - ln.y1.baseVal.value);
    ln.animate([{ strokeDasharray: `${len}`, strokeDashoffset: `${len}` }, { strokeDasharray: `${len}`, strokeDashoffset: '0' }], { duration: 700, easing: 'ease-out' });
  };

  // dragging
  let dragging = null;
  const toLocal = (e) => {
    const r = svg.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const startDrag = (pt) => (e) => { dragging = pt; svg.setPointerCapture(e.pointerId); e.preventDefault(); };
  pPt.addEventListener('pointerdown', startDrag(P));
  qPt.addEventListener('pointerdown', startDrag(Q));
  svg.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const l = toLocal(e);
    dragging.x = Math.max(XMIN + 0.0005, Math.min(X1 - 0.3, ix(l.x)));
    dragging.s = iy(l.y) >= 0 ? 1 : -1;
    update();
    show([line, rPt, rL, vert, sPt, sL], !geo.inf);
    stepEls.forEach((s) => s.classList.add('on'));
  });
  const end = () => { dragging = null; };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);

  update();
  show([line, rPt, rL, vert, sPt, sL], false);
  const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { animate(); io.disconnect(); } }, { threshold: 0.4 });
  io.observe(svg);
  return () => { timers.forEach(clearTimeout); io.disconnect(); };
}
