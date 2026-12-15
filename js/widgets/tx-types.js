// Transaction types 0-4: the fields each type has, which ones it added, and a real example in bytes.
import { h, frame, css, legend, fmt } from '../ui/dom.js?v=99d03820';
import { hexView, legend as hexLegend } from '../ui/hexview.js?v=99d03820';
import { txFields, TX_FIELD } from '../ui/txview.js?v=99d03820';
import { encodeTx, txFromRpc, signTx, signedFields, addressFromPriv, GWEI } from '../lib/eth.js?v=99d03820';
import { TX_LEGACY, TX_ERC20, TX_BLOB, TX_SETCODE, BLOCK_TX_COUNT } from '../lib/data.js?v=99d03820';

css('tx-types', `
.tt-list { display: grid; gap: 4px; }
.tt-row { display: grid; grid-template-columns: 150px 52px minmax(40px, 1fr) 76px; gap: 10px; align-items: center; min-height: 44px; padding: 4px 10px; border: 1px solid transparent; border-radius: var(--r); background: none; color: var(--text); font: 15px var(--sans); text-align: left; cursor: pointer; }
.tt-row:hover { background: var(--surface-2); }
.tt-row.on { background: var(--accent-soft); border-color: color-mix(in srgb, var(--accent) 40%, transparent); }
.tt-row.on .n { font-weight: 700; color: var(--accent); }
.tt-row .yr, .tt-row .ct { color: var(--text-2); font-size: 14px; font-variant-numeric: tabular-nums; }
.tt-row .ct { text-align: right; }
.tt-row .tr { height: 14px; }
.tt-row .tr i { display: block; height: 100%; min-width: 1px; background: var(--c1); border-radius: 0 4px 4px 0; }
@media (max-width: 520px) { .tt-row { grid-template-columns: minmax(0, 1fr) 50px 76px; } .tt-row .tr { grid-column: 1 / -1; grid-row: 2; height: 8px; margin-bottom: 4px; } }
.tt-d { margin-top: 16px; }
.tt-d h4 { margin: 0 0 4px; font: 700 1.05rem var(--sans); color: var(--text); }
.tt-d p { margin: 0 0 12px; }
.tt-fs { display: flex; flex-wrap: wrap; gap: 6px; }
.tt-f { display: inline-flex; align-items: center; gap: 7px; min-height: 36px; padding: 4px 10px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface); color: var(--text); font: 14px var(--sans); cursor: pointer; }
.tt-f:hover, .tt-f.on { background: var(--surface-2); border-color: var(--text-2); }
.tt-f.new { border-color: var(--accent); font-weight: 700; }
.tt-f.new::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--accent-fill); }
.tt-d .row { margin: 8px 0 0 !important; }
.tt-info { min-height: 3.2em; margin: 10px 0 0; font-size: 14px; color: var(--text-2); }
.tt-info b { color: var(--text); }
.tt-ex { margin-top: 6px; font-size: 14px; color: var(--muted); }
.tt-hex { max-height: 230px; overflow-y: auto; padding: 8px 10px; margin-top: 8px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
`);

// How many of the 77 transactions of mainnet block 26,620,797 (tests/fixtures/block.json) have each type:
// counted with  node -e "…transactions.forEach(t => c[Number(t.type)]++)"  →  { 0: 9, 1: 0, 2: 65, 3: 2, 4: 1 }
const COUNT = [9, 0, 65, 2, 1];
const TYPES = [
  { name: 'Legacy', year: '2015', added: [], about: 'One gas price for everything. No type byte: the bytes start with the RLP list. Since EIP-155 the chain ID is packed into v.' },
  { name: 'Access list', year: '2021', added: ['type', 'chainId', 'accessList', 'yParity'], about: 'The first typed transaction (Berlin upgrade). It names the addresses and storage slots it will touch, and gets the chain ID as its own field.' },
  { name: 'Fee market', year: '2021', added: ['maxPriorityFeePerGas', 'maxFeePerGas'], about: 'EIP-1559 (London upgrade). A max fee and a max priority fee replace the single gas price. The normal type today.' },
  { name: 'Blob', year: '2024', added: ['maxFeePerBlobGas', 'blobVersionedHashes'], about: 'EIP-4844 (Dencun upgrade), used by rollups. It carries the hashes of blobs of data and a separate max fee for blob gas.' },
  { name: 'Set code', year: '2025', added: ['authorizationList'], about: 'EIP-7702 (Pectra upgrade). Each signed authorization lets a key account run a contract’s code as its own.' },
];

