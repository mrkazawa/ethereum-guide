// One epoch, slot by slot: a proposer and a committee per slot; every online validator attests exactly once.
import { h, frame, css, btn, legend, onVisible } from '../ui/dom.js?v=99d03820';
import { assignDuties, SLOTS_PER_EPOCH, SLOT_SECONDS } from '../lib/pos.js?v=99d03820';

css('epoch-sim', `
.ep-top { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.ep-top .btn-primary { min-height: 44px; min-width: 96px; }
.ep-h { margin: 14px 0 6px; font: 700 14px var(--sans); color: var(--text-2); display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.ep-h span { font-weight: 400; color: var(--muted); }
.ep-slots, .ep-vals { display: grid; grid-template-columns: repeat(16, minmax(0, 1fr)); gap: 3px; }
@media (max-width: 700px) { .ep-slots, .ep-vals { grid-template-columns: repeat(8, minmax(0, 1fr)); } }
.ep-s { padding: 3px 0; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); text-align: center; font: 14px/1.3 var(--mono); color: var(--muted); }
.ep-s b { display: block; color: var(--text); }
.ep-s i { display: block; font-style: normal; }
.ep-s.ok { background: var(--good-soft); border-color: color-mix(in srgb, var(--good) 45%, transparent); color: var(--text-2); }
.ep-s.no { background: var(--bad-soft); border-color: color-mix(in srgb, var(--bad) 45%, transparent); color: var(--text-2); }
.ep-s.no b, .ep-s i.miss { text-decoration: line-through; color: var(--bad); }
.ep-s.cur { outline: 2px solid var(--accent); outline-offset: 0; }
.ep-v { min-height: 36px; padding: 0; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface); font: 14px/1 var(--mono); color: var(--text); cursor: pointer; }
.ep-v:hover { background: var(--surface-2); }
.ep-v.att { background: var(--good-soft); }
.ep-v.off { border-style: dashed; background: var(--surface-3); color: var(--muted); text-decoration: line-through; }
.ep-v.duty { outline: 2px solid var(--accent); outline-offset: 0; font-weight: 700; }
.ep-msg { margin: 12px 0 0; min-height: 3em; font-size: 15px; color: var(--text-2); }
.ep-stat { display: flex; gap: 6px 18px; flex-wrap: wrap; margin-top: 10px; font-size: 14px; color: var(--muted); }
.ep-stat b { font-family: var(--mono); color: var(--text); }
`);

const N = 64, TICK = 650;

