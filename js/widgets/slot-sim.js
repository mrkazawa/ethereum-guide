// Slot simulator: 12 validators with 32 ETH each. Each slot one proposes and the online ones vote; two-thirds of the stake, twice in a row, makes a block final.
import { h, frame, css, btn, status, legend, fmt } from '../ui/dom.js?v=99d03820';

css('slot-sim', `
.ss-top { display: flex; gap: 8px 14px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.ss-top .btn { min-height: 44px; }
.ss-two { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-size: 15px; color: var(--text-2); cursor: pointer; }
.ss-two input { width: 20px; height: 20px; accent-color: var(--accent-fill); }
.ss-vals { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; margin-bottom: 4px; }
.ss-v { min-height: 58px; padding: 6px 4px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface); color: var(--text); font: 14px/1.3 var(--sans); cursor: pointer; display: grid; gap: 1px; justify-items: center; }
.ss-v b { font: 700 15px var(--mono); }
.ss-v.off { background: var(--surface-3); color: var(--muted); border-style: dashed; }
.ss-v.cut { background: var(--bad-soft); color: var(--bad); border-color: var(--bad); cursor: default; }
.ss-v.prop { outline: 2px solid var(--accent); outline-offset: 1px; }
.ss-hint { font-size: 14px; color: var(--muted); margin-bottom: 14px; }
.ss-vote { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 15px; color: var(--text-2); }
.ss-vote b { font-family: var(--mono); color: var(--text); }
.ss-bar { position: relative; height: 22px; border-radius: var(--r); background: var(--surface-3); border: 1px solid var(--border-2); margin: 6px 0 8px; }
.ss-bar i { position: absolute; inset: 0 auto 0 0; background: var(--accent-fill); transition: width .2s var(--ease); }
.ss-bar i.low { background: var(--muted); }
.ss-bar span { position: absolute; left: 66.667%; top: -4px; bottom: -4px; width: 2px; background: var(--text); }
.ss-slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 6px; margin: 14px 0 12px; padding: 0; list-style: none; }
.ss-slots li { border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); padding: 6px 8px; font-size: 14px; color: var(--text-2); display: grid; gap: 2px; }
.ss-slots li b { color: var(--text); }
.ss-slots li.miss { border-style: dashed; }
.ss-slots .none { grid-column: 1 / -1; color: var(--muted); }
`);

const N = 12, STAKE = 32, KEEP = 6;

