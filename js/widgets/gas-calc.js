// Intrinsic gas calculator: what a transaction costs before its first opcode runs.
import { h, frame, css, seg, btn, legend, fmt } from '../ui/dom.js?v=99d03820';
import { hexToBytes } from '../lib/bytes.js?v=99d03820';
import { parseUnits, formatUnits } from '../lib/eth.js?v=99d03820';
import { intrinsicGas, G, TX_GAS_CAP } from '../lib/fees.js?v=99d03820';
import { TX_ERC20 } from '../lib/data.js?v=99d03820';

css('gas-calc', `
.gc-top { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.gc-check { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 15px; color: var(--text); cursor: pointer; }
.gc-check input { width: 20px; height: 20px; accent-color: var(--accent-fill); flex: none; }
.gc-al { margin: 4px 0 0; }
.gc-al summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-size: 15px; color: var(--text-2); }
.gc-al .row { align-items: flex-end; gap: 12px; padding-bottom: 8px; }
.gc-al .field { width: 150px; }
.gc-count { font-size: 14px; color: var(--muted); margin-top: 6px; min-height: 1.5em; }
.gc-total { display: flex; gap: 8px 28px; flex-wrap: wrap; margin: 18px 0 10px; }
.gc-total div { display: grid; gap: 2px; }
.gc-total small { font-size: 14px; color: var(--muted); }
.gc-total b { font: 700 24px/1.2 var(--mono); color: var(--text); }
.gc-bar { position: relative; height: 28px; display: flex; gap: 2px; margin-top: 4px; }
.gc-bar i { display: block; height: 100%; min-width: 2px; border-radius: 2px; background: var(--c); transition: flex-grow .2s var(--ease); }
.gc-bar u { position: absolute; top: -5px; bottom: -5px; width: 2px; background: linear-gradient(var(--text-2) 60%, transparent 0) 0 0 / 2px 7px repeat-y; transition: left .2s var(--ease); }
.gc-table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 14px; }
.gc-table td { padding: 7px 4px; border-bottom: 1px solid var(--border); color: var(--text-2); vertical-align: baseline; } /* divider */
.gc-table td:first-child { color: var(--text); }
.gc-table td:first-child i { display: inline-block; width: 12px; height: 12px; border-radius: 2px; background: var(--c); margin-right: 8px; vertical-align: -1px; }
.gc-table td:nth-child(2) { font-family: var(--mono); }
.gc-table td:last-child { text-align: right; font-family: var(--mono); color: var(--text); white-space: nowrap; }
.gc-table tr.off td { color: var(--muted); }
.gc-table tr.sum td { font-weight: 700; color: var(--text); }
@media (max-width: 560px) { .gc-table td:nth-child(2) { display: none; } }
.gc-fee { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 12px; align-items: end; margin-top: 16px; }
@media (max-width: 560px) { .gc-fee { grid-template-columns: 1fr; } }
.gc-fee .input { min-height: 44px; }
.gc-fee .out b { color: var(--accent); }
.gc-note { margin-top: 12px; font-size: 14px; color: var(--text-2); min-height: 3em; }
`);

// Init code of a 10-byte contract that returns 42:
// PUSH1 0a PUSH1 0c PUSH1 00 CODECOPY PUSH1 0a PUSH1 00 RETURN, then the runtime PUSH1 2a PUSH1 00 MSTORE PUSH1 20 PUSH1 00 RETURN
const INIT = '600a600c600039600a6000f3602a60005260206000f3';
const PRESETS = {
  plain: { label: 'Plain transfer', data: '', create: false },
  erc20: { label: 'USDT transfer', data: TX_ERC20.input.slice(2), create: false },
  create: { label: 'Contract creation', data: INIT, create: true },
  heavy: { label: '1,000 data bytes', data: 'ff'.repeat(1000), create: false },
};
// one hue, five steps
const tint = (p) => (p === 100 ? 'var(--c1)' : `color-mix(in srgb, var(--c1) ${p}%, var(--surface))`);
const PARTS = [['base', 'Base', tint(100)], ['zero', 'Zero bytes', tint(35)], ['nonZero', 'Non-zero bytes', tint(60)], ['create', 'Contract creation', tint(80)], ['accessList', 'Access list', tint(48)]];

