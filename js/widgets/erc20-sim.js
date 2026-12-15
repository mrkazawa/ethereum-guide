// ERC-20 simulator: three users and one exchange contract share a token's balance table.
import { h, frame, css, btn, seg, status } from '../ui/dom.js?v=99d03820';
import { Token, MAX_UINT } from '../lib/contracts.js?v=99d03820';
import { encodeCall, encodeWords, selector, eventTopic } from '../lib/abi.js?v=99d03820';
import { addressFromPriv, createAddress, toChecksum, parseUnits, formatUnits } from '../lib/eth.js?v=99d03820';
import { bytesToHex } from '../lib/bytes.js?v=99d03820';

css('erc20-sim', `
.e20-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; }
@media (max-width: 760px) { .e20-grid { grid-template-columns: 1fr; } }
.e20-form { display: grid; gap: 12px; align-content: start; }
.e20-form .row > .field { flex: 1 1 120px; }
.e20-t { width: 100%; border-collapse: collapse; font-size: 15px; }
.e20-t th { text-align: left; font-weight: 700; font-size: 14px; color: var(--muted); padding: 4px 8px; }
.e20-t td { padding: 7px 8px; border-top: 1px solid var(--border); /* divider */ }
.e20-t td + td, .e20-t th + th { text-align: right; font-family: var(--mono); }
.e20-t th + th { font-family: var(--sans); }
.e20-t tr.on td { background: var(--accent-soft); }
.e20-t td.ch { color: var(--accent); font-weight: 700; }
.e20-t small { display: block; font: 14px var(--mono); color: var(--muted); }
.e20-data { font: 14px/1.5 var(--mono); border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); padding: 8px 10px; overflow-x: auto; white-space: nowrap; }
.e20-data div { display: flex; gap: 12px; }
.e20-data span { color: var(--muted); font-family: var(--sans); }
.e20-data b { color: var(--f-type); font-weight: 400; }
.e20-log { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; font-size: 14px; max-height: 150px; overflow-y: auto; }
.e20-log li { padding: 5px 8px; border: 1px solid var(--border); border-radius: var(--r); font-family: var(--mono); overflow-wrap: anywhere; }
.e20-h { font: 700 14px var(--sans); color: var(--text-2); margin: 14px 0 6px; }
`);

const DEC = 6, SYM = 'TKN';
const SIG = { transfer: 'transfer(address,uint256)', approve: 'approve(address,uint256)', transferFrom: 'transferFrom(address,address,uint256)' };
const EV = { Transfer: 'Transfer(address,address,uint256)', Approval: 'Approval(address,address,uint256)' };

