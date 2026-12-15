// Storage layout: a list of state variables → slots with packing, and the slot of a mapping value or array item.
// opts: {"preset":"token"} (token | loose | tight)
import { h, frame, css, btn, legend, out } from '../ui/dom.js?v=99d03820';
import { bytesToHex, bigToHex } from '../lib/bytes.js?v=99d03820';
import { layout, mappingSlot, arraySlot, sizeOf } from '../lib/layout.js?v=99d03820';

css('storage-layout', `
.sl-presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.sl-presets button.on { border-color: var(--text-2); color: var(--text); background: var(--surface-3); }
.sl-vars { display: grid; gap: 6px; }
.sl-var { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 44px; gap: 6px; }
.sl-var .btn { min-height: 38px; padding: 0; }
.sl-add { margin-top: 8px; }
.sl-sum { margin: 16px 0 8px; font-size: 15px; color: var(--text); font-weight: 700; }
.sl-slots { display: grid; gap: 6px; }
.sl-slot { display: grid; grid-template-columns: 58px minmax(0, 1fr); gap: 8px; align-items: center; }
.sl-slot > span { font: 14px var(--mono); color: var(--muted); }
.sl-bar { display: flex; flex-direction: row-reverse; height: 40px; border: 1px solid var(--border-2); border-radius: var(--r); overflow: hidden; background: var(--bg); }
.sl-seg { flex: var(--n) 0 0; min-width: 14px; display: flex; align-items: center; justify-content: center; overflow: hidden; white-space: nowrap; font: 14px var(--mono); color: var(--text); background: color-mix(in srgb, var(--c) 22%, var(--bg)); outline: 1px solid var(--c); outline-offset: -1px; animation: fade .2s var(--ease) both; }
.sl-seg.free { background: none; outline: 0; color: var(--muted); }
.sl-ends { display: flex; justify-content: space-between; font-size: 14px; color: var(--muted); margin: 2px 0 0 66px; }
.sl-find { margin-top: 20px; padding: 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--bg-2); display: grid; gap: 10px; }
.sl-find h4 { margin: 0; font: 700 15px var(--sans); color: var(--text); }
.sl-find .row .field { flex: 1 1 200px; }
.sl-steps { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.sl-steps li { margin: 0; display: grid; gap: 3px; font-size: 14px; color: var(--text-2); }
.sl-steps .out.res { border-color: var(--accent-fill); color: var(--accent); }
`);

const TYPES = ['uint256', 'uint128', 'uint64', 'address', 'bool', 'mapping(address => uint256)', 'uint256[]'];
const COLORS = ['var(--violet)', 'var(--teal)', 'var(--amber)', 'var(--pink)', 'var(--info)', 'var(--good)'];
const M = 'mapping(address => uint256)';
const PRESETS = {
  token: ['A token', [['owner', 'address'], ['paused', 'bool'], ['decimals', 'uint64'], ['totalSupply', 'uint256'], ['balances', M], ['holders', 'uint256[]']]],
  loose: ['Wasteful order', [['active', 'bool'], ['total', 'uint256'], ['locked', 'bool'], ['price', 'uint128'], ['owner', 'address']]],
  tight: ['Same, reordered', [['active', 'bool'], ['locked', 'bool'], ['owner', 'address'], ['price', 'uint128'], ['total', 'uint256']]],
};
const KEY = '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf';
const hex32 = (n) => '0x' + bigToHex(n);

