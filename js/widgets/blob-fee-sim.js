// Blob fee simulator: produce blocks with a chosen number of blobs and watch excess blob gas
// and the blob base fee follow (EIP-4844 rules from lib/fees.js). Switch the schedule to compare upgrades.
import { h, s, frame, css, btn, seg, legend, fmt } from '../ui/dom.js?v=99d03820';
import { blobBaseFee, nextExcessBlobGas, BLOB_SCHEDULE, GAS_PER_BLOB } from '../lib/fees.js?v=99d03820';
import { formatUnits } from '../lib/eth.js?v=99d03820';
import { BLOCK } from '../lib/data.js?v=99d03820';

css('blob-fee-sim', `
.bf-top { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; margin-bottom: 14px; }
.bf-top .label { margin-right: -6px; }
.bf-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
@media (max-width: 760px) { .bf-stats { grid-template-columns: 1fr 1fr; } }
.bf-stats > div { padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); min-width: 0; }
.bf-stats .l { font-size: 14px; color: var(--muted); }
.bf-stats .n { font: 600 15px/1.4 var(--mono); color: var(--text); word-break: break-all; }
.bf-charts { position: relative; touch-action: pan-y; }
.bf-charts svg { display: block; max-width: none; }
.bf-charts text { font: 14px var(--sans); fill: var(--text-2); }
.bf-cap { font: 600 14px var(--sans); color: var(--text); margin: 10px 0 2px; }
.bf-gl { stroke: var(--border); stroke-width: 1; }
.bf-base { stroke: var(--border-2); stroke-width: 1; }
.bf-ref { stroke: var(--text-2); stroke-width: 1.5; stroke-dasharray: 5 4; }
.bf-xh { stroke: var(--text-2); stroke-width: 1; }
.bf-tag { fill: var(--bg); font-weight: 600; }
.bf-tip { position: absolute; z-index: 2; pointer-events: none; padding: 8px 10px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface); box-shadow: var(--shadow-lg); font-size: 14px; line-height: 1.5; color: var(--text-2); white-space: nowrap; }
.bf-tip b { color: var(--text); font-family: var(--mono); }
.bf-ctl { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; align-items: center; margin-top: 16px; }
@media (max-width: 640px) { .bf-ctl { grid-template-columns: 1fr; } }
.bf-ctl label { display: flex; justify-content: space-between; font-size: 14px; color: var(--muted); }
.bf-ctl label b { font: 600 14px var(--mono); color: var(--text); }
.bf-ctl .range { margin: 14px 0 8px; }
.bf-ctl .btn { min-height: 44px; }
`);

