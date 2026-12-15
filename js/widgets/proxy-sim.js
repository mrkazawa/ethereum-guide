// Proxy and implementations: real bytecode in lib/evm.js. The proxy forwards with DELEGATECALL.
import { h, frame, css, btn, status } from '../ui/dom.js?v=99d03820';
import { proxyWorld, callTrace, PROXY, ADMIN, USER, IMPL, IMPL_SLOT, ADD_SIG } from '../lib/contracts.js?v=99d03820';
import { encodeCall } from '../lib/abi.js?v=99d03820';
import { addressFromPriv, toChecksum } from '../lib/eth.js?v=99d03820';
import { hexToBytes, bytesToHex } from '../lib/bytes.js?v=99d03820';

css('proxy-sim', `
.px-flow { display: grid; grid-template-columns: minmax(0, 1.5fr) auto minmax(0, 1fr); gap: 10px; align-items: stretch; margin: 14px 0; }
@media (max-width: 760px) { .px-flow { grid-template-columns: 1fr; } .px-hop { justify-self: center; } }
.px-box { border: 1px solid var(--border-2); border-radius: var(--r-lg); padding: 10px 12px; background: var(--surface); min-width: 0; }
.px-box h4 { margin: 0 0 2px; font: 700 15px var(--sans); color: var(--text); }
.px-box .ad { font: 14px var(--mono); color: var(--muted); overflow-wrap: anywhere; }
.px-hop { align-self: center; text-align: center; font: 14px var(--mono); color: var(--muted); padding: 4px 8px; border: 1px dashed var(--border-2); border-radius: var(--r); }
.px-hop.on { color: var(--accent); border-color: var(--accent); border-style: solid; font-weight: 700; }
.px-impls { display: grid; gap: 8px; }
.px-impl { border: 1px solid var(--border); border-radius: var(--r); padding: 8px 10px; background: var(--bg-2); font-size: 14px; color: var(--text-2); }
.px-impl.on { border-color: var(--accent); background: var(--accent-soft); color: var(--text); }
.px-impl b { display: block; color: var(--text); }
.px-impl code { font: 14px var(--mono); }
.px-t { width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 8px; }
.px-t th { text-align: left; font-weight: 700; color: var(--muted); padding: 3px 6px; }
.px-t td { padding: 6px; border-top: 1px solid var(--border); /* divider */ vertical-align: top; }
.px-t td.v { font-family: var(--mono); overflow-wrap: anywhere; }
.px-t tr.ch td.v { color: var(--accent); font-weight: 700; }
.px-t tr.bad td.v { color: var(--bad); font-weight: 700; }
.px-msg { min-height: 44px; }
`);

const LAYOUT = {
  v1: { name: 'v1', vars: ['owner', 'total'], does: 'add(n): total += n' },
  v2: { name: 'v2', vars: ['owner', 'total', 'calls'], does: 'add(n): total += n; calls += 1' },
  bad: { name: 'v2 (swapped)', vars: ['total', 'owner'], does: 'add(n): total += n' },
};
const word = (addr) => hexToBytes(addr.slice(2).padStart(64, '0'));

