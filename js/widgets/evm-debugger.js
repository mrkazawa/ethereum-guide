// EVM debugger: write assembly, then run it one opcode at a time with real gas costs.
// opts: {"preset":"add"} | {"presets":"add,loop,store"} to limit the buttons | {"code":"PUSH1 2 …","gas":100000}
import { h, frame, css, btn, status, fmt, short, debounce } from '../ui/dom.js?v=99d03820';
import { bytesToHex } from '../lib/bytes.js?v=99d03820';
import { EVM, assemble, disassemble } from '../lib/evm.js?v=99d03820';

css('evm-debugger', `
.ed-presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.ed-presets button.on { border-color: var(--text-2); color: var(--text); background: var(--surface-3); }
.ed-top { display: grid; grid-template-columns: minmax(0, 1fr) 150px; gap: 12px; align-items: start; }
@media (max-width: 560px) { .ed-top { grid-template-columns: 1fr; } }
.ed-top .textarea { min-height: 150px; white-space: pre; overflow: auto; }
.ed-desc { font-size: 14px; color: var(--muted); margin: 8px 0 0; }
.ed-ops { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px; margin: 12px 0; max-height: 172px; overflow-y: auto; border-radius: var(--r-lg); background: var(--bg-2); border: 1px solid var(--border); position: relative; }
.ed-op { padding: 5px 8px; border-radius: var(--r); border: 1px solid var(--border-2); background: var(--surface); font: 14px/1.35 var(--mono); transition: background-color .15s var(--ease), border-color .15s var(--ease); }
.ed-op small { display: block; font-size: 14px; color: var(--muted); }
.ed-op b { font-weight: 700; color: var(--text); }
.ed-op.cur { background: var(--accent-soft); border-color: var(--accent-fill); outline: 1px solid var(--accent-fill); }
.ed-op.err { background: var(--bad-soft); border-color: var(--bad); outline: 1px solid var(--bad); animation: shake .3s; }
.ed-op.end { border-style: dashed; color: var(--muted); align-self: stretch; display: flex; align-items: center; }
.ed-main { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 260px); gap: 14px; }
@media (max-width: 720px) { .ed-main { grid-template-columns: 1fr; } }
.ed-explain { padding: 12px; border-radius: var(--r-lg); background: var(--bg-2); border: 1px solid var(--border); display: grid; gap: 8px; align-content: start; min-height: 190px; }
.ed-explain .opn { font: 700 16px var(--mono); color: var(--text); }
.ed-explain .opi { color: var(--text-2); font-size: 15px; }
.ed-explain .why { color: var(--text); font-size: 14px; font-weight: 700; }
.ed-gas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 4px; }
.ed-gas div { padding: 6px 8px; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); font-size: 14px; color: var(--muted); }
.ed-gas b { display: block; font: 700 16px/1.3 var(--mono); color: var(--text); }
.ed-h { margin: 0 0 6px; font: 700 14px var(--sans); color: var(--muted); display: flex; justify-content: space-between; gap: 8px; }
.ed-stack { min-height: 190px; }
.ed-stack .stack-item { display: flex; justify-content: space-between; gap: 8px; }
.ed-stack .stack-item.top { border-color: var(--accent-fill); }
.ed-stack .tag, .ed-none { font: 14px var(--sans); color: var(--muted); }
.ed-stack .ed-none { margin: auto; }
.ed-state { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 14px; }
@media (max-width: 720px) { .ed-state { grid-template-columns: 1fr; } }
.ed-box { padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); font: 14px/1.6 var(--mono); color: var(--text); min-height: 42px; overflow-x: auto; }
.ed-box .o { color: var(--muted); margin-right: 10px; user-select: none; }
.ed-box .row1 { white-space: nowrap; }
.ed-box .hit { background: var(--accent-soft); }
.ed-ctrl { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 14px; }
.ed-ctrl .btn { min-height: 44px; min-width: 44px; }
.ed-count { font: 14px var(--mono); color: var(--muted); margin-left: auto; }
.ed-result { margin-top: 12px; }
`);