export default function slotSim(el) {
  const { body, setFoot } = frame(el, { title: 'Proposers, votes and finality', sub: 'Play slots, then switch five validators offline' });
  let vals, slots, slot, lastFinal, proposer;

  const two = h('input', { type: 'checkbox' });
  const voteTxt = h('div.ss-vote');
  const fill = h('i');
  const strip = h('ul.ss-slots');
  const verdict = h('div', { 'aria-live': 'polite' });
  const cells = Array.from({ length: N }, (_, i) => {
    const st = h('span');
    const b = h('button.ss-v', { type: 'button', on: { click: () => { if (vals[i] === 'cut') return; vals[i] = vals[i] === 'on' ? 'off' : 'on'; proposer = -1; paint(); } } }, h('b', String(i + 1)), st);
    return { b, st };
  });

  const active = () => vals.map((v, i) => (v === 'cut' ? -1 : i)).filter((i) => i >= 0);
  const online = () => vals.filter((v) => v === 'on').length;
  const enough = (votes, total) => total > 0 && votes * 3 >= total * 2; // the two-thirds rule, in whole numbers

  function paint() {
    const total = active().length, votes = online();
    cells.forEach((c, i) => {
      const v = vals[i];
      c.b.className = `ss-v${v === 'off' ? ' off' : v === 'cut' ? ' cut' : ''}${i === proposer ? ' prop' : ''}`;
      c.st.textContent = v === 'cut' ? 'slashed' : i === proposer ? 'proposer' : v === 'on' ? 'online' : 'offline';
      c.b.setAttribute('aria-label', `Validator ${i + 1}, ${c.st.textContent}`);
      c.b.setAttribute('aria-pressed', String(v === 'on'));
    });
    const pct = total ? (votes / total) * 100 : 0;
    fill.style.width = `${pct}%`;
    fill.classList.toggle('low', !enough(votes, total));
    voteTxt.replaceChildren(
      h('span', 'Stake that votes: ', h('b', `${fmt(votes * STAKE)} of ${fmt(total * STAKE)} ETH`), ` (${votes} of ${total} validators)`),
      h('span', enough(votes, total) ? 'at or above two-thirds' : 'below two-thirds'));
    strip.replaceChildren(...(slots.length ? slots.slice(-KEEP).map((s) => h(`li${s.by < 0 ? '.miss' : ''}`,
      h('b', `Slot ${s.n}`),
      h('span', s.by < 0 ? 'no block' : `block by ${s.by + 1}`),
      h('span', `${s.votes} of ${s.total} voted`),
      h(`span.chip${s.n <= lastFinal ? '.good' : s.ok ? '.accent' : ''}`, s.n <= lastFinal ? 'final' : s.ok ? 'two-thirds' : 'not enough'))) : [h('li.none', 'No slots played yet.')]));
  }

  const play = () => {
    const act = active();
    if (!act.length) { verdict.replaceChildren(status(false, 'Every validator has been slashed. Reset to start again.')); return; }
    slot += 1;
    let msg, ok = true, by;
    const cheat = two.checked && online() > 0;
    if (cheat) { const on = act.filter((i) => vals[i] === 'on'); by = on[Math.floor(Math.random() * on.length)]; }
    else by = act[Math.floor(Math.random() * act.length)];
    proposer = by;
    if (cheat) {
      vals[by] = 'cut'; two.checked = false;
      msg = `Validator ${by + 1} signed two different blocks for slot ${slot}. The two signatures are the proof: it is slashed, loses part of its stake and is removed.`; ok = false;
    } else if (vals[by] === 'off') {
      msg = `Validator ${by + 1} was picked to propose but is offline: slot ${slot} has no block. The chain waits for the next slot.`; ok = false; by = -1;
    }
    const total = active().length, votes = online();
    const s = { n: slot, by, votes, total, ok: enough(votes, total) };
    const prev = slots[slots.length - 1];
    slots.push(s);
    if (s.ok && prev?.ok) lastFinal = prev.n;
    if (!s.ok) { msg = `${msg ? msg + ' ' : `Validator ${by + 1} proposed the block for slot ${slot}. `}Only ${votes} of ${total} voted, less than two-thirds, so nothing new becomes final until enough validators return.`; ok = false; }
    else if (!msg) msg = `Validator ${by + 1} proposed the block for slot ${slot} and ${votes} of ${total} voted for it.${lastFinal === slot - 1 ? ` Two-thirds twice in a row: slot ${lastFinal} is final.` : ' One more slot like this makes it final.'}`;
    verdict.replaceChildren(status(ok, msg));
    paint();
  };

  const reset = () => {
    vals = Array(N).fill('on'); slots = []; slot = 0; lastFinal = 0; proposer = -1; two.checked = false;
    verdict.replaceChildren();
    paint();
  };

  body.append(
    h('div.ss-top', btn('Play a slot', play, { cls: 'btn-primary', icon: 'play' }), h('label.ss-two', two, 'Next proposer signs two blocks'), h('span.grow'), btn('Reset', reset, { icon: 'reset' })),
    h('div.ss-vals', cells.map((c) => c.b)),
    h('div.ss-hint', 'Click a validator to switch it offline or back online.'),
    voteTxt, h('div.ss-bar', fill, h('span')),
    legend([['box', 'var(--accent-fill)', 'stake that votes'], ['box', 'var(--muted)', 'votes, but under two-thirds'], ['line', 'var(--text)', 'two-thirds of the stake']]),
    strip, verdict);
  setFoot(h('span', 'A toy: 12 validators with 32 ETH each, and every slot counts as a checkpoint. On mainnet a checkpoint comes every 32 slots.'));
  reset();
}