export default function proxySim(el) {
  const { body, setFoot } = frame(el, { title: 'One address, replaceable code', sub: 'Call through the proxy, then upgrade it' });
  const owner = addressFromPriv(1n);
  let world, impl, changed = new Set(), hop = false;
  const n = h('input.input.mono', { type: 'number', min: 0, max: 1000000, value: 5, 'aria-label': 'n', style: { width: '110px' } });
  const flow = h('div.px-flow'), msg = h('div.px-msg', { 'aria-live': 'polite' }), ups = h('div.row');
  const slotVal = (k) => world.get(PROXY).storage.get(k) || 0n;
  const fmtVal = (v, isAddr) => (isAddr ? (v >> 160n ? `0x${v.toString(16)}` : toChecksum('0x' + v.toString(16).padStart(40, '0'))) : v > 10n ** 12n ? `${v.toString().slice(0, 10)}… (${v.toString().length} digits)` : v.toLocaleString('en-US'));

  function paint() {
    const L = LAYOUT[impl], rows = [0n, 1n, 2n].map((k, i) => {
      const name = L.vars[i], v = slotVal(k), broken = impl === 'bad' && i < 2;
      return h(`tr${broken ? '.bad' : changed.has(k) ? '.ch' : ''}`, h('td', `slot ${k}`), h('td', name || '(unused)'), h('td.v', name === 'owner' ? fmtVal(v, true) : fmtVal(v)));
    });
    rows.push(h(`tr${changed.has(IMPL_SLOT) ? '.ch' : ''}`, h('td', `slot 0x${IMPL_SLOT.toString(16).slice(0, 4)}…${IMPL_SLOT.toString(16).slice(-4)}`), h('td', 'implementation'), h('td.v', '0x' + slotVal(IMPL_SLOT).toString(16).padStart(40, '0'))));
    flow.replaceChildren(
      h('div.px-box', h('h4', 'Proxy'), h('div.ad', `${PROXY} · this address never changes`),
        h('table.px-t', h('thead', h('tr', h('th', 'Storage'), h('th', `${L.name} reads it as`), h('th', 'Value'))), h('tbody', rows))),
      h(`div.px-hop${hop ? '.on' : ''}`, 'DELEGATECALL', h('br'), '→'),
      h('div.px-impls', Object.keys(IMPL).map((k) => h(`div.px-impl${k === impl ? '.on' : ''}`, h('b', `Implementation ${LAYOUT[k].name}`), h('code', LAYOUT[k].does), h('div', `Variables in slot order: ${LAYOUT[k].vars.join(', ')}`), h('div', `Own storage: ${world.get(IMPL[k]).storage.size ? 'changed' : 'empty'}`)))));
    ups.replaceChildren(h('span.label', 'Admin key:'), ...Object.keys(IMPL).map((k) => btn(`Upgrade to ${LAYOUT[k].name}`, () => upgrade(k), { cls: 'btn-sm', disabled: k === impl })));
  }
  const send = (caller, calldata) => {
    const before = new Map(world.get(PROXY).storage), r = callTrace({ world, to: PROXY, caller, calldata, gas: 1000000 });
    world = r.world;
    changed = new Set([0n, 1n, 2n, IMPL_SLOT].filter((k) => (before.get(k) || 0n) !== slotVal(k)));
    hop = r.events.some((e) => e.delegate);
    return r;
  };
  function add() {
    const v = Math.floor(Number(n.value));
    if (!(v >= 0 && v <= 1e6)) { msg.replaceChildren(status(false, 'Type a whole number from 0 to 1,000,000.')); return; }
    const data = encodeCall(ADD_SIG, [BigInt(v)]), r = send(USER, data);
    const what = impl === 'bad' ? `The new code thinks total lives in slot 0, so it added ${v} to the owner’s address. The owner is now a different account.` : `The proxy’s slot 1 changed${impl === 'v2' ? ' and slot 2 counted the call' : ''}; the implementation’s own storage stayed empty.`;
    msg.replaceChildren(status(r.result.success && impl !== 'bad', `Calldata 0x${bytesToHex(data).slice(0, 8)}… went to the proxy, which ran the code of ${LAYOUT[impl].name} on its own storage. ${what}`));
    paint();
  }
  function upgrade(k) {
    send(ADMIN, word(IMPL[k])); impl = k;
    msg.replaceChildren(status(k !== 'bad', `The admin wrote ${IMPL[k]} into the implementation slot. Address and stored values are the same${k === 'bad' ? ', but this code expects total in slot 0 and owner in slot 1: it now misreads both.' : '; the next call runs the new code.'}`));
    paint();
  }
  function reset() { world = proxyWorld(owner); impl = 'v1'; changed = new Set(); hop = false; n.value = 5; msg.replaceChildren(); paint(); }

  body.append(
    h('div.row', h('span.label', 'User calls'), h('code', 'add('), n, h('code', ')'), btn('Call the proxy', add, { cls: 'btn-primary' }), h('span.grow'), btn('Reset', reset, { cls: 'btn-sm', icon: 'reset' })),
    h('div.row', { style: { marginTop: '10px' } }, ups),
    flow, msg);
  setFoot(h('span', 'Proxy and implementations are real bytecode run by this site’s EVM. The owner is the toy address of private key 1.'));
  reset();
}
