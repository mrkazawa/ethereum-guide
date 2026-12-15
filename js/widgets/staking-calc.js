// Staking calculator: base reward, yearly consensus reward and rate of return, from the spec formulas in lib/pos.js.
import { h, s, frame, css, btn, fmt, legend } from '../ui/dom.js?v=99d03820';
import { eth, toEth, baseReward, baseRewardPerIncrement, yearlyReward, EPOCHS_PER_YEAR, BREAK_EVEN_UPTIME_BPS } from '../lib/pos.js?v=99d03820';

css('staking-calc', `
.sk-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px 28px; align-items: start; }
@media (max-width: 720px) { .sk-grid { grid-template-columns: 1fr; } }
.sk-f label { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; color: var(--muted); }
.sk-f label b { font: 700 15px var(--mono); color: var(--text); }
.sk-read { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
@media (max-width: 560px) { .sk-read { grid-template-columns: 1fr; } }
.sk-read div { padding: 10px 12px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); }
.sk-read .k { font-size: 14px; color: var(--muted); }
.sk-read .v { font: 700 1.15rem/1.35 var(--mono); color: var(--text); }
.sk-read .v.neg { color: var(--bad); }
.sk-how { font: 14px/1.6 var(--mono); color: var(--text-2); margin: 12px 0 0; overflow-wrap: anywhere; }
.sk-svg { display: block; width: 100%; max-width: 560px; height: auto; }
.sk-svg text { font: 14px var(--sans); fill: var(--muted); }
.sk-svg .grid { stroke: var(--border); }
.sk-svg .curve { fill: none; stroke: var(--c1); stroke-width: 2; }
.sk-svg .ml { stroke: var(--text-2); stroke-dasharray: 3 3; }
.sk-svg .mk { fill: var(--accent-fill); stroke: var(--surface); stroke-width: 2; }
`);

const DEF = { stake: 32, total: 40, up: 100 };
const rateAt = (totalM) => Number(baseRewardPerIncrement(eth(totalM * 1e6)) * EPOCHS_PER_YEAR) / 1e7; // % per year at full uptime

export default function stakingCalc(el) {
  const { body, setFoot } = frame(el, { title: 'Staking calculator', sub: 'Drag “Total staked” and watch the rate fall.' });
  const slider = (label, min, max, value, unit) => {
    const val = h('b'), inp = h('input.range', { type: 'range', min, max, step: 1, value, 'aria-label': label, on: { input: () => paint() } });
    return { inp, val, unit, el: h('div.sk-f', h('label', h('span', label), val), inp) };
  };
  const stake = slider('Your stake', 32, 2048, DEF.stake, ' ETH');
  const total = slider('Total staked by all validators', 1, 120, DEF.total, ' million ETH');
  const up = slider('Your uptime', 0, 100, DEF.up, '%');

  // rate of return against total stake: the 1/sqrt curve
  const W = 340, H = 168, L = 44, R = 10, T = 10, B = 30, YMAX = 18;
  const x = (m) => L + ((m - 1) / 119) * (W - L - R), y = (pct) => T + (1 - pct / YMAX) * (H - T - B);
  const pts = [];
  for (let m = 1; m <= 120; m++) pts.push(`${x(m).toFixed(1)},${y(rateAt(m)).toFixed(1)}`);
  const mkLine = s('line', { class: 'ml', y2: H - B }), mk = s('circle', { class: 'mk', r: 6 });
  const svg = s('svg', { class: 'sk-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Yearly rate of return against total ether staked: it falls as the stake grows' },
    [0, 6, 12, 18].map((p) => [s('line', { class: 'grid', x1: L, x2: W - R, y1: y(p), y2: y(p) }), s('text', { x: L - 6, y: y(p) + 5, 'text-anchor': 'end' }, `${p}%`)]),
    [1, 40, 80, 120].map((m) => s('text', { x: x(m), y: H - 8, 'text-anchor': m === 1 ? 'start' : m === 120 ? 'end' : 'middle' }, `${m}M`)),
    s('polyline', { class: 'curve', points: pts.join(' ') }), mkLine, mk);

  const vBase = h('div.v'), vYear = h('div.v'), vRate = h('div.v'), how = h('p.sk-how');
  function paint() {
    const st = +stake.inp.value, tm = +total.inp.value, u = +up.inp.value;
    for (const f of [stake, total, up]) f.val.textContent = fmt(f.inp.value) + f.unit;
    const eff = eth(st), tot = eth(tm * 1e6);
    const base = baseReward(eff, tot), year = yearlyReward({ effective: eff, total: tot, uptimeBps: u * 100 });
    const rate = (Number(year) / Number(eff)) * 100;
    vBase.textContent = `${fmt(base)} gwei`;
    vYear.textContent = `${toEth(year).toLocaleString('en-US', { maximumFractionDigits: 4 })} ETH`;
    vRate.textContent = `${rate.toFixed(2)}%`;
    vYear.classList.toggle('neg', year < 0n); vRate.classList.toggle('neg', year < 0n);
    how.textContent = `${fmt(st)} ETH × ${fmt(baseRewardPerIncrement(tot))} gwei per ETH = ${fmt(base)} gwei per epoch`
      + (u < 100 ? ` · missed duties are penalized: below ${(BREAK_EVEN_UPTIME_BPS / 100).toFixed(1)}% uptime the balance shrinks` : '');
    const r100 = rateAt(tm);
    mk.setAttribute('cx', x(tm)); mk.setAttribute('cy', y(Math.min(YMAX, r100)));
    mkLine.setAttribute('x1', x(tm)); mkLine.setAttribute('x2', x(tm)); mkLine.setAttribute('y1', y(Math.min(YMAX, r100)));
  }
  const reset = btn('Reset', () => { stake.inp.value = DEF.stake; total.inp.value = DEF.total; up.inp.value = DEF.up; paint(); }, { icon: 'reset', cls: 'btn-sm' });

  body.append(
    h('div.sk-grid',
      h('div', stake.el, total.el, up.el, h('div.row', reset)),
      h('div', svg, legend([['line', 'var(--c1)', 'Yearly rate at full uptime'], ['dot', 'var(--accent-fill)', 'Your setting']]))),
    h('div.sk-read',
      h('div', h('div.k', 'Base reward per epoch'), vBase),
      h('div', h('div.k', 'Consensus rewards per year'), vYear),
      h('div', h('div.k', 'Rate of return'), vRate)),
    how);
  setFoot(h('span', 'Expected consensus rewards with the rest of the network fully online. Tips and MEV from the blocks you propose come on top and vary.'));
  paint();
}
