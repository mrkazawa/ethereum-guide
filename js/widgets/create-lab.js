// Contract address lab: CREATE (sender + nonce), CREATE2 (creator + salt + init code), and init code → runtime code.
// opts: {"tab":"create"} (create | create2 | init)
import { h, frame, css, btn, seg, out, status, legend, fmt, debounce } from '../ui/dom.js?v=99d03820';
import { bytesToHex, hexToBytes, concat, bigToBytes } from '../lib/bytes.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import * as rlp from '../lib/rlp.js?v=99d03820';
import { toChecksum, createAddress, create2Address } from '../lib/eth.js?v=99d03820';
import { execute, disassemble } from '../lib/evm.js?v=99d03820';

css('create-lab', `
.cl-in { display: grid; gap: 10px; margin-top: 12px; }
.cl-nonce { display: flex; gap: 6px; }
.cl-nonce .input { max-width: 140px; }
.cl-in .textarea { min-height: 70px; word-break: break-all; }
.cl-steps { display: grid; gap: 12px; margin: 16px 0 0; padding: 0; list-style: none; }
.cl-steps li { margin: 0; display: grid; gap: 4px; }
.cl-steps .lab { font-size: 14px; color: var(--text-2); }
.cl-hex { font: 14px/1.9 var(--mono); word-break: break-all; padding: 5px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); color: var(--muted); }
.cl-hex span { color: var(--c); background: color-mix(in srgb, var(--c) 12%, transparent); padding: 2px 1px; border-radius: 2px; margin-right: 2px; }
.cl-hex b { color: var(--accent); background: var(--accent-soft); padding: 2px 1px; border-radius: 2px; font-weight: 700; }
.cl-steps .out.res { border-color: var(--accent-fill); color: var(--accent); font-size: 15px; }
.cl-asm { font: 14px/1.6 var(--mono); padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); color: var(--text); max-height: 230px; overflow: auto; white-space: pre; }
.cl-asm i { font-style: normal; color: var(--muted); }
.cl-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .cl-two { grid-template-columns: 1fr; } }
`);

const SENDER = '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf';
// PUSH1 8, PUSH1 10, PUSH0, CODECOPY, PUSH1 8, PUSH0, RETURN, then the 8 bytes of runtime code it copies out
const INIT = '0x6008600a5f3960085ff3602a5f5260205ff3';
const C = { len: 'var(--f-len)', addr: 'var(--f-addr)', id: 'var(--f-id)', type: 'var(--f-type)', data: 'var(--f-data)' };
const parts = (list) => h('div.cl-hex', list.map(([c, bytes]) => h('span', { style: { '--c': C[c] } }, bytesToHex(bytes))));
const tail = (hash) => h('div.cl-hex', bytesToHex(hash.subarray(0, 12)), h('b', bytesToHex(hash.subarray(12))));
const step = (label, node) => h('li', h('span.lab', label), node);
const asm = (code) => h('div.cl-asm', disassemble(code).slice(0, 60).map((i) => [h('i', String(i.pc).padStart(3, ' ') + '  '), i.name + (i.arg ? ' ' + i.arg : '') + '\n']));

