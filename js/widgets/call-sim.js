// Call simulator: contract A calls contract B with CALL, STATICCALL or DELEGATECALL, on the library EVM.
// Everything shown (msg.sender, storage, the call's result, gas) is read from the finished run.
// opts: {"kind":"DELEGATECALL","reverts":true}
import { h, frame, css, btn, seg, status, fmt } from '../ui/dom.js?v=99d03820';
import { runCall, callerSrc, calleeSrc, USER, A, B, KINDS } from '../lib/callsim.js?v=99d03820';

css('call-sim', `
.cs-ctl { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.cs-ctl .seg button { min-height: 40px; }
.cs-path { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 14px 0; font-size: 14px; color: var(--text-2); }
.cs-path b { padding: 5px 9px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--bg); color: var(--text); font-weight: 400; }
.cs-path b code { color: var(--muted); }
.cs-path .via { font: 700 14px var(--mono); color: var(--accent); }
.cs-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 720px) { .cs-two { grid-template-columns: 1fr; } }
.cs-c { border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--bg-2); padding: 10px; display: grid; gap: 8px; align-content: start; }
.cs-c.on { border-color: var(--accent-fill); }
.cs-c h4 { margin: 0; font: 700 15px var(--sans); color: var(--text); display: flex; flex-wrap: wrap; gap: 6px 10px; justify-content: space-between; }
.cs-c h4 code { font-weight: 400; color: var(--muted); }
.cs-c pre { margin: 0; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); font: 14px/1.5 var(--mono); color: var(--text); overflow-x: auto; }
.cs-lab { font: 700 14px var(--sans); color: var(--muted); }
.cs-st { display: grid; gap: 4px; font: 14px/1.5 var(--mono); color: var(--text); }
.cs-st div { padding: 4px 8px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); animation: fade .2s var(--ease) both; }
.cs-st div.byb { border-color: var(--accent-fill); background: var(--accent-soft); }
.cs-st div.gone { border-style: dashed; color: var(--muted); text-decoration: line-through; }
.cs-st span { font-family: var(--sans); color: var(--text-2); text-decoration: none; display: inline-block; }
.cs-st .none { border-style: dashed; color: var(--muted); font-family: var(--sans); }
.cs-facts { margin: 14px 0 0; }
.cs-facts dd { color: var(--text); font-weight: 700; }
.cs-facts dd code { font-weight: 400; }
.cs-sum { margin-top: 12px; }
`);

const NAME = { [USER]: 'the user', [A]: 'contract A', [B]: 'contract B' };
const sh = (a) => '0x…' + a.slice(-2);
const who = (a) => [NAME[a] + ' ', h('code', sh(a))];
const TEXT = {
  CALL: 'CALL: B’s code ran on B’s own storage, and saw contract A as msg.sender.',
  STATICCALL: 'STATICCALL: B’s code ran read-only. Its first SSTORE is forbidden, so the call failed and used up all the gas it was given.',
  DELEGATECALL: 'DELEGATECALL: B’s code ran on A’s storage, and still saw the user as msg.sender. B’s own storage was never touched.',
};

export default function callSim(el, opts = {}) {
  const { body } = frame(el, { title: 'Call simulator', sub: 'Pick the kind of call, then make B revert.', tag: 'Runs on the EVM' });
  let kind = KINDS.includes(opts.kind) ? opts.kind : 'CALL', reverts = !!opts.reverts;
  const kindSeg = seg(KINDS.map((k) => [k, k]), kind, (v) => { kind = v; draw(); });
  const endSeg = seg([['ret', 'B returns'], ['rev', 'B reverts']], reverts ? 'rev' : 'ret', (v) => { reverts = v === 'rev'; draw(); });
  const path = h('div.cs-path'), two = h('div.cs-two'), facts = h('dl.kv.cs-facts'), sum = h('div.cs-sum', { 'aria-live': 'polite' });
  body.append(h('div.cs-ctl', kindSeg, endSeg, h('span.grow'), btn('Reset', () => { kind = 'CALL'; reverts = false; kindSeg.set(kind); endSeg.set('ret'); draw(); }, { icon: 'reset', cls: 'btn-sm' })), path, two, facts, sum);

  const draw = () => {
    const r = runCall(kind, reverts), ok = r.result === 1n, target = r.storageOf;
    path.replaceChildren(h('b', 'User ', h('code', sh(USER))), 'sends a transaction to', h('b', 'A ', h('code', sh(A))), h('span.via', `${kind} →`), h('b', 'B ', h('code', sh(B))));
    const slotNote = { 0: 'msg.sender, written by B’s code', 1: '42, written by B’s code', 2: 'written by A before the call', 3: 'the call’s result, written by A' };
    const card = (addr, name, src, store) => {
      const rows = Object.entries(store).map(([k, v]) => h(`div${k < 2 ? '.byb' : ''}`, `slot ${k} = 0x${v.toString(16)} `, h('span', slotNote[k])));
      if (!ok && addr === target) rows.unshift(...[0, 1].map((k) => h('div.gone', `slot ${k} `, h('span', r.calleeError === 'revert' ? 'written by B’s code, then undone by its REVERT' : 'never written: the static call failed first'))));
      if (!rows.length) rows.push(h('div.none', 'empty: nothing was written here'));
      return h(`div.cs-c${addr === target ? '.on' : ''}`, h('h4', name, h('code', addr === target ? 'B’s code works on this storage' : '')), h('pre', src),
        h('div.cs-lab', 'Storage after the transaction'), h('div.cs-st', rows));
    };
    two.replaceChildren(card(A, 'Contract A (the caller)', callerSrc(kind), r.A), card(B, 'Contract B (the callee)', calleeSrc(reverts), r.B));
    facts.replaceChildren(
      h('dt', 'msg.sender inside B’s code'), h('dd', who(r.sender)),
      h('dt', 'Storage B’s code used'), h('dd', who(target)),
      h('dt', 'What the call gave back to A'), h('dd', ok ? '1 (success)' : r.calleeError === 'revert' ? '0 (B reverted)' : '0 (B failed: it tried to write)'),
      h('dt', 'Gas A passed to B'), h('dd', `${fmt(r.given)} (all but 1/64 of what A had left)`),
      h('dt', 'Gas used by the whole transaction'), h('dd', fmt(r.gasUsed)));
    sum.replaceChildren(status(ok, ok ? TEXT[kind] : kind === 'STATICCALL' ? TEXT.STATICCALL + ' A carries on and its own write stays.'
      : `B reverted: its two writes${kind === 'DELEGATECALL' ? ' (to A’s storage)' : ''} are undone and the gas it did not use comes back. A got 0, carries on, and its own write to slot 2 stays.`));
  };
  draw();
}