const PRESETS = {
  add: ['Add two numbers', 'PUSH1 2\nPUSH1 3\nADD', 'Five bytes of code: two pushes and an ADD. Running off the end of the code is a STOP.'],
  loop: ['Count down', 'PUSH1 3\n:loop        ; a JUMPDEST named "loop"\nPUSH1 1\nSWAP1\nSUB          ; counter - 1\nDUP1\n@loop        ; push the position of :loop\nJUMPI        ; jump back while the counter is not 0\nSTOP', 'A loop is a jump backwards. JUMPI jumps only while the value under the target is not zero.'],
  store: ['Store and load', 'PUSH1 42\nPUSH0\nSSTORE       ; storage slot 0 = 42\nPUSH0\nSLOAD        ; read slot 0 back\nSTOP', 'Compare the cost of the SSTORE with every other step, then with the SLOAD of the same slot.'],
  hash: ['Hash bytes', 'PUSH5 0x68656c6c6f   ; the text "hello"\nPUSH0\nMSTORE       ; memory bytes 0..31\nPUSH1 5      ; length\nPUSH1 27     ; offset of the 5 bytes\nKECCAK256\nSTOP', 'MSTORE writes a full 32-byte word, so the five bytes sit at its right end, from offset 27.'],
  revert: ['Revert', 'PUSH1 1\nPUSH0\nSSTORE       ; storage slot 0 = 1\nPUSH1 0xee\nPUSH0\nMSTORE\nPUSH1 1      ; length\nPUSH1 31     ; offset\nREVERT       ; undo, and hand back 1 byte', 'Watch storage slot 0 on the last step: REVERT undoes the write but hands back its data.'],
  oog: ['Run out of gas', ':loop\n@loop\nJUMP         ; forever', 'An endless loop with a gas limit of 100. Press Run.', 100],
  log: ['Emit a log', 'PUSH1 0xab\nPUSH0\nMSTORE       ; the data: 32 bytes\nPUSH1 7      ; topic 0\nPUSH1 32     ; data length\nPUSH0        ; data offset\nLOG1\nSTOP', 'LOG1 records one topic and 32 bytes of data: 375 + 375 + 8 × 32 gas, plus the memory it reads.'],
};

const INFO = {
  STOP: 'End the run. Every change is kept.', ADD: 'Pop two values, push their sum.', MUL: 'Pop two values, push their product.', SUB: 'Pop a, then b. Push a − b.',
  DIV: 'Pop a, then b. Push a ÷ b, rounded down (0 if b is 0).', MOD: 'Pop a, then b. Push the remainder of a ÷ b.', EXP: 'Pop a, then b. Push a to the power b.',
  LT: 'Pop a, then b. Push 1 if a < b, else 0.', GT: 'Pop a, then b. Push 1 if a > b, else 0.', EQ: 'Pop two values. Push 1 if they are equal, else 0.', ISZERO: 'Pop a value. Push 1 if it is 0, else 0.',
  AND: 'Pop two values, push their bitwise AND.', OR: 'Pop two values, push their bitwise OR.', XOR: 'Pop two values, push their bitwise XOR.', NOT: 'Pop a value, push it with every bit flipped.',
  SHL: 'Pop a shift and a value. Push the value shifted left.', SHR: 'Pop a shift and a value. Push the value shifted right.',
  KECCAK256: 'Pop an offset and a length. Push the Keccak-256 hash of that range of memory.',
  ADDRESS: 'Push the address of the account this code runs for.', CALLER: 'Push the address that called this code (msg.sender).', ORIGIN: 'Push the address that signed the transaction.',
  CALLVALUE: 'Push the wei sent with this call.', CALLDATALOAD: 'Pop an offset. Push 32 bytes of calldata from there.', CALLDATASIZE: 'Push the length of the calldata.',
  CODESIZE: 'Push the length of this code.', CODECOPY: 'Pop a memory offset, a code offset and a length. Copy code into memory.', NUMBER: 'Push the block number.', TIMESTAMP: 'Push the block’s timestamp.', CHAINID: 'Push the chain ID.',
  POP: 'Throw away the top value.', MLOAD: 'Pop an offset. Push the 32 bytes of memory there.', MSTORE: 'Pop an offset and a value. Write the value to memory as 32 bytes.', MSTORE8: 'Pop an offset and a value. Write its lowest byte to memory.',
  SLOAD: 'Pop a slot number. Push the value stored in that slot.', SSTORE: 'Pop a slot number and a value. Write the value to permanent storage.',
  JUMP: 'Pop a position and continue from there. It must be a JUMPDEST.', JUMPI: 'Pop a position and a condition. Jump only if the condition is not 0.',
  PC: 'Push the position of this instruction.', MSIZE: 'Push the size of memory in bytes.', GAS: 'Push the gas left.', JUMPDEST: 'A marker: a place jumps may land on.', PUSH0: 'Push the number 0.',
  RETURN: 'Pop an offset and a length. End the run and hand back that range of memory.', REVERT: 'Pop an offset and a length. End the run, undo every change and hand back that range of memory.',
  INVALID: 'Not an instruction. The run fails.',
};
const info = (name) => {
  const m = name.match(/^(PUSH|DUP|SWAP|LOG)(\d+)$/), n = m && +m[2];
  if (!m || name === 'PUSH0') return INFO[name] || '';
  if (m[1] === 'PUSH') return `Push the next ${n} byte${n > 1 ? 's' : ''} of code as one number.`;
  if (m[1] === 'DUP') return n === 1 ? 'Copy the top value.' : `Copy value ${n} from the top onto the top.`;
  if (m[1] === 'SWAP') return `Swap the top value with the one ${n} below it.`;
  return `Pop an offset, a length and ${n} topic${n === 1 ? '' : 's'}. Record a log with that range of memory as data.`;
};
const num = (v) => '0x' + v.toString(16);
const HALT = { 'out of gas': 'the gas ran out', 'stack underflow': 'the instruction needs more values than the stack holds', 'stack overflow': 'the stack is full (1,024 values)' };
const MAX_RUN = 5000;