export default function createLab(el, opts = {}) {
  const { body } = frame(el, { title: 'Contract address lab', sub: 'Change the nonce, the salt or the code and watch the address.' });
  let tab = ['create', 'create2', 'init'].includes(opts.tab) ? opts.tab : 'create';

  const inp = (value, label, extra = {}) => h('input.input.mono', { value, spellcheck: false, autocomplete: 'off', autocapitalize: 'off', 'aria-label': label, ...extra });
  const sender = inp(SENDER, 'Address'), nonce = inp('0', 'Nonce', { inputmode: 'numeric' }), salt = inp('0', 'Salt', {});
  const init = h('textarea.textarea.mono', { spellcheck: false, rows: 2, 'aria-label': 'Init code in hex' }, INIT);
  init.value = INIT;
  const fSender = h('div.field', h('label'), sender), fInit = h('div.field', h('label', 'Init code (hex)'), init);
  const fNonce = h('div.field', h('label', 'Nonce of the sender (it grows by 1 with every transaction)'), h('div.cl-nonce', nonce, btn('Next nonce', () => { const n = /^\d+$/.test(nonce.value.trim()) ? BigInt(nonce.value.trim()) + 1n : 0n; nonce.value = String(n); draw(); }, { icon: 'plus' })));
  const fSalt = h('div.field', h('label', 'Salt (a number, or 0x hex up to 32 bytes)'), salt);
  const err = h('div.w-error', { role: 'alert' }), res = h('div', { 'aria-live': 'polite' });
  const tabs = seg([['create', 'CREATE'], ['create2', 'CREATE2'], ['init', 'Run the init code']], tab, (v) => { tab = v; draw(); });
  const resetB = btn('Reset', () => { sender.value = SENDER; nonce.value = '0'; salt.value = '0'; init.value = INIT; draw(); }, { icon: 'reset', cls: 'btn-sm' });
  body.append(h('div.row', tabs, h('span.grow'), resetB), h('div.cl-in', fSender, fNonce, fSalt, fInit), err, res);

  const need = (ok, input, msg) => { if (!ok) { input.classList.add('bad'); throw new Error(msg); } };
  const draw = () => {
    fSender.hidden = tab === 'init'; fNonce.hidden = tab !== 'create'; fSalt.hidden = tab !== 'create2'; fInit.hidden = tab === 'create';
    fSender.firstChild.textContent = tab === 'create' ? 'Sender (the account that sends the creating transaction)' : 'Creator (the contract that runs CREATE2)';
    err.textContent = ''; res.replaceChildren();
    for (const i of [sender, nonce, salt, init]) i.classList.remove('bad');
    try {
      const steps = h('ol.cl-steps');
      const a = sender.value.trim(), code = () => { let c; try { c = hexToBytes(init.value); } catch { c = null; } need(c && c.length, init, 'Init code: type hex bytes, two characters per byte, such as 0x6008….'); return c; };
      if (tab !== 'init') need(/^0x[0-9a-f]{40}$/i.test(a), sender, 'The address is 0x followed by 40 hex characters.');
      if (tab === 'create') {
        const t = nonce.value.trim().replace(/[,_]/g, '');
        need(/^\d{1,19}$/.test(t), nonce, 'The nonce is a whole number: 0, 1, 2, …');
        const n = BigInt(t), enc = rlp.encode([hexToBytes(a), n]), ne = rlp.encode(n), head = enc.length - 21 - ne.length, hash = keccak256(enc);
        steps.append(
          step('1. RLP-encode the list [sender, nonce]', h('div', parts([['len', enc.subarray(0, head)], ['len', enc.subarray(head, head + 1)], ['addr', enc.subarray(head + 1, head + 21)], ['id', ne]]),
            legend([['box', C.len, 'RLP length prefixes'], ['box', C.addr, 'sender'], ['box', C.id, n ? 'nonce' : 'nonce 0 (RLP writes zero as 80)']]))),
          step('2. Keccak-256 of those bytes; keep the last 20', tail(hash)),
          step(`3. The address of the contract this sender creates at nonce ${t}`, out(toChecksum(createAddress(a, n)), 'res')));
      } else if (tab === 'create2') {
        const c = code(), s = salt.value.trim();
        need(/^(\d{1,77}|0x[0-9a-f]{1,64})$/i.test(s) && BigInt(s) < 1n << 256n, salt, 'The salt is a number below 2^256: decimal digits, or 0x and up to 64 hex characters.');
        const ch = keccak256(c), pre = concat(Uint8Array.of(0xff), hexToBytes(a), bigToBytes(BigInt(s)), ch), hash = keccak256(pre);
        steps.append(
          step(`1. Keccak-256 of the init code (${fmt(c.length)} bytes)`, parts([['data', ch]])),
          step('2. Join four parts: 85 bytes', h('div', parts([['type', pre.subarray(0, 1)], ['addr', pre.subarray(1, 21)], ['id', pre.subarray(21, 53)], ['data', ch]]),
            legend([['box', C.type, 'the byte ff'], ['box', C.addr, 'creator'], ['box', C.id, 'salt'], ['box', C.data, 'hash of the init code']]))),
          step('3. Keccak-256 of those bytes; keep the last 20', tail(hash)),
          step('4. The address, known before anything is deployed', out(toChecksum(create2Address(a, BigInt(s), c)), 'res')));
      } else {
        const c = code(), r = execute({ code: c, gas: 1000000, maxSteps: 20000 }), rt = r.returnData, at = bytesToHex(c).indexOf(bytesToHex(rt));
        steps.append(step(`1. The init code: ${fmt(c.length)} bytes, run once`, h('div.cl-two', asm(c),
          h('div.cl-hex', r.success && rt.length && at >= 0 && at % 2 === 0 ? [bytesToHex(c).slice(0, at), h('b', bytesToHex(rt)), bytesToHex(c).slice(at + rt.length * 2)] : bytesToHex(c)))));
        if (!r.success) steps.append(step('2. It fails', status(false, `The init code ended with ${r.error === 'revert' ? 'REVERT' : 'an error (' + r.error + ')'}: no contract is created and the address stays empty.`)));
        else if (!rt.length) steps.append(step('2. It returns nothing', status(false, 'The init code ended without RETURN data, so an account with no code is created. End it with RETURN over the runtime code.')));
        else {
          const run = execute({ code: rt, gas: 1000000, maxSteps: 20000 });
          steps.append(
            step(`2. RETURN hands back ${fmt(rt.length)} bytes: the runtime code, stored at the new address for good`, h('div.cl-two', asm(rt), out('0x' + bytesToHex(rt)))),
            step('3. Storing it costs 200 gas per byte', out(`${fmt(rt.length)} × 200 = ${fmt(rt.length * 200)} gas${rt.length > 24576 ? ' (over the 24,576-byte limit: creation fails)' : ''}`)),
            step('4. A later call runs only the runtime code. Called with no data, it', out(run.success ? (run.returnData.length ? 'returns 0x' + bytesToHex(run.returnData) : 'stops without returning data') : `fails (${run.error})`)));
          if (rt[0] === 0xef) steps.append(step('', status(false, 'Runtime code may not start with the byte ef: this creation would fail.')));
        }
      }
      res.append(steps);
    } catch (e) { err.textContent = e.message === 'Step limit reached' ? 'The init code runs too long for this demo (20,000 steps).' : e.message; }
  };

  const onEdit = debounce(draw, 120);
  for (const i of [sender, nonce, salt, init]) i.addEventListener('input', onEdit);
  draw();
}
