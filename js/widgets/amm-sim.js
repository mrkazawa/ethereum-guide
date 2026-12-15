// Swap simulator: a constant-product pool of ETH and a dollar token (the Uniswap v2 formula from lib/amm.js).
import { h, s, frame, css, btn, seg, status, legend, clamp } from '../ui/dom.js?v=99d03820';
import { swapOut, trade } from '../lib/amm.js?v=99d03820';

css('amm-sim', `
.amm-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 18px; }
@media (max-width: 800px) { .amm-grid { grid-template-columns: 1fr; } }
.amm-side { display: grid; gap: 12px; align-content: start; }
.amm-amt { font: 700 20px var(--mono); color: var(--text); }
.amm-kv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; font-size: 15px; margin: 0; }
.amm-kv dt { color: var(--text-2); }
.amm-kv dd { margin: 0; text-align: right; font-family: var(--mono); color: var(--text); }
.amm-kv dd.big { font-weight: 700; }
.amm-plot { min-width: 0; }
.amm-plot svg { display: block; touch-action: pan-y; }
.amm-plot text { font: 14px var(--sans); fill: var(--text-2); }
.amm-plot .ax { stroke: var(--border-2); stroke-width: 1; fill: none; }
.amm-plot .gr { stroke: var(--border); stroke-width: 1; }
.amm-plot .cv { stroke: var(--text-2); stroke-width: 2; fill: none; }
.amm-plot .now { fill: var(--accent-fill); stroke: var(--surface); stroke-width: 2; }
.amm-plot .next { fill: var(--surface); stroke: var(--accent); stroke-width: 2; }
.amm-plot .mv { stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 4 3; fill: none; }
.amm-plot .hv { stroke: var(--muted); stroke-width: 1; stroke-dasharray: 2 3; }
.amm-read { font-size: 14px; color: var(--text-2); min-height: 3em; margin-top: 6px; }
.amm-msg { min-height: 40px; }
`);

const E18 = 10n ** 18n, E6 = 10n ** 6n, MARKET = 2000;
const STOPS = [0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]; // ETH; a buy pays 2,000 USD for each
const TOL_BPS = 100n; // slippage limit: accept at most 1% less than quoted
const nE = (v) => Number(v) / 1e18, nU = (v) => Number(v) / 1e6;
const num = (n, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const eth = (v) => `${nE(v).toLocaleString('en-US', { maximumFractionDigits: 4 })} ETH`, usd = (v) => `${num(nU(v))} USD`;
const tick = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : (+n.toFixed(1)).toLocaleString('en-US'));
const step = (max) => { const p = 10 ** Math.floor(Math.log10(max / 4)), r = max / 4 / p; return (r >= 5 ? 5 : r >= 2 ? 2 : 1) * p; };