let cache;
function examples() {
  if (cache) return cache;
  // No type-1 transaction in the block, so this one is built here and signed with toy key 1.
  const t1 = signTx({ type: 1, chainId: 1n, nonce: 0n, gasPrice: GWEI, gasLimit: 30000n, to: addressFromPriv(2n), value: 10n ** 16n, data: '0x', accessList: [{ address: addressFromPriv(2n), storageKeys: ['0x' + '00'.repeat(31) + '01'] }] }, 1n);
  const real = 'From mainnet block 26,620,797 (13 December 2026).';
  cache = [
    [encodeTx(txFromRpc(TX_LEGACY)), real],
    [encodeTx(t1), 'That block has no type-1 transaction. This one was built and signed on this page with a toy key.'],
    [encodeTx(txFromRpc(TX_ERC20)), `${real} A USDT transfer.`],
    [encodeTx(txFromRpc(TX_BLOB)), `${real} Five blob hashes.`],
    [encodeTx(txFromRpc(TX_SETCODE)), `${real} One authorization.`],
  ];
  return cache;
}

export default function txTypes(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Transaction types', sub: 'Pick a type, then a field' });
  let type = [0, 1, 2, 3, 4].includes(Number(opts.type)) ? Number(opts.type) : 2;
  const detail = h('div.tt-d');
  const rows = TYPES.map((t, i) => h('button.tt-row', { type: 'button', 'aria-pressed': 'false', on: { click: () => { type = i; paint(); } } },
    h('span.n', `Type ${i} · ${t.name}`), h('span.yr', t.year),
    h('span.tr', h('i', { style: { width: `${(COUNT[i] / BLOCK_TX_COUNT) * 100}%` } })), h('span.ct', `${COUNT[i]} of ${BLOCK_TX_COUNT}`)));
  body.append(h('div.tt-list', rows), legend([['box', 'var(--c1)', 'Share of the transactions in block 26,620,797']]), detail);
  setFoot(h('span', 'A node reads the first byte: below 0x80 it is a type, 0xc0 or above it is the RLP list of a legacy transaction.'));

  function paint() {
    rows.forEach((r, i) => { r.classList.toggle('on', i === type); r.setAttribute('aria-pressed', String(i === type)); });
    const t = TYPES[type], [raw, note] = examples()[type];
    const fields = txFields(raw);
    const hv = hexView(raw, fields, { compact: true });
    const info = h('p.tt-info', t.added.length ? 'Marked fields are the ones this type added.' : 'Every later type keeps these fields or replaces them.');
    let pinned = null;
    const keys = [...(type ? ['type'] : []), ...signedFields(type)];
    const chips = keys.map((k) => {
      const f = fields.find((x) => x.key === k);
      const b = h(`button.tt-f${t.added.includes(k) ? '.new' : ''}`, { type: 'button', on: { click: () => {
        if (pinned) { hv.highlight(pinned.k, false); pinned.b.classList.remove('on'); }
        pinned = { k, b }; hv.highlight(k, true); b.classList.add('on');
        hv.spans.get(k)?.scrollIntoView({ block: 'nearest' });
        info.replaceChildren(h('b', TX_FIELD[k][0]), t.added.includes(k) ? ' (new in this type)' : '', `: ${TX_FIELD[k][2]}`, h('br'), 'Here: ', h('b', String(f.value).slice(0, 80)));
      } } }, TX_FIELD[k][0]);
      return b;
    });
    detail.replaceChildren(
      h('h4', `Type ${type}: ${t.name}`), h('p', t.about),
      h('div.tt-fs', chips), info,
      h('div.tt-ex', `${fmt(raw.length)} bytes. ${note}`),
      hexLegend([...new Set(fields.map((f) => f.group))]),
      h('div.tt-hex', hv));
  }
  paint();
}