export default function storageLayout(el, opts = {}) {
  const { body } = frame(el, { title: 'Storage layout', sub: 'Change the types or their order and watch the slots.', tag: 'Solidity rules' });
  let vars = [], pick = 0;

  const presetBtns = h('div.sl-presets', Object.entries(PRESETS).map(([k, p]) => h('button.btn.btn-sm', { type: 'button', 'data-k': k, on: { click: () => setPreset(k) } }, p[0])));
  const varsEl = h('div.sl-vars'), sum = h('div.sl-sum', { 'aria-live': 'polite' }), slots = h('div.sl-slots'), key = h('div');
  const find = h('div.sl-find');
  const keyIn = h('input.input.mono', { value: KEY, spellcheck: false, autocomplete: 'off', 'aria-label': 'Mapping key (an address)' });
  const idxIn = h('input.input.mono', { value: '3', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Array index' });
  keyIn.addEventListener('input', () => drawFind()); idxIn.addEventListener('input', () => drawFind());
  body.append(presetBtns, varsEl,
    h('div.row.sl-add', btn('Add a variable', () => { vars.push({ name: 'v' + (vars.length + 1), type: 'bool' }); mark(); drawVars(); draw(); }, { icon: 'plus' })),
    sum, slots, h('div.sl-ends', h('span', 'byte 31'), h('span', 'byte 0 (low-order end)')), key, find);

  const mark = (k) => { for (const b of presetBtns.children) b.classList.toggle('on', b.dataset.k === k); };
  const setPreset = (k) => { vars = PRESETS[k][1].map(([name, type]) => ({ name, type })); pick = 0; mark(k); drawVars(); draw(); };

  const drawVars = () => varsEl.replaceChildren(...vars.map((v, i) => h('div.sl-var',
    h('select.select', { 'aria-label': `Type of variable ${i + 1}`, on: { change: (e) => { v.type = e.target.value; mark(); draw(); } } }, TYPES.map((t) => h('option', { value: t, selected: t === v.type }, t))),
    h('input.input.mono', { value: v.name, maxlength: 16, spellcheck: false, autocomplete: 'off', 'aria-label': `Name of variable ${i + 1}`, on: { input: (e) => { v.name = e.target.value.trim() || 'v' + (i + 1); mark(); draw(); } } }),
    btn('', () => { vars.splice(i, 1); mark(); drawVars(); draw(); }, { icon: 'x', title: `Remove ${v.name}`, disabled: vars.length < 2 }))));

  const draw = () => {
    const L = layout(vars), n = L.length ? L[L.length - 1].slot + 1 : 0;
    L.forEach((v, i) => { v.c = COLORS[i % COLORS.length]; v.own = sizeOf(v.type) === 0; });
    sum.textContent = `${vars.length} variable${vars.length === 1 ? '' : 's'} → ${n} slot${n === 1 ? '' : 's'}`;
    slots.replaceChildren(...Array.from({ length: n }, (_, s) => {
      const here = L.filter((v) => v.slot === s), used = here.reduce((a, v) => a + v.size, 0);
      return h('div.sl-slot', h('span', `slot ${s}`), h('div.sl-bar',
        here.map((v) => h('div.sl-seg', { style: { '--n': v.size, '--c': v.c }, title: `${v.name}: ${v.type}, ${v.own ? 'its own slot' : `${v.size} byte${v.size > 1 ? 's' : ''} from byte ${v.offset}`}` },
          v.own ? (v.type === M ? `${v.name}: stays 0` : `${v.name}.length`) : v.size >= 8 ? `${v.name} · ${v.size}` : v.size > 1 ? String(v.size) : '')),
        used < 32 && h('div.sl-seg.free', { style: { '--n': 32 - used } }, 32 - used >= 6 ? `${32 - used} unused` : '')));
    }));
    key.replaceChildren(legend(L.map((v) => ['box', v.c, `${v.name}: ${v.own ? 'own slot' : v.size + (v.size > 1 ? ' bytes' : ' byte')}`])));
    drawFind(L);
  };

  // the lookup panel is built once, so typing never loses focus
  const title = h('h4'), sel = h('select.select', { 'aria-label': 'Variable', on: { change: () => { pick = sel.selectedIndex; drawFind(); } } });
  const keyLab = h('label'), steps = h('ol.sl-steps'), err = h('div.w-error', { role: 'alert' }), none = h('p', 'Add a mapping or a uint256[] above to compute the slot of one of its values.');
  const form = h('div.row', h('div.field', h('label', 'Variable'), sel), h('div.field', keyLab, keyIn, idxIn));
  find.append(title, none, form, err, steps);
  let dyn = [];
  const line = (label, value, cls) => h('li', h('span', label), out(value, cls));
  const drawFind = (L) => {
    if (L) {
      dyn = L.filter((v) => v.own);
      if (pick >= dyn.length) pick = 0;
      sel.replaceChildren(...dyn.map((d, i) => h('option', { selected: i === pick }, `${d.name} (slot ${d.slot})`)));
    }
    const v = dyn[pick], isMap = !v || v.type === M;
    title.textContent = isMap ? 'Where does a mapping value live?' : 'Where does an array item live?';
    none.hidden = !!v; form.hidden = !v; keyIn.hidden = !isMap; idxIn.hidden = isMap;
    keyLab.textContent = isMap ? 'Key (an address)' : 'Index';
    err.textContent = ''; steps.replaceChildren();
    if (!v) return;
    try {
      if (isMap) {
        const k = keyIn.value.trim();
        if (!/^0x[0-9a-f]{40}$/i.test(k)) throw new Error('The key of this mapping is an address: 0x followed by 40 hex characters.');
        const r = mappingSlot(k, v.slot), p = bytesToHex(r.preimage);
        steps.append(line('1. The key, padded to 32 bytes', '0x' + p.slice(0, 64)), line(`2. The mapping’s own slot (${v.slot}), padded to 32 bytes`, '0x' + p.slice(64)),
          line(`3. keccak256 of those 64 bytes = the slot of ${v.name}[key]`, hex32(r.slot), 'res'));
      } else {
        const t = idxIn.value.trim().replace(/[,_]/g, '');
        if (!/^\d{1,30}$/.test(t)) throw new Error('The index is a whole number: 0, 1, 2, …');
        const r = arraySlot(v.slot, BigInt(t));
        steps.append(line(`1. The array’s own slot (${v.slot}), padded to 32 bytes. It holds the length.`, '0x' + bytesToHex(r.preimage)), line('2. keccak256 of those 32 bytes = the slot of item 0', hex32(r.base)),
          line(`3. Add the index ${t} = the slot of ${v.name}[${t}]`, hex32(r.slot), 'res'));
      }
    } catch (e) { err.textContent = e.message; }
  };

  setPreset(PRESETS[opts.preset] ? opts.preset : 'token');
}
