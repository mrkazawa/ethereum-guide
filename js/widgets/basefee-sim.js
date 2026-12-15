// Base fee simulator (EIP-1559): choose how full blocks are, watch the base fee follow, see what your transaction pays.
import { h, s, frame, css, btn, legend, fmt, fmtETH, reducedMotion } from '../ui/dom.js?v=99d03820';
import { parseUnits, formatUnits, GWEI } from '../lib/eth.js?v=99d03820';
import { nextBaseFee, effectiveFee } from '../lib/fees.js?v=99d03820';

css('basefee-sim', `
.bf-top { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; align-items: center; }
@media (max-width: 640px) { .bf-top { grid-template-columns: 1fr; } }
.bf-top label { font-size: 15px; color: var(--text); }
.bf-top label b { font-family: var(--mono); }
.bf-top .btn { min-height: 44px; }
.bf-next { margin: 10px 0 2px; font-size: 15px; color: var(--text-2); min-height: 1.5em; }
.bf-next b { font-family: var(--mono); color: var(--text); }
.bf-ch { position: relative; margin-top: 12px; touch-action: pan-y; }
.bf-ch h4 { margin: 0 0 4px; font: 700 14px var(--sans); color: var(--text-2); }
.bf-ch svg { display: block; overflow: visible; }
.bf-ch text { font: 14px var(--sans); fill: var(--muted); font-variant-numeric: tabular-nums; }
.bf-ch .gl { stroke: var(--border); stroke-width: 1; shape-rendering: crispEdges; }
.bf-ch .base { stroke: var(--border-2); stroke-width: 1; shape-rendering: crispEdges; }
.bf-ch .ref { stroke: var(--text-2); stroke-width: 1.5; stroke-dasharray: 6 4; }
.bf-ch .ref-t { fill: var(--text-2); font-weight: 700; }
.bf-ch .tag-t { fill: var(--accent-ink); font-weight: 700; }
.bf-ch .xh { stroke: var(--text-2); stroke-width: 1; stroke-dasharray: 3 3; }
.bf-ch .hit { fill: transparent; cursor: crosshair; }
.bf-ch .bar { transition: opacity .12s; }
.bf-ch svg.hov .bar:not(.on) { opacity: .35; }
.bf-tip { position: fixed; z-index: 90; padding: 8px 10px; border-radius: var(--r-lg); background: var(--surface); border: 1px solid var(--border-2); box-shadow: var(--shadow-lg); font: 14px/1.45 var(--sans); color: var(--text-2); pointer-events: none; white-space: nowrap; }
.bf-tip b { color: var(--text); }
.bf-you { margin-top: 16px; padding: 12px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface-2); display: grid; grid-template-columns: 130px 130px minmax(0, 1fr); gap: 10px 12px; align-items: end; }
@media (max-width: 640px) { .bf-you { grid-template-columns: 1fr 1fr; } .bf-you .bf-res { grid-column: 1 / -1; } }
.bf-you .input { min-height: 44px; }
.bf-res { font-size: 14px; color: var(--text-2); min-height: 66px; }
.bf-res b { color: var(--text); font-family: var(--mono); }
.bf-res .ok { color: var(--good); font-weight: 700; } .bf-res .no { color: var(--bad); font-weight: 700; }
.bf-tot { display: flex; gap: 8px 28px; flex-wrap: wrap; margin-top: 14px; }
.bf-tot div { display: grid; gap: 2px; }
.bf-tot small { font-size: 14px; color: var(--muted); }
.bf-tot b { font: 700 18px/1.2 var(--mono); color: var(--text); }
`);

