// Slashing lab: is a pair of attestations slashable, and what does being slashed cost? Rules from lib/pos.js.
import { h, s, frame, css, btn, seg, legend, status, fmt } from '../ui/dom.js?v=99d03820';
import { eth, toEth, isSlashable, slashingLoss } from '../lib/pos.js?v=99d03820';

css('slashing-lab', `
.sl-h { margin: 0 0 8px; font: 700 15px var(--sans); color: var(--text); }
.sl-sec + .sl-sec { margin-top: 24px; }
.sl-votes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 20px; margin: 10px 0; }
@media (max-width: 560px) { .sl-votes { grid-template-columns: 1fr; } }
.sl-vote { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 15px; color: var(--text-2); }
.sl-vote b { min-width: 58px; color: var(--text); }
.sl-vote .input { width: 68px; min-height: 44px; font-family: var(--mono); }
.sl-chk { display: flex; gap: 10px; align-items: center; min-height: 44px; font-size: 15px; color: var(--text-2); cursor: pointer; }
.sl-chk input { width: 20px; height: 20px; accent-color: var(--accent-fill); }
.sl-svg { display: block; width: 100%; max-width: 560px; height: auto; margin-top: 4px; }
.sl-svg text { font: 14px var(--mono); fill: var(--muted); }
.sl-svg .ax { stroke: var(--border-2); }
.sl-svg .a { stroke: var(--text-2); fill: var(--text-2); }
.sl-svg .b { stroke: var(--accent); fill: var(--accent); }
.sl-svg .a text, .sl-svg .b text { stroke: none; font: 700 14px var(--sans); }
.sl-svg line.sp { stroke-width: 5; stroke-linecap: round; }
.sl-f label { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; color: var(--muted); }
.sl-f label b { font: 700 15px var(--mono); color: var(--text); }
.sl-bar { height: 20px; border-radius: var(--r); background: var(--surface-3); overflow: hidden; margin-top: 12px; }
.sl-bar i { display: block; height: 100%; background: var(--bad); transition: width .2s var(--ease); }
.sl-kv { margin-top: 12px; }
.sl-kv dd { font-family: var(--mono); color: var(--text); }
`);

const PRESETS = { honest: [3, 4, 4, 5, true], double: [3, 4, 3, 4, true], surround: [2, 6, 3, 5, true] };
const TOTAL = eth(40_000_000), MAXE = 10;
const e7 = (g) => toEth(g).toLocaleString('en-US', { maximumFractionDigits: 7 });