export default function gasCalc(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Intrinsic gas', sub: 'Edit the data and watch the price of each byte' });
  let preset = PRESETS[opts.preset] ? opts.preset : 'erc20';
  const ta = h('textarea.textarea.mono', { rows: 4, spellcheck: false, placeholder: 'Calldata in hex (empty for a plain transfer)', 'aria-label': 'Calldata in hex' });
  const create = h('input', { type: 'checkbox' });
  const nAddr = h('input.input', { type: 'number', min: 0, max: 100, value: 0, id: 'gc-a' });
  const nKeys = h('input.input', { type: 'number', min: 0, max: 1000, value: 0, id: 'gc-k' });
  const price = h('input.input', { value: '0.07', inputmode: 'decimal', id: 'gc-p', autocomplete: 'off' });
  const count = h('div.gc-count'), err = h('div.w-error', { role: 'alert' });
  const totalEl = h('b'), minEl = h('b');
  const bar = h('div.gc-bar', { role: 'img' });
  const segs = Object.fromEntries(PARTS.map(([k, , c]) => [k, h('i', { style: { '--c': c } })]));
  const floorMark = h('u');
  bar.append(...Object.values(segs), floorMark);
  const tbody = h('tbody');
  const feeOut = h('div.out'), note = h('div.gc-note');
  const presetSeg = seg(Object.entries(PRESETS).map(([k, p]) => [k, p.label]), preset, (v) => { preset = v; apply(); });

  body.append(
    h('div.gc-top', presetSeg, h('span.grow'), btn('Reset', () => { preset = 'erc20'; presetSeg.set(preset); price.value = '0.07'; apply(); }, { cls: 'btn-sm', icon: 'reset' })),
    ta, count, err,
    h('label.gc-check', create, h('span', 'No “to” address: this transaction creates a contract')),
    h('details.gc-al', h('summary', 'Access list'),
      h('div.row', h('div.field', h('label', { for: 'gc-a' }, 'Addresses'), nAddr), h('div.field', h('label', { for: 'gc-k' }, 'Storage keys'), nKeys))),
    h('div.gc-total', h('div', h('small', 'Intrinsic gas'), totalEl), h('div', h('small', 'Smallest valid gas limit'), minEl)),
    bar,
    legend([...PARTS.map(([, l, c]) => ['box', c, l]), ['dash', 'var(--text-2)', 'Floor (EIP-7623)']]),
    h('table.gc-table', tbody),
    h('div.gc-fee', h('div.field', h('label', { for: 'gc-p' }, 'Gas price (gwei)'), price), feeOut),
    note);
  setFoot(h('span', 'Running the contract’s code costs extra gas on top. This is only the entry price.'));

  function apply() {
    const p = PRESETS[preset];
    ta.value = p.data; create.checked = p.create; nAddr.value = 0; nKeys.value = 0;
    update();
  }

  function update() {
    let data;
    try { data = hexToBytes(ta.value.replace(/^\s*0x/i, '')); err.textContent = ''; ta.classList.remove('bad'); }
    catch (e) { err.textContent = `${e.message}. Use hex digits only, two per byte.`; ta.classList.add('bad'); return; }
    let a = Math.max(0, Math.min(100, Math.floor(Number(nAddr.value) || 0)));
    const k = Math.max(0, Math.min(1000, Math.floor(Number(nKeys.value) || 0)));
    if (k && !a) { a = 1; nAddr.value = 1; } // a storage key always belongs to an address
    const accessList = Array.from({ length: a }, (_, i) => ({ storageKeys: Array(i ? 0 : k).fill(0) }));
    const g = intrinsicGas({ data, to: create.checked ? null : '0x00', accessList });
    const words = BigInt(Math.ceil(data.length / 32));
    const val = { base: g.base, zero: g.zero * G.zeroByte, nonZero: g.nonZero * G.nonZeroByte, create: g.create, accessList: g.accessList };
    const how = {
      base: 'every transaction',
      zero: `${fmt(g.zero)} × ${G.zeroByte}`,
      nonZero: `${fmt(g.nonZero)} × ${G.nonZeroByte}`,
      create: create.checked ? `${fmt(G.create)} + ${fmt(words)} word${words === 1n ? '' : 's'} × ${G.initCodeWord}` : 'not a creation',
      accessList: `${a} × ${fmt(G.accessAddress)} + ${k} × ${fmt(G.accessKey)}`,
    };
    const need = g.total > g.floor ? g.total : g.floor;
    const scale = Number(need);
    count.textContent = `${fmt(data.length)} byte${data.length === 1 ? '' : 's'} of data: ${fmt(g.zero)} zero, ${fmt(g.nonZero)} non-zero`;
    totalEl.textContent = fmt(g.total); minEl.textContent = fmt(need);
    for (const [key] of PARTS) { segs[key].style.flex = `${Number(val[key]) / scale} 0 0px`; segs[key].style.display = val[key] ? '' : 'none'; }
    floorMark.style.left = `calc(${(Number(g.floor) / scale) * 100}% - 1px)`;
    bar.setAttribute('aria-label', `Intrinsic gas ${fmt(g.total)}, floor ${fmt(g.floor)}`);
    tbody.replaceChildren(
      ...PARTS.map(([key, label, c]) => h(`tr${val[key] ? '' : '.off'}`, h('td', h('i', { style: { '--c': c } }), label), h('td', how[key]), h('td', fmt(val[key])))),
      h('tr.sum', h('td', 'Intrinsic gas'), h('td', ''), h('td', fmt(g.total))),
      h('tr', h('td', 'Floor (EIP-7623)'), h('td', `${fmt(G.tx)} + ${fmt(g.tokens)} tokens × ${G.floorToken}`), h('td', fmt(g.floor))));
    let wei = null;
    try { wei = parseUnits(price.value, 9); price.classList.remove('bad'); } catch { price.classList.add('bad'); }
    feeOut.replaceChildren(...(wei == null ? ['Type a gas price as a number, for example 0.07']
      : [`${fmt(need)} gas × ${price.value.trim()} gwei = `, h('b', `${formatUnits(need * wei, 9)} gwei`), ` = ${formatUnits(need * wei)} ETH`]));
    note.textContent = need > TX_GAS_CAP ? `Over the limit: one transaction may use at most ${fmt(TX_GAS_CAP)} gas, so no block can include this.`
      : g.floor > g.total ? `Data-heavy: the floor is above the intrinsic gas. This transaction pays for ${fmt(g.floor)} gas unless its code uses more than ${fmt(g.floor - g.total)}.`
      : create.checked ? 'A creation pays 32,000 extra, 2 gas per 32-byte word of init code, and later 200 gas per byte of deployed code.'
      : data.length ? 'A zero byte costs 4 gas and any other byte 16.'
      : 'No data: the cheapest transaction there is, exactly 21,000 gas.';
  }

  for (const i of [ta, create, nAddr, nKeys, price]) i.addEventListener('input', update);
  create.addEventListener('change', update);
  apply();
}
