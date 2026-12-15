// Reentrancy step-through: a bank and an attacker contract, both real bytecode run by lib/evm.js.
import { h, frame, css, btn, seg, status, reducedMotion } from '../ui/dom.js?v=99d03820';
import { reentrancyAttack, BANK, BANK_SRC } from '../lib/contracts.js?v=99d03820';
import { assemble } from '../lib/evm.js?v=99d03820';
import { formatUnits } from '../lib/eth.js?v=99d03820';

css('reentrancy-sim', `
.re-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; margin-top: 14px; }
@media (max-width: 720px) { .re-grid { grid-template-columns: 1fr; } }
.re-h { font: 700 14px var(--sans); color: var(--text-2); margin: 0 0 6px; }
.re-stack { display: flex; flex-direction: column-reverse; justify-content: flex-start; gap: 3px; min-height: 300px; padding: 8px; border: 1px dashed var(--border-2); border-radius: var(--r); background: var(--bg-2); }
.re-f { display: flex; justify-content: space-between; gap: 8px; padding: 4px 8px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface); font-size: 14px; }
.re-f.bank { background: var(--surface-2); }
.re-f.top { border-color: var(--accent); font-weight: 700; }
.re-f span { color: var(--muted); font-weight: 400; }
.re-nums { display: grid; gap: 8px; }
.re-n { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 10px; align-items: center; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); }
.re-n b { font: 700 18px var(--mono); color: var(--text); }
.re-n.ch b { color: var(--accent); }
.re-bar { grid-column: 1 / -1; height: 6px; border-radius: 1px; background: var(--surface-3); overflow: hidden; }
.re-bar i { display: block; height: 100%; background: var(--text-2); transition: width .2s var(--ease); }
.re-order { margin: 10px 0 0; padding-left: 22px; font-size: 14px; color: var(--text-2); }
.re-now { min-height: 4.6em; margin-top: 12px; padding: 10px 12px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface-2); font-size: 15px; }
.re-end { margin-top: 10px; min-height: 40px; }
`);

const ORDER = {
  vulnerable: ['Check: is the caller’s record above 0?', 'Send that much ether to the caller', 'Set the caller’s record to 0'],
  effects: ['Check: is the caller’s record above 0?', 'Set the caller’s record to 0', 'Send that much ether to the caller'],
  lock: ['If the lock is set, revert; else set it', 'Check the record, send the ether', 'Set the record to 0, clear the lock'],
};
const eth = (v) => `${formatUnits(v)} ETH`;