export default function epochSim(el) {
  const { body, setFoot } = frame(el, { title: 'One epoch, slot by slot', sub: 'Press Play, then click validators to take them offline.' });
  let epoch = 1, duties, cur, res, attested, online = Array(N).fill(true), playing = false, timer = 0, visible = true;

  const slotsEl = h('div.ep-slots'), valsEl = h('div.ep-vals'), msg = h('p.ep-msg', { 'aria-live': 'polite' }), stat = h('div.ep-stat'), eh = h('span');
  const slotEls = [], valEls = [];
  for (let i = 0; i < SLOTS_PER_EPOCH; i++) { const c = h('div.ep-s'); slotEls.push(c); slotsEl.append(c); }
  for (let i = 0; i < N; i++) {
    const b = h('button.ep-v', { type: 'button', on: { click: () => { online[i] = !online[i]; paint(); } } }, String(i));
    valEls.push(b); valsEl.append(b);
  }
  const playB = btn('Play', () => setPlay(!playing), { cls: 'btn-primary', icon: 'play' });
  const stepB = btn('Step one slot', () => { setPlay(false); step(); }, { icon: 'step' });
  const quartB = btn('Take 16 offline', () => { for (let i = 0; i < N; i++) online[i] = i % 4 !== 3; paint(); });
  const resetB = btn('Reset', () => { setPlay(false); online = Array(N).fill(true); epoch = 1; start(); }, { icon: 'reset' });

  function start() { duties = assignDuties(N, 2026 + epoch); cur = 0; res = []; attested = Array(N).fill(false); msg.textContent = 'Every slot has one proposer (top number, P) and a committee of two that attests.'; paint(); }
  function step() {
    if (cur >= SLOTS_PER_EPOCH) { epoch++; start(); return; }
    const p = duties.proposers[cur], com = duties.committees[cur], block = online[p];
    const votes = com.filter((v) => online[v]);
    for (const v of votes) attested[v] = true;
    res[cur] = { block, votes };
    const who = votes.length === com.length ? `Validators ${com.join(' and ')} attest` : votes.length ? `Validator ${votes[0]} attests, ${com.find((v) => !online[v])} is offline` : `Validators ${com.join(' and ')} are offline: no attestations`;
    msg.textContent = block ? `Slot ${cur}: validator ${p} proposes a block. ${who}.` : `Slot ${cur}: validator ${p} is offline, so the slot stays empty. ${who}${votes.length ? ' to the last block seen' : ''}.`;
    cur++;
    if (cur === SLOTS_PER_EPOCH) {
      const a = attested.filter(Boolean).length, empty = res.filter((r) => !r.block).length;
      msg.textContent += ` Epoch ${epoch} is over: ${a} of ${N} validators attested, each exactly once; ${empty} empty slot${empty === 1 ? '' : 's'}.`;
    }
    paint();
  }
  function paint() {
    eh.textContent = `Epoch ${epoch} · ${SLOTS_PER_EPOCH} slots × ${SLOT_SECONDS} s`;
    const dutyNow = new Set(cur < SLOTS_PER_EPOCH ? [duties.proposers[cur], ...duties.committees[cur]] : []);
    slotEls.forEach((c, i) => {
      const r = res[i], com = duties.committees[i];
      c.className = `ep-s${r ? (r.block ? ' ok' : ' no') : ''}${i === cur ? ' cur' : ''}`;
      c.title = `Slot ${i}: proposer ${duties.proposers[i]}, committee ${com.join(', ')}${r ? (r.block ? ' · block proposed' : ' · empty slot') : ''}`;
      c.replaceChildren(h('span', String(i)), h('b', `P${duties.proposers[i]}`), com.map((v) => h(`i${r && !r.votes.includes(v) ? '.miss' : ''}`, String(v))));
    });
    valEls.forEach((b, i) => {
      b.className = `ep-v${online[i] ? '' : ' off'}${attested[i] ? ' att' : ''}${dutyNow.has(i) ? ' duty' : ''}`;
      b.setAttribute('aria-pressed', String(!online[i]));
      b.setAttribute('aria-label', `Validator ${i}, ${online[i] ? 'online' : 'offline'}${attested[i] ? ', has attested' : ''}`);
    });
    const blocks = res.filter((r) => r.block).length, due = res.length * 2, got = res.reduce((a, r) => a + r.votes.length, 0);
    stat.replaceChildren(
      h('span', 'Slots done ', h('b', `${cur}/${SLOTS_PER_EPOCH}`)), h('span', 'Blocks ', h('b', `${blocks}`)), h('span', 'Empty slots ', h('b', `${res.length - blocks}`)),
      h('span', 'Attestations ', h('b', `${got} of ${due}`)), h('span', 'Participation ', h('b', due ? `${((got / due) * 100).toFixed(1)}%` : '-')),
      h('span', 'Online ', h('b', `${online.filter(Boolean).length} of ${N}`)));
    stepB.lastChild.textContent = cur >= SLOTS_PER_EPOCH ? 'Start next epoch' : 'Step one slot';
  }
  function setPlay(on) {
    playing = on;
    playB.replaceChildren(...btn(on ? 'Pause' : 'Play', null, { icon: on ? 'pause' : 'play' }).childNodes);
    clearInterval(timer);
    if (on) timer = setInterval(() => { if (visible) step(); }, TICK);
  }

  body.append(
    h('div.ep-top', playB, stepB, quartB, resetB),
    h('div.ep-h', 'Slots', eh), slotsEl,
    legend([['box', 'var(--good-soft)', 'Block proposed'], ['box', 'var(--bad-soft)', 'Empty slot'], ['outline', 'var(--accent)', 'Current slot and its validators']]),
    msg,
    h('div.ep-h', 'Validators', h('span', 'click to switch off or on')), valsEl,
    legend([['box', 'var(--good-soft)', 'Has attested this epoch'], ['outline', 'var(--border-2)', 'Offline']]),
    stat);
  setFoot(h('span', `A toy network of ${N} validators with committees of two. Mainnet has hundreds of thousands of validators and tens of thousands attest in every slot.`));
  start();
  const stopVis = onVisible(el, (v) => { visible = v; }, { once: false, threshold: 0.1 });
  return () => { clearInterval(timer); stopVis(); };
}