export default function ammSim(el) {
  const { body, setFoot } = frame(el, { title: 'Swap against a pool', sub: 'Pick a trade size and watch the point move along the curve' });
  const START = { x: 1000n * E18, y: 2000000n * E6 };
  let pool, depth, sell, min, hover = null, W = 600;

  const slider = h('input.range', { type: 'range', min: 0, max: STOPS.length - 1, step: 1, value: 5, 'aria-label': 'Trade size' });
  const amtOut = h('div.amm-amt'), kv = h('dl.amm-kv'), msg = h('div.amm-msg', { 'aria-live': 'polite' });
  const plot = h('div.amm-plot'), read = h('div.amm-read');
  const dirSeg = seg([['sell', 'Sell ETH'], ['buy', 'Buy ETH']], 'sell', (v) => { sell = v === 'sell'; quote(); });
  const addB = btn('Add liquidity ×2', () => scale(2n, 1n), { cls: 'btn-sm' }), remB = btn('Remove half', () => scale(1n, 2n), { cls: 'btn-sm' });

  const amountIn = () => { const a = STOPS[clamp(Math.round(+slider.value) || 0, 0, STOPS.length - 1)]; return sell ? BigInt(a * 10) * E18 / 10n : BigInt(a * MARKET) * E6; };
  const reserves = (p = pool) => (sell ? [p.x, p.y] : [p.y, p.x]);
  const price = (p = pool) => nU(p.y) / nE(p.x);
  const after = (p, dx) => (sell ? trade(p, dx).pool : (({ pool: q }) => ({ x: q.y, y: q.x }))(trade({ x: p.y, y: p.x }, dx)));
  const outNow = () => swapOut(...reserves(), amountIn());
  const show = (v, isEth) => (isEth ? eth(v) : usd(v));

  function quote() { min = outNow() * (10000n - TOL_BPS) / 10000n; paint(); }
  function paint() {
    const dx = amountIn(), out = outNow(), [rin, rout] = reserves();
    const ideal = Number(dx) * Number(rout) / Number(rin), impact = (1 - Number(out) / ideal) * 100;
    const avg = sell ? nU(out) / nE(dx) : nU(dx) / nE(out), next = after(pool, dx);
    amtOut.textContent = show(dx, sell);
    const row = (k, v, big) => [h('dt', k), h(`dd${big ? '.big' : ''}`, v)];
    kv.replaceChildren(...[
      row('You receive', show(out, !sell), true),
      row('Average price', `${num(avg)} USD per ETH`),
      row('Pool price now', `${num(price())} USD per ETH`),
      row('Price impact (with the 0.3% fee)', `${num(impact)}%`, true),
      row('Pool price after', `${num(price(next))} USD per ETH`),
      row('Minimum you accept (quote − 1%)', show(min, !sell)),
    ].flat());
    addB.disabled = depth >= 8; remB.disabled = depth <= 0.125;
    draw(next);
  }

  function draw(next) {
    const H = W < 460 ? 260 : 300, m = { l: 58, r: 14, t: 30, b: 44 };
    const x = nE(pool.x), y = nU(pool.y), k = x * y, x2 = nE(next.x), y2 = nU(next.y);
    const ref = Math.sqrt(k / MARKET), xmax = Math.max(2.5 * ref, 1.15 * x, 1.15 * x2), ymax = Math.max(2.5 * ref * MARKET, 1.15 * y, 1.15 * y2);
    const px = (v) => m.l + (v / xmax) * (W - m.l - m.r), py = (v) => H - m.b - (v / ymax) * (H - m.t - m.b);
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Curve of all reserve pairs with the same product. The pool is at ${tick(x)} ETH and ${tick(y)} USD.` });
    const sx = step(xmax), sy = step(ymax);
    for (let v = sx; v < xmax; v += sx) svg.append(s('line', { class: 'gr', x1: px(v), x2: px(v), y1: m.t, y2: H - m.b }), s('text', { x: px(v), y: H - m.b + 18, 'text-anchor': 'middle', text: tick(v) }));
    for (let v = sy; v < ymax; v += sy) svg.append(s('line', { class: 'gr', x1: m.l, x2: W - m.r, y1: py(v), y2: py(v) }), s('text', { x: m.l - 8, y: py(v) + 5, 'text-anchor': 'end', text: tick(v) }));
    svg.append(s('path', { class: 'ax', d: `M${m.l} ${m.t}V${H - m.b}H${W - m.r}` }),
      s('text', { x: W - m.r, y: H - 6, 'text-anchor': 'end', text: 'ETH in the pool' }), s('text', { x: 4, y: 16, text: 'USD in the pool' }));
    let d = '';
    for (let i = 0; i <= 80; i++) { const v = k / ymax + (xmax - k / ymax) * (i / 80); d += `${i ? 'L' : 'M'}${px(v).toFixed(1)} ${py(k / v).toFixed(1)}`; }
    svg.append(s('path', { class: 'cv', d }), s('path', { class: 'mv', d: `M${px(x)} ${py(y)}L${px(x2)} ${py(y2)}` }));
    const hg = s('g');
    svg.append(hg, s('circle', { class: 'next', cx: px(x2), cy: py(y2), r: 6 }), s('circle', { class: 'now', cx: px(x), cy: py(y), r: 7 }));
    const mark = () => {
      const hx = hover ? clamp(hover, k / ymax, xmax) : x;
      hg.replaceChildren(...(hover ? [s('line', { class: 'hv', x1: px(hx), x2: px(hx), y1: py(k / hx), y2: H - m.b }), s('line', { class: 'hv', x1: m.l, x2: px(hx), y1: py(k / hx), y2: py(k / hx) }), s('circle', { class: 'hv', cx: px(hx), cy: py(k / hx), r: 4, fill: 'none' })] : []));
      read.textContent = `${hover ? 'On the curve' : 'Pool now'}: ${num(hx, 1)} ETH × ${num(k / hx, 0)} USD = k. Price there: ${num(k / hx / hx)} USD per ETH.`;
    };
    const at = (e) => { const r = svg.getBoundingClientRect(); hover = ((e.clientX - r.left) * (W / (r.width || W)) - m.l) / (W - m.l - m.r) * xmax; mark(); };
    svg.addEventListener('pointermove', at); svg.addEventListener('pointerdown', at);
    svg.addEventListener('pointerleave', () => { hover = null; mark(); });
    plot.replaceChildren(svg);
    mark();
  }

  function swap() {
    const dx = amountIn(), out = outNow();
    if (out < min) { msg.replaceChildren(status(false, `Reverted: the pool would pay ${show(out, !sell)}, below your minimum of ${show(min, !sell)}. Nothing changed; the quote is refreshed.`)); return quote(); }
    pool = after(pool, dx);
    msg.replaceChildren(status(true, `Swapped ${show(dx, sell)} for ${show(out, !sell)}. The pool kept ${show(dx * 3n / 1000n, sell)} as fee.`));
    quote();
  }
  function frontrun() {
    const dx = reserves()[0] / 50n;
    pool = after(pool, dx);
    msg.replaceChildren(status(true, `Another trader swapped ${show(dx, sell)} in the same direction first. Your quote is now out of date.`));
    paint();
  }
  function arbitrage() {
    const x = nE(pool.x), y = nU(pool.y), p = y / x;
    if (Math.abs(p / MARKET - 1) < 0.004) { msg.replaceChildren(status(true, `Pool price ${num(p)} is within the fee of the market price ${num(MARKET)}: no profit left for arbitrage.`)); return; }
    const high = p > MARKET, dx = high ? BigInt(Math.round((Math.sqrt(x * y / MARKET) - x) * 1e6)) * 10n ** 12n : BigInt(Math.round((Math.sqrt(x * y * MARKET) - y) * 1e6));
    pool = high ? trade(pool, dx).pool : (({ pool: q }) => ({ x: q.y, y: q.x }))(trade({ x: pool.y, y: pool.x }, dx));
    msg.replaceChildren(status(true, `An arbitrage trader ${high ? `sold ${eth(dx)} to` : `bought ETH with ${usd(dx)} from`} the pool. Pool price: ${num(price())} USD per ETH.`));
    quote();
  }
  function scale(a, b) { pool = { x: pool.x * a / b, y: pool.y * a / b }; depth = depth * Number(a) / Number(b); msg.replaceChildren(status(true, `Liquidity providers ${a > b ? 'added' : 'removed'} both tokens in the pool’s ratio. The price is unchanged; the same trade now moves it ${a > b ? 'less' : 'more'}.`)); quote(); }
  function reset() { pool = { ...START }; depth = 1; sell = true; dirSeg.set('sell'); slider.value = 5; hover = null; msg.replaceChildren(); quote(); }
  slider.addEventListener('input', quote);

  body.append(h('div.amm-grid',
    h('div.amm-side',
      h('div.row', dirSeg, h('span.grow'), btn('Reset', reset, { cls: 'btn-sm', icon: 'reset' })),
      h('div', h('span.label', 'You pay '), amtOut, slider),
      kv,
      h('div.row', btn('Swap', swap, { cls: 'btn-primary' }), btn('Another trader goes first', frontrun)),
      h('div.row', addB, remB, btn(`Arbitrage to ${num(MARKET, 0)}`, arbitrage, { cls: 'btn-sm' })),
      msg),
    h('div', plot, read,
      legend([['line', 'var(--text-2)', 'x · y = k'], ['dot', 'var(--accent-fill)', 'Pool now'], ['ring', 'var(--accent)', 'After this trade']]))));
  setFoot(h('span', `A toy pool that starts with 1,000 ETH and 2,000,000 USD. The formula and the 0.3% fee are Uniswap v2’s. Market price fixed at ${num(MARKET, 0)} USD.`));

  reset();
  let ro;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => { const w = clamp(Math.floor(plot.clientWidth) || 600, 280, 720); if (w !== W) { W = w; paint(); } });
    ro.observe(plot);
  }
  return () => ro?.disconnect();
}