const NAMES = [['cancun', 'Dencun 3/6'], ['prague', 'Pectra 6/9'], ['bpo1', 'BPO1 10/15'], ['bpo2', 'BPO2 14/21']];
const FLOORED = [BLOB_SCHEDULE.bpo1, BLOB_SCHEDULE.bpo2]; // EIP-7918 arrived with Fusaka, before BPO1
const REAL_EXCESS = BigInt(BLOCK.excessBlobGas), REAL_FEE = blobBaseFee(REAL_EXCESS);
const AX = 84, PT = 12, PB = 24, H1 = 128, H2 = 176;
const sig = (x, n = 3) => x.toLocaleString('en-US', { maximumSignificantDigits: n });
const feeText = (wei) => (wei < 1000000n ? `${fmt(Number(wei))} wei` : `${sig(Number(wei) / 1e9, 4)} gwei`);
const eth = (wei) => { const f = formatUnits(wei).split('.')[1] || ''; return wei >= 10n ** 18n ? sig(Number(wei) / 1e18, 4) : `0.${f.slice(0, f.match(/^0*/)[0].length + 4) || '0'}`; }; // 4 digits, cut not rounded
const nice = (x) => { const p = 10 ** Math.floor(Math.log10(x || 1)), m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
function ticks(lo, hi, n = 3) {
  const st = nice((hi - lo) / n || 1), out = [];
  for (let v = Math.floor(lo / st) * st; v <= hi + st * 0.999; v += st) out.push(+v.toPrecision(12));
  return out;
}

export default function blobFeeSim(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Blob fee market', sub: 'Fill blocks above the target and watch the fee.' });
  let key = BLOB_SCHEDULE[opts.schedule] ? opts.schedule : 'bpo2', S, blocks, want, demand = 'manual', hover = null;

  const stat = (l) => { const n = h('div.n'); return { n, node: h('div', h('div.l', l), n) }; };
  const sFee = stat('Blob base fee for the next block'), sCost = stat('One blob costs'), sEx = stat('Excess blob gas'), sChg = stat('Change from the last block');
  const charts = h('div.bf-charts'), tip = h('div.bf-tip', { role: 'status', hidden: true });
  const range = h('input.range', { type: 'range', min: 0, step: 1, 'aria-label': 'Blobs in the next block' });
  const rangeVal = h('b');
  const schedSeg = seg(NAMES, key, (v) => start(v));
  const demandSeg = seg([['manual', 'Slider'], ['full', 'Always full'], ['empty', 'Always empty'], ['wave', 'Waves']], demand, (v) => { demand = v; paint(); });

  // blobs the next block will carry under the chosen demand
  const nextBlobs = (n) => {
    const t = Number(S.target), m = Number(S.max);
    return demand === 'full' ? m : demand === 'empty' ? 0 : demand === 'wave' ? Math.max(0, Math.min(m, Math.round(t + (m - t) * Math.sin(n / 3)))) : want;
  };
  function add(count) {
    for (let i = 0; i < count; i++) {
      const blobs = nextBlobs(blocks.length);
      // excess = what the header of the following block will carry, so the fee shown is the one the next block pays
      blocks.push({ excess: nextExcessBlobGas({ excessBlobGas: blocks.at(-1).excess, blobGasUsed: BigInt(blobs) * GAS_PER_BLOB, baseFee: FLOORED.includes(S) ? BLOCK.baseFeePerGas : null }, S), blobs });
    }
    paint();
  }
  function start(k) {
    key = k; S = BLOB_SCHEDULE[k]; want = Number(S.target);
    // begin near the real fee of December 2026 so every schedule starts from the same price
    const excess = k === 'bpo2' ? REAL_EXCESS : BigInt(Math.round(Number(S.fraction) * Math.log(Number(REAL_FEE))));
    blocks = Array.from({ length: 12 }, () => ({ excess, blobs: want }));
    range.max = Number(S.max); range.value = want;
    schedSeg.set(k); hover = null; paint();
  }
  range.addEventListener('input', () => { want = Math.max(0, Math.min(Number(S.max), Math.round(Number(range.value)) || 0)); demand = 'manual'; demandSeg.set(demand); paint(); });

  body.append(
    h('div.bf-top', h('span.label', 'Target / max blobs'), schedSeg),
    h('div.bf-stats', sFee.node, sCost.node, sEx.node, sChg.node),
    charts,
    h('div.bf-ctl',
      h('div', h('label', 'Blobs in the next block', rangeVal), range, demandSeg),
      h('div.row', btn('Produce block', () => add(1), { cls: 'btn-primary', icon: 'plus' }), btn('Produce 10', () => add(10)))));

  function paint() {
    const cur = blocks.at(-1), fee = blobBaseFee(cur.excess, S), prev = blobBaseFee(blocks.at(-2).excess, S);
    sFee.n.textContent = feeText(fee);
    sCost.n.textContent = `${eth(GAS_PER_BLOB * fee)} ETH`;
    sEx.n.textContent = fmt(Number(cur.excess));
    const d = (Number(fee) / Number(prev) - 1) * 100;
    sChg.n.textContent = fee === prev ? 'none' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}%`;
    rangeVal.textContent = `${nextBlobs(blocks.length)} of ${S.max}`;
    range.value = nextBlobs(blocks.length);
    resetB.disabled = blocks.length === 12 && key === 'bpo2';
    draw();
  }

  function draw() {
    const w = Math.max(300, charts.clientWidth || 640), pw = w - AX, N = pw < 420 ? 24 : 48;
    const off = Math.max(0, blocks.length - N), view = blocks.slice(off), band = pw / N;
    const X = (i) => band * (i + 0.5);
    const t = Number(S.target), m = Number(S.max);
    const y1 = (v) => PT + (H1 - PT - 6) * (1 - v / m);
    const bw = Math.min(24, Math.max(3, band * 0.62));
    const a = s('svg', { width: w, height: H1, viewBox: `0 0 ${w} ${H1}`, role: 'img', 'aria-label': `Blobs per block for the last ${view.length} blocks, against the target of ${t}` });
    for (const v of [0, t, m]) a.append(s('line', { class: v ? 'bf-gl' : 'bf-base', x1: 0, x2: pw + 6, y1: y1(v), y2: y1(v) }), s('text', { x: pw + 12, y: y1(v) + 5 }, v === t ? `${v} target` : v === m ? `${v} max` : '0'));
    view.forEach((b, i) => {
      if (!b.blobs) return;
      const x = X(i) - bw / 2, y0 = y1(0), e = y1(b.blobs), r = Math.min(4, bw / 2, y0 - e);
      a.append(s('path', { d: `M${x},${y0}V${e + r}Q${x},${e} ${x + r},${e}H${x + bw - r}Q${x + bw},${e} ${x + bw},${e + r}V${y0}Z`, fill: 'var(--c2)', opacity: hover == null || hover === i ? 1 : 0.45 }));
    });
    a.append(s('line', { class: 'bf-ref', x1: 0, x2: pw + 6, y1: y1(t), y2: y1(t) }));

    const fees = view.map((b) => Number(blobBaseFee(b.excess, S))), big = Math.max(...fees) >= 1e6, unit = big ? 1e9 : 1;
    const vals = fees.map((f) => f / unit), lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.1 || hi * 0.1 || 1;
    const tk = ticks(Math.max(0, lo - pad), hi + pad), bot = tk[0], top = tk.at(-1);
    const y2 = (v) => PT + (H2 - PT - PB) * (1 - (v - bot) / (top - bot));
    const b = s('svg', { width: w, height: H2, viewBox: `0 0 ${w} ${H2}`, role: 'img', 'aria-label': `Blob base fee for the last ${view.length} blocks, now ${feeText(blobBaseFee(blocks.at(-1).excess, S))}` });
    for (const v of tk) b.append(s('line', { class: v === bot ? 'bf-base' : 'bf-gl', x1: 0, x2: pw + 6, y1: y2(v), y2: y2(v) }), s('text', { x: pw + 12, y: y2(v) + 5 }, sig(v)));
    const line = vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${y2(v).toFixed(1)}`).join('');
    b.append(
      s('path', { d: `${line}L${X(vals.length - 1)},${y2(bot)}L${X(0)},${y2(bot)}Z`, fill: 'var(--c1)', opacity: 0.1 }),
      s('path', { d: line, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    const every = Math.ceil(N / 6);
    view.forEach((_, i) => { if ((off + i) % every === 0) b.append(s('text', { x: X(i), y: H2 - 6, 'text-anchor': 'middle' }, `#${off + i}`)); });
    const lv = vals.at(-1), tag = sig(lv), tw = tag.length * 8.4 + 12;
    b.append(s('rect', { x: pw + 6, y: y2(lv) - 12, width: tw, height: 24, rx: 4, fill: 'var(--text)' }), s('text', { class: 'bf-tag', x: pw + 6 + tw / 2, y: y2(lv) + 5, 'text-anchor': 'middle' }, tag));
    if (hover != null && hover < view.length) {
      a.append(s('line', { class: 'bf-xh', x1: X(hover), x2: X(hover), y1: 0, y2: H1 }));
      b.append(s('line', { class: 'bf-xh', x1: X(hover), x2: X(hover), y1: 0, y2: H2 - PB }), s('circle', { cx: X(hover), cy: y2(vals[hover]), r: 5, fill: 'var(--c1)', stroke: 'var(--surface)', 'stroke-width': 2 }));
      const blk = view[hover];
      tip.replaceChildren(h('div', `Block #${off + hover}: `, h('b', `${blk.blobs} blob${blk.blobs === 1 ? '' : 's'}`)), h('div', 'Excess blob gas after it ', h('b', fmt(Number(blk.excess)))), h('div', 'Fee for the next block ', h('b', feeText(blobBaseFee(blk.excess, S)))));
      tip.hidden = false;
      tip.style.top = '8px';
      if (X(hover) > pw / 2) { tip.style.left = 'auto'; tip.style.right = `${w - X(hover) + 12}px`; } else { tip.style.right = 'auto'; tip.style.left = `${X(hover) + 12}px`; }
    } else tip.hidden = true;
    charts.replaceChildren(
      h('div.bf-cap', 'Blobs per block'), a, legend([['box', 'var(--c2)', 'Blobs in the block'], ['dash', 'var(--text-2)', 'Target']]),
      h('div.bf-cap', `Blob base fee, in ${big ? 'gwei' : 'wei'} per blob gas`), b, legend([['line', 'var(--c1)', 'Blob base fee, set by the excess blob gas']]), tip);
    charts._n = view.length; charts._band = band;
  }
  const point = (e) => {
    const i = Math.floor((e.clientX - charts.getBoundingClientRect().left) / charts._band);
    const nh = i >= 0 && i < charts._n ? i : null;
    if (nh !== hover) { hover = nh; draw(); }
  };
  charts.addEventListener('pointermove', point);
  charts.addEventListener('pointerdown', point);
  charts.addEventListener('pointerleave', () => { if (hover != null) { hover = null; draw(); } });
  let lastW = 0;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (charts.clientWidth !== lastW) { lastW = charts.clientWidth; draw(); } }) : null;
  ro?.observe(charts);

  const resetB = btn('Start over', () => start('bpo2'), { icon: 'reset' });
  setFoot(resetB, h('span.grow'), h('span', `Starts at the fee of block ${fmt(Number(BLOCK.number))}: ${feeText(REAL_FEE)}. BPO schedules keep it from falling below 1/16 of that block's gas base fee (EIP-7918).`));
  start(key);
  return () => ro?.disconnect();
}
