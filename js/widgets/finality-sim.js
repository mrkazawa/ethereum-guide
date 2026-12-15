// Finality: two-thirds of the stake justifies a checkpoint, the next one finalizes it. Below two-thirds the
// chain stops finalizing and the inactivity leak drains offline validators. All rules from lib/pos.js.
import { h, frame, css, btn, legend, status, onVisible, reducedMotion, fmt } from '../ui/dom.js?v=99d03820';
import { eth, toEth, justifyFinalize, isLeaking, inactivityStep, effectiveBalance, isSupermajority, EJECTION_BALANCE, SLOTS_PER_EPOCH, SLOT_SECONDS } from '../lib/pos.js?v=99d03820';

css('finality-sim', `
.fn-top { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 8px; }
.fn-top .btn-primary { min-height: 44px; min-width: 96px; }
.fn-f label { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; color: var(--muted); }
.fn-f label b { font: 700 15px var(--mono); color: var(--text); }
.fn-h { margin: 14px 0 6px; font: 700 14px var(--sans); color: var(--text-2); display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.fn-h span { font-weight: 400; color: var(--muted); }
.fn-cps { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px; }
.fn-cp { padding: 4px 0; border: 1px dashed var(--border-2); border-radius: var(--r); text-align: center; font: 14px/1.35 var(--mono); color: var(--text-2); background: var(--surface); }
.fn-cp b { display: block; color: var(--text); }
.fn-cp.j { border-style: solid; border-color: var(--info); background: var(--info-soft); }
.fn-cp.f { border-style: solid; border-color: var(--good); background: var(--good-soft); }
.fn-bar { position: relative; height: 28px; margin-top: 22px; border: 1px dashed var(--border-2); border-radius: var(--r); display: flex; }
.fn-bar i { display: block; height: 100%; transition: width .3s var(--ease); }
.fn-bar .on { background: var(--c1); }
.fn-bar .off { background: var(--border-2); }
.fn-mark { position: absolute; top: -6px; bottom: -6px; width: 2px; background: var(--text); transition: left .3s var(--ease); }
.fn-mark span { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); white-space: nowrap; font: 14px/1.2 var(--sans); color: var(--text-2); }
.fn-kv { margin: 12px 0; }
.fn-kv dd { font-family: var(--mono); color: var(--text); }
`);

const N = 100, START = eth(32), TICK = 700, JUMP = 128;