const LIMIT = 60_000_000n, TARGET = LIMIT / 2n;
const START = GWEI;            // 1 gwei: a round number for the simulation
const SIM_TIP = GWEI / 20n;    // every simulated transaction tips 0.05 gwei
const SLOTS = 30, SEED = 6;
const PT = 12, PB = 26, AX = 64;
const gw = (wei) => { const v = Number(wei) / 1e9; return String(+v.toFixed(v < 10 ? 4 : 2)); };
const nice = (x) => { const p = 10 ** Math.floor(Math.log10(x || 1)), m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
function ticks(lo, hi, n = 4) {
  const st = nice((hi - lo) / n || 1), out = [];
  for (let v = Math.floor(lo / st) * st; v <= hi + st * 0.999; v += st) out.push(+v.toFixed(10));
  return out;
}

export default function basefeeSim(el) {
  const { body, setFoot } = frame(el, { title: 'Base fee', sub: 'Fill the blocks and watch the fee follow', tag: 'Simulation' });
  let blocks, burned, tips, queue = [], timer = 0, width = 640;

  const fill = h('input.range', { type: 'range', min: 0, max: 100, step: 5, value: 50, id: 'bf-fill' });
  const fillV = h('b');
  const nextEl = h('div.bf-next');
  const c1 = h('div.bf-ch', { style: { minHeight: '206px' } }), c2 = h('div.bf-ch', { style: { minHeight: '166px' } });
  const tipEl = h('div.bf-tip', { role: 'status', hidden: true });
  const maxFee = h('input.input', { value: '1.5', inputmode: 'decimal', autocomplete: 'off', id: 'bf-max' });
  const tipIn = h('input.input', { value: '0.1', inputmode: 'decimal', autocomplete: 'off', id: 'bf-tipin' });
  const res = h('div.bf-res', { 'aria-live': 'polite' });
  const burnEl = h('b'), tipsEl = h('b'), countEl = h('b');

  body.append(
    h('div.bf-top',
      h('div', h('label', { for: 'bf-fill' }, 'New blocks are ', fillV, ' full'), fill),
      h('div.row',
        btn('Add block', () => add(1), { cls: 'btn-primary', icon: 'plus' }),
        btn('Add 10', () => add(10)),
        btn('Spike: 5 full blocks', () => add(5, 100), { icon: 'zap' }),
        btn('Reset', () => reset(), { icon: 'reset' }))),
    nextEl,
    c1, legend([['line', 'var(--c1)', 'Base fee per gas (gwei)'], ['dash', 'var(--text-2)', 'Your max fee']]),
    c2, legend([['box', 'var(--c2)', 'Gas used in the block'], ['dash', 'var(--text-2)', 'Gas target, half the limit']]),
    h('div.bf-you',
      h('div.field', h('label', { for: 'bf-max' }, 'Your max fee (gwei)'), maxFee),
      h('div.field', h('label', { for: 'bf-tipin' }, 'Your tip (gwei)'), tipIn),
      res),
    h('div.bf-tot', h('div', h('small', 'Blocks added'), countEl), h('div', h('small', 'Ether burned'), burnEl), h('div', h('small', 'Tips to proposers'), tipsEl)),
    tipEl);
  setFoot(h('span', `Gas limit ${fmt(LIMIT)}, target ${fmt(TARGET)}. Every simulated transaction tips ${gw(SIM_TIP)} gwei.`));

  const next = () => { const b = blocks.at(-1); return nextBaseFee({ baseFee: b.baseFee, gasUsed: b.gasUsed, gasLimit: LIMIT }); };
  const mine = () => { try { return { max: parseUnits(maxFee.value, 9), tip: parseUnits(tipIn.value, 9) }; } catch { return null; } };

  function push(pct, counted) {
    const baseFee = blocks.length ? next() : START;
    const gasUsed = LIMIT * BigInt(pct) / 100n;
    blocks.push({ n: blocks.length + 1, baseFee, gasUsed, pct });
    if (counted) { burned += baseFee * gasUsed; tips += SIM_TIP * gasUsed; }
  }
  function reset() {
    clearInterval(timer); timer = 0; queue = [];
    blocks = []; burned = 0n; tips = 0n; tipEl.hidden = true;
    for (let i = 0; i < SEED; i++) push(50, false);
    fill.value = 50; maxFee.value = '1.5'; tipIn.value = '0.1';
    paint();
  }
  function add(n, pct = Number(fill.value)) {
    for (let i = 0; i < n; i++) queue.push(pct);
    if (reducedMotion() || n === 1) { drain(true); return; }
    if (!timer) timer = setInterval(() => drain(false), 90);
  }
  function drain(all) {
    do { if (!queue.length) break; push(queue.shift(), true); } while (all);
    if (!queue.length) { clearInterval(timer); timer = 0; }
    paint();
  }

  function paint() {
    fillV.textContent = `${fill.value}%`;
    const last = blocks.at(-1), nb = next();
    const ch = (Number(nb - last.baseFee) / Number(last.baseFee)) * 100;
    nextEl.replaceChildren('Last block ', h('b', `${last.pct}%`), ' full → next base fee ', h('b', `${gw(nb)} gwei`), ` (${ch > 0 ? '+' : ''}${+ch.toFixed(2)}%)`);
    countEl.textContent = fmt(blocks.length - SEED);
    burnEl.textContent = `${fmtETH(burned, 4)} ETH`; tipsEl.textContent = `${fmtETH(tips, 4)} ETH`;
    const m = mine();
    if (!m) res.replaceChildren(h('span.no', 'Type both fees as numbers, for example 1.5 and 0.1.'));
    else if (m.tip > m.max) res.replaceChildren(h('span.no', 'Invalid: the tip cannot be above the max fee.'));
    else {
      const f = effectiveFee({ maxFeePerGas: m.max, maxPriorityFeePerGas: m.tip, baseFee: nb });
      if (!f) res.replaceChildren(h('span.no', 'Waiting. '), 'The next base fee, ', h('b', gw(nb)), ', is above your max fee, ', h('b', gw(m.max)), '. It stays in the mempool until the base fee falls.');
      else res.replaceChildren(h('span.ok', 'Included in the next block. '), 'Pays ', h('b', `${gw(f.gasPrice)} gwei`), ' per gas: ', h('b', gw(f.burn)), ' burned + ', h('b', gw(f.tip)), ' tip.', h('br'),
        'A 21,000-gas transfer costs ', h('b', `${formatUnits(f.gasPrice * 21000n, 9)} gwei`), '.');
    }
    draw(m);
  }

  function draw(m) {
    const view = blocks.slice(-SLOTS), pw = width - AX, band = pw / SLOTS, x = (i) => band * (i + 0.5);
    const xl = (hgt) => view.flatMap((b, i) => (b.n > SEED && (b.n - SEED) % 5 === 0 ? [s('text', { x: x(i), y: hgt - 6, 'text-anchor': 'middle' }, b.n - SEED)] : []));
    const hit = (hgt) => s('rect', { class: 'hit', x: 0, y: 0, width: pw, height: hgt, on: { pointermove: move, pointerdown: move, pointerleave: leave } });
    const xhair = (hgt) => s('line', { class: 'xh', y1: PT, y2: hgt - PB, visibility: 'hidden' });

    // base fee: line with a light wash, last value tagged on the axis
    const H1 = 180, H2 = 140;
    const fees = view.map((b) => Number(b.baseFee) / 1e9), mx = m && Number(m.max) / 1e9;
    const hi = Math.max(...fees), lo = Math.min(...fees), showRef = mx != null && mx <= hi * 2.5 && mx >= lo * 0.4;
    const tk = ticks(Math.min(lo, showRef ? mx : lo) * 0.92, Math.max(hi, showRef ? mx : hi) * 1.06);
    const y1 = (v) => PT + (H1 - PT - PB) * (1 - (v - tk[0]) / (tk.at(-1) - tk[0]));
    const d = fees.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y1(v).toFixed(1)}`).join('');
    const ly = y1(fees.at(-1)), label = gw(view.at(-1).baseFee), tw = Math.max(40, label.length * 8.4 + 12);
    const xh1 = xhair(H1), xh2 = xhair(H2);
    const dot = s('circle', { r: 5, fill: 'var(--c1)', stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' });
    const g1 = s('svg', { width, height: H1, viewBox: `0 0 ${width} ${H1}`, role: 'img', 'aria-label': `Base fee of the last ${view.length} blocks, now ${label} gwei` },
      tk.flatMap((t) => [s('line', { class: 'gl', x1: 0, x2: pw + 6, y1: y1(t), y2: y1(t) }), s('text', { x: pw + 12, y: y1(t) + 5 }, +t.toFixed(4))]),
      s('line', { class: 'base', x1: 0, x2: pw + 6, y1: H1 - PB, y2: H1 - PB }), xl(H1),
      s('path', { d: `${d}L${x(fees.length - 1)},${H1 - PB}L${x(0)},${H1 - PB}Z`, fill: 'var(--c1)', opacity: 0.1 }),
      s('path', { d, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
      showRef ? [s('line', { class: 'ref', x1: 0, x2: pw + 6, y1: y1(mx), y2: y1(mx) }), s('text', { class: 'ref-t', x: 6, y: y1(mx) - 7 }, 'your max fee')] : [],
      s('line', { class: 'xh', x1: x(fees.length - 1), x2: pw + 4, y1: ly, y2: ly }),
      s('rect', { x: pw + 4, y: ly - 12, width: tw, height: 24, rx: 4, fill: 'var(--c1)' }), s('text', { class: 'tag-t', x: pw + 4 + tw / 2, y: ly + 5, 'text-anchor': 'middle' }, label),
      xh1, dot, hit(H1));
    c1.replaceChildren(h('h4', 'Base fee per block'), g1);

    // gas used: columns against the target line
    const y2 = (v) => PT + (H2 - PT - PB) * (1 - v / 60);
    const bw = Math.min(24, Math.max(4, band * 0.6));
    const bars = view.map((b, i) => {
      const x0 = x(i) - bw / 2, y0 = y2(0), hh = Math.max(1, y0 - y2(Number(b.gasUsed) / 1e6)), r = Math.min(4, hh), e = y0 - hh;
      return s('path', { class: 'bar', fill: 'var(--c2)', d: `M${x0},${y0}V${e + r}Q${x0},${e} ${x0 + r},${e}H${x0 + bw - r}Q${x0 + bw},${e} ${x0 + bw},${e + r}V${y0}Z` });
    });
    const g2 = s('svg', { width, height: H2, viewBox: `0 0 ${width} ${H2}`, role: 'img', 'aria-label': 'Gas used in each block against the 30 million target' },
      [0, 30, 60].flatMap((t) => [s('line', { class: 'gl', x1: 0, x2: pw + 6, y1: y2(t), y2: y2(t) }), s('text', { x: pw + 12, y: y2(t) + 5 }, `${t}M`)]),
      s('line', { class: 'base', x1: 0, x2: pw + 6, y1: y2(0), y2: y2(0) }), xl(H2), bars,
      s('line', { class: 'ref', x1: 0, x2: pw + 6, y1: y2(30), y2: y2(30) }), s('text', { class: 'ref-t', x: 6, y: y2(30) - 7 }, 'target'),
      xh2, hit(H2));
    c2.replaceChildren(h('h4', 'Gas used per block'), g2);

    function move(e) {
      const r = e.currentTarget.getBoundingClientRect();
      const i = Math.max(0, Math.min(view.length - 1, Math.floor((e.clientX - r.left) / band)));
      const b = view[i], after = nextBaseFee({ baseFee: b.baseFee, gasUsed: b.gasUsed, gasLimit: LIMIT });
      for (const l of [xh1, xh2]) { l.setAttribute('x1', x(i)); l.setAttribute('x2', x(i)); l.setAttribute('visibility', 'visible'); }
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y1(fees[i])); dot.setAttribute('visibility', 'visible');
      g2.classList.add('hov'); bars.forEach((p, k) => p.classList.toggle('on', k === i));
      tipEl.hidden = false;
      tipEl.replaceChildren(h('b', b.n > SEED ? `Block ${b.n - SEED}` : 'Starting block'), h('br'), `Base fee ${gw(b.baseFee)} gwei`, h('br'), `Gas used ${fmt(b.gasUsed)} (${b.pct}% full)`, h('br'), `Burned ${fmtETH(b.baseFee * b.gasUsed, 4)} ETH`, h('br'), `Next base fee ${gw(after)} gwei`);
      const t = tipEl.getBoundingClientRect();
      let tx = e.clientX + 14, ty = e.clientY - t.height - 12;
      if (tx + t.width > innerWidth - 8) tx = e.clientX - t.width - 14;
      if (ty < 8) ty = e.clientY + 18;
      tipEl.style.left = `${Math.max(8, tx)}px`; tipEl.style.top = `${ty}px`;
    }
    function leave() {
      tipEl.hidden = true; g2.classList.remove('hov');
      for (const l of [xh1, xh2, dot]) l.setAttribute('visibility', 'hidden');
    }
  }

  fill.addEventListener('input', () => { fillV.textContent = `${fill.value}%`; });
  maxFee.addEventListener('input', paint); tipIn.addEventListener('input', paint);
  const ro = new ResizeObserver(() => { const w = Math.floor(c1.clientWidth); if (w > 200 && w !== width) { width = w; if (blocks) draw(mine()); } });
  ro.observe(c1);
  width = Math.floor(c1.clientWidth) > 200 ? Math.floor(c1.clientWidth) : 640;
  reset();
  return () => { clearInterval(timer); ro.disconnect(); tipEl.remove(); };
}