export default function erc20Sim(el) {
  const { body, setFoot } = frame(el, { title: 'One token, one table', sub: 'Send calls to the token contract and watch its table' });
  const users = ['Ana', 'Ben', 'Cho'].map((name, i) => ({ name, addr: addressFromPriv(BigInt(i + 1)) }));
  const dex = { name: 'Exchange', addr: createAddress(users[0].addr, 0), contract: true };
  const all = [...users, dex], name = (a) => all.find((x) => x.addr === a).name;
  const tokenAddr = createAddress(users[0].addr, 1);
  const start = () => new Token([[users[0].addr, parseUnits('100', DEC)], [users[1].addr, parseUnits('50', DEC)]]);
  let token = start(), caller = users[0].addr, fn = 'transfer', changed = new Set();
  const show = (v) => (v === MAX_UINT ? 'unlimited' : formatUnits(v, DEC));

  const callerSeg = seg(all.map((x) => [x.addr, x.name]), caller, (v) => { caller = v; fn = v === dex.addr ? 'transferFrom' : fn === 'transferFrom' ? 'transfer' : fn; layout(); });
  const fnSeg = h('div');
  const pick = (label, list) => { const sel = h('select.input', { 'aria-label': label }, list.map((x) => h('option', { value: x.addr }, x.name))); return { sel, field: h('div.field', h('label', label), sel) }; };
  const from = pick('From', users), to = pick('To', all);
  const amount = h('input.input.mono', { value: '25', inputmode: 'decimal', 'aria-label': `Amount in ${SYM}`, on: { input: () => preview() } });
  const amountField = h('div.field', h('label', `Amount (${SYM})`), amount);
  const maxB = btn('Unlimited', () => { amount.value = 'unlimited'; preview(); }, { cls: 'btn-sm', title: 'The largest 256-bit number' });
  const msg = h('div', { 'aria-live': 'polite' });
  const data = h('div.e20-data'), table = h('table.e20-t'), log = h('ul.e20-log');
  from.sel.addEventListener('change', () => preview()); to.sel.addEventListener('change', () => preview());

  const read = () => {
    const raw = amount.value.trim().toLowerCase();
    const v = raw === 'unlimited' && fn === 'approve' ? MAX_UINT : parseUnits(raw, DEC);
    return fn === 'transfer' ? [to.sel.value, v] : fn === 'approve' ? [dex.addr, v] : [from.sel.value, to.sel.value, v];
  };
  function preview() {
    let args;
    try { args = read(); amount.classList.remove('bad'); }
    catch { amount.classList.add('bad'); data.replaceChildren(h('span', `Type an amount such as 25 or 0.5 (at most ${DEC} decimals).`)); return null; }
    const words = encodeWords(SIG[fn], args);
    data.replaceChildren(
      h('div', h('span', 'to'), `${toChecksum(tokenAddr)}`, h('span', 'the token contract')),
      h('div', h('span', 'value'), '0', h('span', 'no ether moves')),
      h('div', h('span', 'data'), h('b', bytesToHex(selector(SIG[fn]))), h('span', SIG[fn])),
      ...words.map((w, i) => h('div', h('span', 'data'), bytesToHex(w.w), h('span', i === words.length - 1 ? (args[i] === MAX_UINT ? 'amount = 2²⁵⁶ − 1' : `amount = ${args[i].toLocaleString('en-US')}`) : fn === 'transferFrom' ? ['from', 'to'][i] : fn === 'approve' ? 'spender' : 'to'))));
    data.dataset.hex = bytesToHex(encodeCall(SIG[fn], args));
    return args;
  }
  function layout() {
    const opts = caller === dex.addr ? [['transferFrom', 'transferFrom']] : [['transfer', 'transfer'], ['approve', 'approve']];
    fnSeg.replaceChildren(seg(opts, fn, (v) => { fn = v; layout(); }));
    from.field.hidden = fn !== 'transferFrom';
    to.field.hidden = fn === 'approve';
    maxB.hidden = fn !== 'approve';
    if (fn !== 'approve' && amount.value === 'unlimited') amount.value = '25';
    if (fn === 'transfer' && to.sel.value === caller) to.sel.value = all.find((x) => x.addr !== caller).addr;
    preview(); paint();
  }
  function paint() {
    table.replaceChildren(
      h('thead', h('tr', h('th', 'Account'), h('th', 'Balance'), h('th', 'Exchange may move'))),
      h('tbody', all.map((x) => h(`tr${x.addr === caller ? '.on' : ''}`,
        h('td', x.name, x.contract ? ' (contract)' : '', h('small', `${x.addr.slice(0, 8)}…${x.addr.slice(-4)}`)),
        h(`td${changed.has('b' + x.addr) ? '.ch' : ''}`, show(token.balanceOf(x.addr))),
        h(`td${changed.has('a' + x.addr) ? '.ch' : ''}`, x.contract ? '' : show(token.allowance(x.addr, dex.addr)))))));
    log.replaceChildren(...(token.logs.length ? token.logs.map((l, i) => h('li', `#${i + 1} ${l.event}(${name(l.args[0])}, ${name(l.args[1])}, ${show(l.args[2])})`)).reverse() : [h('li', { style: { color: 'var(--muted)', fontFamily: 'var(--sans)' } }, 'No events yet.')]));
  }
  function send() {
    const args = preview();
    if (!args) { msg.replaceChildren(status(false, 'Not sent: the amount is not a number.')); return; }
    const before = all.map((x) => [token.balanceOf(x.addr), token.allowance(x.addr, dex.addr)]);
    try {
      token[fn](caller, ...args);
      msg.replaceChildren(status(true, `${name(caller)} called ${fn}: the table changed and ${fn === 'approve' ? 'an Approval' : 'a Transfer'} event was logged.`));
    } catch (e) {
      msg.replaceChildren(status(false, `Reverted: ${e.message}. Nothing in the table changed.`));
    }
    changed = new Set(all.flatMap((x, i) => [token.balanceOf(x.addr) !== before[i][0] && 'b' + x.addr, token.allowance(x.addr, dex.addr) !== before[i][1] && 'a' + x.addr]).filter(Boolean));
    paint();
  }
  const reset = () => { token = start(); changed = new Set(); msg.replaceChildren(); amount.value = '25'; layout(); };

  body.append(h('div.e20-grid',
    h('div.e20-form',
      h('div.field', h('label', 'Who sends the transaction'), callerSeg),
      h('div.field', h('label', 'Function'), fnSeg),
      h('div.row', from.field, to.field),
      h('div.row', { style: { alignItems: 'end' } }, amountField, maxB),
      h('div.row', btn('Send transaction', send, { cls: 'btn-primary' }), btn('Reset', reset, { icon: 'reset' })),
      msg),
    h('div', h('div.e20-h', { style: { marginTop: 0 } }, `Storage of the ${SYM} contract`), table,
      h('div.e20-h', 'Event log'), log)),
    h('div.e20-h', 'The transaction this sends'), data);
  setFoot(h('span', `${SYM} has ${DEC} decimals, so 25 ${SYM} is written as 25,000,000. Topic 0 of every Transfer event: 0x${bytesToHex(eventTopic(EV.Transfer)).slice(0, 8)}…`));
  layout();
}