export default function slashingLab(el) {
  const { body, setFoot } = frame(el, { title: 'Slashing lab', sub: 'Change the epochs until the two votes contradict each other.' });

  /* ---- part 1: two attestations ---- */
  const num = (label) => h('input.input', { type: 'number', min: 0, max: MAXE, step: 1, inputmode: 'numeric', 'aria-label': label, on: { input: () => check() } });
  const as = num('Vote A source epoch'), at = num('Vote A target epoch'), bs = num('Vote B source epoch'), bt = num('Vote B target epoch');
  const diff = h('input', { type: 'checkbox', on: { change: () => check() } });
  const verdict = h('div'), svgBox = h('div');
  const pre = seg([['honest', 'Honest'], ['double', 'Double vote'], ['surround', 'Surround vote']], 'honest', (k) => load(k));
  function load(k) { const p = PRESETS[k]; [as.value, at.value, bs.value, bt.value] = p; diff.checked = p[4]; pre.set(k); check(); }
  const X = (e) => 20 + e * 30;
  function check() {
    const v = [as, at, bs, bt].map((i) => (i.value.trim() === '' ? NaN : Number(i.value)));
    const okNum = v.every((x) => Number.isInteger(x) && x >= 0 && x <= MAXE);
    const svg = s('svg', { class: 'sl-svg', viewBox: '0 0 340 104', role: 'img', 'aria-label': okNum ? `Vote A spans epochs ${v[0]} to ${v[1]}, vote B spans ${v[2]} to ${v[3]}` : 'Epoch line' },
      s('line', { class: 'ax', x1: X(0), x2: X(MAXE), y1: 74, y2: 74 }),
      Array.from({ length: MAXE + 1 }, (_, e) => [s('line', { class: 'ax', x1: X(e), x2: X(e), y1: 70, y2: 78 }), s('text', { x: X(e), y: 96, 'text-anchor': 'middle' }, e)]));
    const span = (cls, name, a, b, y) => s('g', { class: cls }, s('line', { class: 'sp', x1: X(a), x2: X(b), y1: y, y2: y }), s('circle', { cx: X(a), cy: y, r: 5 }), s('circle', { cx: X(b), cy: y, r: 5 }), s('text', { x: 2, y: y + 5 }, name));
    if (!okNum) { verdict.replaceChildren(status(false, `Enter whole epochs from 0 to ${MAXE} in all four boxes.`)); svgBox.replaceChildren(svg); return; }
    svg.append(span('a', 'A', v[0], v[1], 26), span('b', 'B', v[2], v[3], 50));
    svgBox.replaceChildren(svg);
    if (v[0] >= v[1] || v[2] >= v[3]) { verdict.replaceChildren(status(false, 'A vote’s source must be an earlier epoch than its target.')); return; }
    const A = { source: v[0], target: v[1], block: 'x' }, B = { source: v[2], target: v[3], block: diff.checked ? 'y' : 'x' };
    const r = isSlashable(A, B);
    const [out, inn] = v[0] < v[2] ? ['A', 'B'] : ['B', 'A'];
    verdict.replaceChildren(
      r === 'double' ? status(false, `Slashable, double vote: two different votes for target epoch ${v[1]}.`)
      : r === 'surround' ? status(false, `Slashable, surround vote: ${inn}’s span lies strictly inside ${out}’s span.`)
      : status(true, v[1] === v[3] ? 'Not slashable: the same vote signed twice is still one vote.' : 'Not slashable: different target epochs, and neither span lies inside the other.'));
  }

  /* ---- part 2: the price ---- */
  let stake = 32;
  const share = h('input.range', { type: 'range', min: 0, max: 120, step: 1, value: 0, 'aria-label': 'Share of all stake slashed in the same period', on: { input: () => cost() } });
  const shareOut = h('b'), bar = h('i'), kv = h('dl.kv.sl-kv');
  const stakeSeg = seg([[32, '32 ETH'], [2048, '2,048 ETH']], 32, (v) => { stake = Number(v); cost(); });
  const jump = (label, v) => btn(label, () => { share.value = v; cost(); }, { cls: 'btn-sm' });
  function cost() {
    const v = BigInt(share.value), eff = eth(stake);
    const others = (TOTAL * v) / 300n, slashed = others > eff ? others : eff; // slider steps of 1/3 %
    const L = slashingLoss({ effective: eff, slashed, total: TOTAL });
    const pct = (Number(L.total) / Number(eff)) * 100;
    shareOut.textContent = v === 0n ? 'only this validator' : `${(Number(v) / 3).toFixed(1)}% of all stake`;
    bar.style.width = `${pct}%`;
    const row = (a, b) => [h('dt', a), h('dd', b)];
    kv.replaceChildren(
      ...row('At once (1/4,096)', `${e7(L.initial)} ETH`),
      ...row('Correlation penalty, about 18 days later', `${e7(L.correlation)} ETH`),
      ...row('Total slashing loss', `${e7(L.total)} of ${fmt(stake)} ETH = ${pct < 0.1 ? pct.toFixed(3) : pct.toFixed(1)}%`));
  }
  const resetB = btn('Reset', () => { load('honest'); stake = 32; stakeSeg.set(32); share.value = 0; cost(); }, { icon: 'reset', cls: 'btn-sm' });

  body.append(
    h('div.sl-sec',
      h('h4.sl-h', 'Two attestations signed by one validator'),
      pre,
      h('div.sl-votes',
        h('div.sl-vote', h('b', 'Vote A'), 'source', as, 'target', at),
        h('div.sl-vote', h('b', 'Vote B'), 'source', bs, 'target', bt)),
      h('label.sl-chk', diff, 'A and B vote for different blocks'),
      svgBox,
      legend([['line', 'var(--text-2)', 'Vote A, from source to target epoch'], ['line', 'var(--accent)', 'Vote B']]),
      h('div', { style: { marginTop: '12px' }, 'aria-live': 'polite' }, verdict)),
    h('div.sl-sec',
      h('h4.sl-h', 'What a slashed validator loses'),
      h('div.row', h('span.label', 'Its stake'), stakeSeg),
      h('div.sl-f', { style: { marginTop: '12px' } }, h('label', h('span', 'Slashed in the same 36 days'), shareOut), share),
      h('div.row', jump('Alone', 0), jump('1%', 3), jump('10%', 30), jump('One third', 100), h('span.grow'), resetB),
      h('div.sl-bar', bar),
      legend([['box', 'var(--bad)', 'Stake destroyed'], ['box', 'var(--surface-3)', 'Stake kept']]),
      kv));
  setFoot(h('span', 'Until it has left, a slashed validator also pays the missed-attestation penalty every epoch.'));
  load('honest'); cost();
}