export default function reentrancySim(el) {
  const { body, setFoot } = frame(el, { title: 'Drain the bank', sub: 'Step through the attack, then switch the bank’s code' });
  let kind = 'vulnerable', run, i, timer = 0;
  const stackEl = h('div.re-stack'), nums = h('div.re-nums'), now = h('div.re-now', { 'aria-live': 'polite' }), end = h('div.re-end'), order = h('ol.re-order'), count = h('span.label');
  const stepB = btn('Step', () => { stop(); go(i + 1); }, { cls: 'btn-primary', icon: 'step' });
  const playB = btn('Run to the end', () => play(), { icon: 'play' });

  const label = (e) => (e.depth === 0 ? ['Attacker', 'attack()'] : e.to === BANK ? ['Bank', e.value ? `deposit ${eth(e.value)}` : 'withdraw()'] : ['Attacker', `receives ${eth(e.value)}`]);
  const say = (e, entry) => {
    const rec = eth(e.state.record);
    if (e.type === 'call') {
      if (e.depth === 0) return `The attacker’s owner calls the attacker contract and sends it ${eth(e.value)}.`;
      if (e.to === BANK) return e.value ? `The attacker deposits ${eth(e.value)} in the bank.` : `The attacker calls withdraw (entry ${entry}). The bank’s record for it says ${rec}.`;
      return `The bank sends ${eth(e.value)} to the attacker. The attacker’s code runs now, and the record says ${rec}.`;
    }
    if (e.type === 'store') return e.state.record ? `The bank writes the attacker’s record: ${rec}.` : 'The bank sets the attacker’s record to 0.';
    if (e.type === 'revert') return kind === 'lock' ? 'The bank reverts this entry: the lock is still set.' : 'The bank reverts this entry: the record is already 0.';
    return e.depth === 0 ? 'The transaction ends.' : `${e.to === BANK ? 'The bank’s call' : 'The attacker’s code'} finishes and returns to its caller.`;
  };

  function go(n) {
    const ev = run.events;
    i = Math.max(0, Math.min(ev.length - 1, n));
    const frames = []; let entry = 0;
    for (let j = 0; j <= i; j++) { const e = ev[j]; if (e.type === 'call') { frames.push(e); if (e.to === BANK && !e.value) entry++; } else if (e.type !== 'store') frames.pop(); }
    const e = ev[i], prev = i ? ev[i - 1].state : e.state, s0 = ev[0].state, total = s0.bank + s0.attacker;
    stackEl.replaceChildren(...(frames.length ? frames.map((f, j) => { const [who, what] = label(f); return h(`div.re-f${f.to === BANK ? '.bank' : ''}${j === frames.length - 1 ? '.top' : ''}`, `${j + 1}. ${who}`, h('span', what)); }) : [h('span.label', 'Empty: the transaction is over.')]));
    const num = (k, text) => h(`div.re-n${e.state[k] !== prev[k] ? '.ch' : ''}`, h('span', text), h('b', eth(e.state[k])), h('div.re-bar', h('i', { style: { width: `${Number(e.state[k] * 100n / total)}%` } })));
    nums.replaceChildren(num('bank', 'Ether the bank holds'), num('attacker', 'Ether the attacker contract holds'), num('record', 'Bank’s record for the attacker'));
    now.textContent = say(e, entry);
    count.textContent = `Step ${i + 1} of ${ev.length} · call depth ${frames.length}`;
    const done = i === ev.length - 1, last = ev[ev.length - 1].state;
    stepB.disabled = playB.disabled = done;
    end.replaceChildren(...(done ? [last.bank === 0n
      ? status(false, `The attacker put in ${eth(s0.attacker)} and holds ${eth(last.attacker)}. The bank is empty: the other depositors lost ${eth(s0.bank)}.`)
      : status(true, `The second entry reverted. The attacker got back only its own ${eth(last.attacker)}; the bank still holds ${eth(last.bank)}.`)] : []));
  }
  function stop() { clearInterval(timer); timer = 0; }
  function play() {
    stop();
    if (reducedMotion()) return go(run.events.length - 1);
    timer = setInterval(() => { go(i + 1); if (i === run.events.length - 1) stop(); }, 320);
  }
  function load(k) {
    stop(); kind = k; run = reentrancyAttack(kind);
    order.replaceChildren(...ORDER[kind].map((t) => h('li', t)));
    setFoot(h('span', `Both contracts are real bytecode run by this site’s EVM: this bank is ${assemble(BANK_SRC[kind]).length} bytes. Its vault starts with ${eth(run.events[0].state.bank)} from two honest depositors.`));
    go(0);
  }

  body.append(
    h('div.row', h('span.label', 'Bank code'), seg([['vulnerable', 'Vulnerable'], ['effects', 'Update first'], ['lock', 'With a lock']], kind, load)),
    h('div.row', { style: { marginTop: '12px' } }, stepB, playB, btn('Reset', () => load(kind), { icon: 'reset' }), count),
    h('div.re-grid',
      h('div', h('div.re-h', 'Call stack (newest on top)'), stackEl),
      h('div', h('div.re-h', 'Balances'), nums, h('div.re-h', { style: { marginTop: '14px' } }, 'What this bank’s withdraw does, in order'), order)),
    now, end);
  load(kind);
  return stop;
}