export default function evmDebugger(el, opts = {}) {
  const allowed = opts.presets ? String(opts.presets).split(',').map((x) => x.trim()).filter((k) => PRESETS[k]) : Object.keys(PRESETS);
  const { body, setFoot } = frame(el, { title: 'EVM debugger', sub: 'Step through the code and watch the stack and the gas.', tag: 'Real gas costs' });

  const presetBtns = h('div.ed-presets', allowed.map((k) => h('button.btn.btn-sm', { type: 'button', 'data-k': k, on: { click: () => setPreset(k) } }, PRESETS[k][0])));
  const ta = h('textarea.textarea.mono', { spellcheck: false, rows: 6, 'aria-label': 'Assembly code', autocapitalize: 'off', autocomplete: 'off' });
  const gasIn = h('input.input.mono', { inputmode: 'numeric', 'aria-label': 'Gas limit', autocomplete: 'off' });
  const desc = h('p.ed-desc'), err = h('div.w-error', { role: 'alert' });
  const ops = h('div.ed-ops', { 'aria-label': 'Bytecode' });
  const opn = h('div.opn'), opi = h('div.opi'), why = h('div.why');
  const gStep = h('b'), gUsed = h('b'), gLeft = h('b');
  const stackEl = h('div.stackcol.ed-stack'), depth = h('span');
  const memEl = h('div.ed-box'), stoEl = h('div.ed-box'), retEl = h('div.ed-box'), logEl = h('div.ed-box');
  const count = h('span.ed-count'), result = h('div.ed-result', { 'aria-live': 'polite' });
  const resetB = btn('Reset', () => go(0), { icon: 'reset' });
  const backB = btn('Back', () => go(n - 1), { icon: 'back' });
  const stepB = btn('Step', () => go(n + 1), { cls: 'btn-primary', icon: 'step' });
  const runB = btn('Run', () => go(n + MAX_RUN), { icon: 'play' });

  body.append(
    allowed.length > 1 ? presetBtns : null,
    h('div.ed-top', h('div.field', h('label', 'Assembly'), ta), h('div.field', h('label', 'Gas limit'), gasIn)),
    desc, err, ops,
    h('div.ed-main',
      h('div.ed-explain', opn, opi, why,
        h('div.ed-gas', h('div', 'This step', gStep), h('div', 'Gas used', gUsed), h('div', 'Gas left', gLeft))),
      h('div', h('div.ed-h', h('span', 'Stack (top first)'), depth), stackEl)),
    h('div.ed-ctrl', resetB, backB, stepB, runB, count),
    result,
    h('div.ed-state',
      h('div', h('div.ed-h', 'Memory (this call only)'), memEl), h('div', h('div.ed-h', 'Storage (permanent)'), stoEl),
      h('div', h('div.ed-h', 'Return data'), retEl), h('div', h('div.ed-h', 'Logs'), logEl)));
  setFoot(h('span', 'One instruction per word. ', h('code', 'PUSH 42'), ' picks its own size. ', h('code', ':name'), ' marks a JUMPDEST, ', h('code', '@name'), ' pushes its position, ', h('code', ';'), ' starts a comment.'));

  let code = null, ins = [], chips = [], vm = null, n = 0, last = null, gas = 100000, capped = false;

  const setPreset = (k) => {
    for (const b of presetBtns.children) b.classList.toggle('on', b.dataset.k === k);
    ta.value = PRESETS[k][1]; desc.textContent = PRESETS[k][2]; gasIn.value = String(PRESETS[k][3] || 100000);
    build();
  };

  // assemble the text; on an error keep the message on screen and switch the controls off
  const build = () => {
    err.textContent = ''; ta.classList.remove('bad'); gasIn.classList.remove('bad');
    code = null;
    const g = gasIn.value.replace(/[,_\s]/g, '');
    if (!/^\d+$/.test(g) || +g < 1 || +g > 16777216) { gasIn.classList.add('bad'); err.textContent = 'Gas limit: type a whole number from 1 to 16,777,216 (the most one transaction may use).'; }
    else {
      gas = +g;
      try {
        code = assemble(ta.value);
        if (!code.length) { code = null; err.textContent = 'Write at least one instruction, for example PUSH1 2.'; }
      } catch (e) {
        ta.classList.add('bad');
        err.textContent = 'Cannot assemble: ' + (e instanceof SyntaxError ? 'a PUSH value must be a decimal number or 0x hex.' : e.message + '. Check the spelling; each PUSH needs a value after it.');
      }
    }
    ins = code ? disassemble(code) : [];
    chips = ins.map((i) => h('div.ed-op', { title: `position ${i.pc}` },
      h('small', short(bytesToHex(code.subarray(i.pc, i.pc + i.size)).replace(/^(..)(?=.)/, '$1 '), 9)), h('b', i.name), i.arg && ' ' + short(i.arg, 7)));
    const end = h('div.ed-op.end', { title: `position ${code ? code.length : 0}` }, 'end');
    ops.replaceChildren(...chips, code ? end : h('span.ed-none', 'Nothing to run yet.'));
    chips.push(end);
    vm = null; n = 0; last = null; capped = false;
    if (code) vm = new EVM({ code, gas });
    paint();
  };

  // run to step `target`; going back means running again from the start
  const go = (target) => {
    if (!code) return;
    target = Math.max(0, target);
    const long = target - n >= MAX_RUN;
    if (target < n) { vm = new EVM({ code, gas }); n = 0; last = null; }
    while (n < target && !vm.done) {
      const top = vm.frame.stack[vm.frame.stack.length - 1];
      last = vm.step(); last.top = top; n++;
    }
    capped = long && !vm.done;
    paint();
  };

  const rows = (box, items, empty) => box.replaceChildren(...(items.length ? items : [h('span.ed-none', empty)]));
  const paint = () => {
    const on = !!code;
    for (const b of [resetB, backB, stepB, runB]) b.disabled = !on;
    if (!on) { opn.textContent = 'Not running'; opi.textContent = 'Fix the code above to run it.'; why.textContent = ''; for (const x of [gStep, gUsed, gLeft]) x.textContent = '–'; count.textContent = ''; result.replaceChildren(); stackEl.replaceChildren(h('div.ed-none', 'empty')); depth.textContent = ''; for (const b of [memEl, stoEl, retEl, logEl]) rows(b, [], '–'); return; }
    const done = vm.done, f = done ? vm.result.final : vm.frame, r = vm.result;
    backB.disabled = resetB.disabled = n === 0; stepB.disabled = runB.disabled = done;

    // bytecode strip: the instruction that just ran
    const at = last ? Math.max(0, ins.findIndex((i) => i.pc === last.pc)) : -1;
    const cur = last ? (last.pc >= code.length ? chips.length - 1 : at) : -1;
    chips.forEach((c, i) => { c.classList.toggle('cur', i === cur && !last.error); c.classList.toggle('err', i === cur && !!last.error); });
    if (cur >= 0) ops.scrollTop = chips[cur].offsetTop - 60;

    if (!last) { opn.textContent = 'Ready'; opi.textContent = 'Nothing has run yet. Press Step (or the → key) to run the first instruction.'; why.textContent = ''; }
    else {
      opn.textContent = last.pc >= code.length ? 'STOP (end of code)' : last.name + (ins[at]?.arg ? ' ' + ins[at].arg : '');
      opi.textContent = info(last.name);
      why.textContent = last.error ? '' : last.cold === true ? 'First touch of this slot in the transaction (cold): 2,100 of the gas is for that.' : last.cold === false ? 'This slot was already touched in this transaction (warm): no 2,100 first-touch charge.' : '';
    }
    gStep.textContent = last ? fmt(last.gas) : '–';
    gUsed.textContent = fmt(gas - f.gas); gLeft.textContent = fmt(f.gas);
    count.textContent = `step ${n}${done ? ' · finished' : ''}`;

    const st = f.stack, show = st.slice(-12);
    stackEl.replaceChildren(...show.map((v, i) => h(`div.stack-item${i === show.length - 1 ? '.top' : ''}`, { title: num(v) }, h('span', short(num(v), 10)), v < 10n ** 12n ? h('span.tag', v.toString()) : null)));
    if (!st.length) stackEl.append(h('div.ed-none', 'empty'));
    depth.textContent = st.length > 12 ? `${st.length} values, top 12 shown` : `${st.length} value${st.length === 1 ? '' : 's'}`;

    const mem = f.memory, mrows = [];
    for (let o = 0; o < mem.length && o < 256; o += 32) mrows.push(h('div.row1', h('span.o', '0x' + o.toString(16).padStart(2, '0')), bytesToHex(mem.subarray(o, o + 32)).replace(/(.{16})(?=.)/g, '$1 ')));
    if (mem.length > 256) mrows.push(h('div.ed-none', `… ${fmt(mem.length - 256)} more bytes`));
    rows(memEl, mrows, 'empty (0 bytes)');
    const hit = last && /^S(STORE|LOAD)$/.test(last.name) ? last.top : null;
    rows(stoEl, [...vm.world.get(f.address).storage].map(([k, v]) => h(`div.row1${k === hit ? '.hit' : ''}`, h('span.o', 'slot ' + short(num(k), 6)), short(num(v), 10), v < 10n ** 12n ? ` (${v})` : '')), done && !r.success ? 'empty: every write was undone' : 'empty: every slot is 0');
    rows(retEl, done && r.returnData.length ? [h('div', { style: { wordBreak: 'break-all' } }, '0x' + bytesToHex(r.returnData))] : [], done ? 'none' : 'set when the run ends');
    rows(logEl, (done ? r.logs : vm.logs).map((l, i) => h('div', { style: { wordBreak: 'break-all' } }, h('span.o', `log ${i}`), `topics [${l.topics.map(num).join(', ')}] data 0x${bytesToHex(l.data)}`)), done && !r.success && n ? 'none: a failed run keeps no logs' : 'none');

    result.replaceChildren();
    if (done) {
      const used = fmt(r.gasUsed);
      result.append(r.success ? status(true, `Finished. Gas used: ${used}${r.refund ? `, of which ${fmt(r.refund)} is refunded` : ''}. All changes are kept.`)
        : r.error === 'revert' ? status(false, `Reverted. Every change is undone, the unused gas (${fmt(gas - r.gasUsed)}) is returned, and the ${used} gas used is still paid for.`)
          : status(false, `Exceptional halt: ${HALT[r.error] || r.error}. Every change is undone and the whole gas limit (${fmt(gas)}) is consumed.`));
    } else if (capped) result.append(h('p.ed-desc', `Paused after ${fmt(n)} steps. Press Run to continue.`));
  };

  const onEdit = debounce(() => { for (const b of presetBtns.children) b.classList.remove('on'); desc.textContent = ''; build(); }, 300);
  ta.addEventListener('input', onEdit); gasIn.addEventListener('input', onEdit);
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('textarea, input') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(n + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(n - 1); }
  });

  if (opts.code) { ta.value = String(opts.code); gasIn.value = String(opts.gas || 100000); desc.textContent = opts.desc || ''; build(); }
  else setPreset(PRESETS[opts.preset] ? opts.preset : allowed[0] || 'add');
}