export default function finalitySim(el) {
  const { body, setFoot } = frame(el, { title: 'Finality and the inactivity leak', sub: 'Pull “Validators online” below 67% and wait.' });
  let vals, epoch, st, justified, hist, k = 100, lastK, leaking, playing = false, timer = 0, visible = false;

  const kOut = h('b'), slider = h('input.range', { type: 'range', min: 30, max: 100, step: 1, value: 100, 'aria-label': 'Validators online, percent', on: { input: () => { k = +slider.value; paint(); } } });
  const cps = h('div.fn-cps'), barOn = h('i.on'), barOff = h('i.off'), mark = h('div.fn-mark', h('span', '2/3 of the stake'));
  const kv = h('dl.kv.fn-kv'), stEl = h('div'), speed = h('span');
  const playB = btn('Play', () => setPlay(!playing), { cls: 'btn-primary', icon: 'play' });
  const stepB = btn('Step', () => { setPlay(false); advance(); }, { icon: 'step' });
  const resetB = btn('Reset', () => { setPlay(false); slider.value = 100; k = 100; init(); }, { icon: 'reset' });

  const active = () => vals.filter((v) => !v.out);
  const sums = (kk = k) => { let total = 0n, on = 0n; vals.forEach((v, i) => { if (!v.out) { total += v.eff; if (i < kk) on += v.eff; } }); return { total, on }; };
  function init() {
    vals = Array.from({ length: N }, () => ({ bal: START, eff: START, score: 0n, out: false }));
    epoch = 2; st = { bits: [true, true, true, true], prevJustified: 1, curJustified: 2, finalized: 1 };
    justified = new Set([1, 2]); hist = [1, 2]; lastK = k; leaking = false; paint();
  }
  function one() {
    epoch++;
    const { total, on } = sums();
    st = justifyFinalize(st, { epoch, prevVotes: sums(Math.min(k, lastK)).on, curVotes: on, total });
    justified.add(st.curJustified); lastK = k;
    leaking = isLeaking(epoch, st.finalized);
    vals.forEach((v, i) => {
      if (v.out) return;
      const r = inactivityStep({ effective: v.eff, score: v.score }, { participated: i < k, leaking });
      v.score = r.score; v.bal -= r.penalty; v.eff = effectiveBalance(v.bal, v.eff);
      if (v.eff <= EJECTION_BALANCE) v.out = true; // ejected; the exit queue is skipped here
    });
    hist.push(epoch); if (hist.length > 8) hist.shift();
  }
  function advance() {
    const n = leaking && epoch - st.finalized > 8 ? JUMP : 1;
    for (let i = 0; i < n; i++) { one(); if (n > 1 && !leaking) break; }
    paint();
  }
  function paint() {
    kOut.textContent = `${k}%`;
    cps.replaceChildren(...hist.map((e) => {
      const c = e <= st.finalized ? 'f' : justified.has(e) ? 'j' : '';
      return h(`div.fn-cp${c ? '.' + c : ''}`, { title: `Checkpoint of epoch ${e}: ${c === 'f' ? 'finalized' : c === 'j' ? 'justified' : 'not justified'}` }, h('b', fmt(e)), c === 'f' ? 'F' : c === 'j' ? 'J' : '–');
    }));
    const { total, on } = sums(), full = Number(START) * N, off = total - on;
    barOn.style.width = `${(Number(on) / full) * 100}%`; barOff.style.width = `${(Number(off) / full) * 100}%`;
    mark.style.left = `${((Number(total) * 2) / 3 / full) * 100}%`;
    const share = total ? (Number(on) / Number(total)) * 100 : 0, ok = isSupermajority(on, total);
    const offV = vals.filter((v, i) => i >= k && !v.out), gone = vals.filter((v) => v.out).length;
    const low = offV.reduce((m, v) => (v.bal < m ? v.bal : m), START);
    const row = (a, b) => [h('dt', a), h('dd', b)];
    kv.replaceChildren(
      ...row('Online share of the stake', `${share.toFixed(1)}% (needs 66.7%)`),
      ...row('Last finalized checkpoint', `epoch ${fmt(st.finalized)}, ${fmt(epoch - st.finalized)} epoch${epoch - st.finalized === 1 ? '' : 's'} back`),
      ...row('Offline validator’s balance', offV.length ? `${toEth(low).toFixed(3)} ETH` : gone ? 'all ejected' : 'none offline'),
      ...row('Stake leaked or ejected', `${(100 - (Number(total) / full) * 100).toFixed(1)}%${gone ? ` (${gone} of ${N} validators ejected at 16 ETH)` : ''}`),
      ...row('Time simulated', `${fmt(epoch - 2)} epochs = ${(((epoch - 2) * SLOTS_PER_EPOCH * SLOT_SECONDS) / 86400).toFixed(1)} days`));
    stEl.replaceChildren(leaking
      ? status(false, ok ? 'Two-thirds are back: the next two checkpoints restore finality.' : `No finality for ${fmt(epoch - st.finalized)} epochs. The leak is draining offline validators.`)
      : status(ok, ok ? 'Finalizing: each checkpoint is justified, then finalized one epoch later.' : 'Below two-thirds: nothing is justified. The leak starts after 4 epochs without finality.'));
    speed.textContent = leaking && epoch - st.finalized > 8 ? `fast-forward: ${JUMP} epochs per step` : '1 epoch per step';
  }
  function setPlay(on) {
    playing = on;
    playB.replaceChildren(...btn(on ? 'Pause' : 'Play', null, { icon: on ? 'pause' : 'play' }).childNodes);
    clearInterval(timer);
    if (on) timer = setInterval(() => { if (visible) advance(); }, TICK);
  }

  body.append(
    h('div.fn-top', playB, stepB, resetB),
    h('div.fn-f', h('label', h('span', 'Validators online'), kOut), slider),
    h('div.fn-h', 'Checkpoints (newest right)', speed), cps,
    legend([['box', 'var(--good-soft)', 'F finalized'], ['box', 'var(--info-soft)', 'J justified'], ['outline', 'var(--border-2)', '– not justified']]),
    h('div.fn-h', 'Stake'),
    h('div.fn-bar', barOn, barOff, mark),
    legend([['box', 'var(--c1)', 'Online'], ['box', 'var(--border-2)', 'Offline'], ['outline', 'var(--border-2)', 'Leaked or ejected'], ['line', 'var(--text)', 'Two-thirds of what is left']]),
    kv, stEl);
  setFoot(h('span', `${N} validators of 32 ETH. Only the inactivity penalty is applied; ejected validators leave at once instead of queueing.`));
  init();
  const stopVis = onVisible(el, (v) => { visible = v; if (v && !playing && !reducedMotion() && epoch === 2) setPlay(true); }, { once: false, threshold: 0.2 });
  return () => { clearInterval(timer); stopVis(); };
}
