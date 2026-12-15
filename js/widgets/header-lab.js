// Block header lab: a real mainnet header as colour-coded RLP. Hash it with our own Keccak-256,
// edit a field and watch the hash change, or switch to the 2015 genesis header to see what was added since.
import { h, frame, css, btn, seg, status, scramble, fmt } from '../ui/dom.js?v=99d03820';
import { hexView, legend } from '../ui/hexview.js?v=99d03820';
import { HEADER_FIELDS, encodeHeader, keccak256 } from '../lib/eth.js?v=99d03820';
import { decodeNode } from '../lib/rlp.js?v=99d03820';
import { GAS_PER_BLOB } from '../lib/fees.js?v=99d03820';
import { bytesToHex, hexToBytes, utf8, fromUtf8 } from '../lib/bytes.js?v=99d03820';
import { BLOCK, GENESIS } from '../lib/data.js?v=99d03820';

css('header-lab', `
.hd-top { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin-bottom: 12px; }
.hd-sum { font-size: 14px; color: var(--muted); flex: 1; min-width: 220px; }
.hd-hex .hex { max-height: 300px; overflow-y: auto; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); }
.hd-hex .hexview { margin-bottom: 8px; }
.hd-edit { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 14px 0 4px; }
@media (max-width: 640px) { .hd-edit { grid-template-columns: 1fr; } }
.hd-edit .input { font-family: var(--mono); min-height: 44px; }
.hd-err { min-height: 21px; font-size: 14px; color: var(--bad); }
.hd-hash { font: 600 14px/1.5 var(--mono); word-break: break-all; padding: 10px 12px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); min-height: 64px; color: var(--text); }
.hd-hash.idle { color: var(--muted); font-family: var(--sans); font-weight: 400; }
.hd-verdict { min-height: 40px; margin-top: 8px; }
.hd-table .fields { margin-top: 16px; }
.hd-go { min-height: 44px; }
`);

// label, colour group, what it is
const META = {
  parentHash: ['Parent hash', 'hash', 'Hash of the previous header. This link is what makes the blocks a chain.'],
  sha3Uncles: ['Uncles hash', 'hash', 'Proof of work: hash of the list of uncle blocks. Always the hash of an empty list since the Merge.'],
  miner: ['Fee recipient', 'addr', 'The address that receives the tips. The API still calls it “miner”.'],
  stateRoot: ['State root', 'hash', 'Root of the trie of all accounts after this block ran.'],
  transactionsRoot: ['Transactions root', 'hash', 'Root of the trie of this block’s transactions.'],
  receiptsRoot: ['Receipts root', 'hash', 'Root of the trie of receipts: one result per transaction.'],
  logsBloom: ['Logs bloom', 'data', '2,048 bits that summarize every log in the block.'],
  difficulty: ['Difficulty', 'id', 'Proof of work: how hard the block was to mine. 0 since the Merge.'],
  number: ['Number', 'id', 'Block height: how many blocks came before this one.'],
  gasLimit: ['Gas limit', 'gas', 'The most gas this block may use.'],
  gasUsed: ['Gas used', 'gas', 'Gas used by all its transactions together.'],
  timestamp: ['Timestamp', 'id', 'Seconds since 1 January 1970.'],
  extraData: ['Extra data', 'data', 'Up to 32 free bytes, often the name of the software that built the block.'],
  mixHash: ['Prev randao (mixHash)', 'hash', 'Proof of work: part of the mining proof. Since the Merge: the beacon chain’s random value.'],
  nonce: ['Nonce', 'id', 'Proof of work: the miner’s winning guess. 8 zero bytes since the Merge.'],
  baseFeePerGas: ['Base fee per gas', 'gas', 'Added in London (2021). The burned price of one gas, in wei.'],
  withdrawalsRoot: ['Withdrawals root', 'hash', 'Added in Shanghai (2023). Root of the validator withdrawals paid in this block.'],
  blobGasUsed: ['Blob gas used', 'gas', 'Added in Cancun (2024). 131,072 per blob.'],
  excessBlobGas: ['Excess blob gas', 'gas', 'Added in Cancun (2024). Blob gas used above the target so far; it sets the blob base fee.'],
  parentBeaconBlockRoot: ['Parent beacon block root', 'hash', 'Added in Cancun (2024). Root of the previous beacon block: the link to consensus.'],
  requestsHash: ['Requests hash', 'hash', 'Added in Prague (2025). Commits to validator requests made through contracts.'],
};
const SRC = {
  block: { j: BLOCK, name: `block ${fmt(Number(BLOCK.number))}`, sum: 'The last 6 fields were added by upgrades after 2015.' },
  genesis: { j: GENESIS, name: 'the genesis block', sum: 'Not there yet: base fee, withdrawals root, blob gas used, excess blob gas, parent beacon block root, requests hash.' },
};
const text = (hex) => { const b = hexToBytes(hex); return b.length && b.every((x) => x >= 32 && x < 127) ? fromUtf8(b) : null; };

function show(f) {
  if (f.key === 'list') return f.value;
  const v = f.raw;
  if (f.kind === 'n') {
    const n = BigInt(v);
    let t = n.toLocaleString('en-US');
    if (f.key === 'timestamp' && n) t += ` · ${new Date(Number(n) * 1000).toISOString().replace('T', ' ').slice(0, 19)} UTC`;
    if (f.key === 'baseFeePerGas') t += ` wei (${(Number(n) / 1e9).toFixed(3)} gwei)`;
    if (f.key === 'blobGasUsed') t += ` (${n / GAS_PER_BLOB} blobs)`;
    return t;
  }
  if (f.key === 'extraData' && text(v) != null) return `“${text(v)}”`;
  if (f.key === 'logsBloom') return `${v.slice(0, 34)}…${v.slice(-16)}`;
  return v;
}

export default function headerLab(el) {
  const { body, setFoot } = frame(el, { title: 'Block header', sub: 'Hover a field, then hash the header.', tag: 'Real data' });
  let which = 'block', gas = null, extra = null, hashed = false, bloomOpen = false, last = '', err = '';

  const sum = h('div.hd-sum');
  const hexBox = h('div.hd-hex'), tableBox = h('div.hd-table');
  const gasIn = h('input.input', { inputmode: 'numeric', 'aria-label': 'Gas used', spellcheck: false });
  const extraIn = h('input.input', { 'aria-label': 'Extra data as text', spellcheck: false, placeholder: 'type to replace the 32 bytes' });
  const errEl = h('div.hd-err', { role: 'status' });
  const hashEl = h('div.hd-hash.idle', { 'aria-live': 'polite' });
  const verdict = h('div.hd-verdict');
  const bloomB = btn('Show all 256 bloom bytes', () => { bloomOpen = !bloomOpen; paint(); }, { cls: 'btn-sm' });

  const load = (w) => {
    which = w; gas = extra = null; hashed = false; last = ''; err = '';
    const j = SRC[w].j;
    gasIn.value = BigInt(j.gasUsed).toString();
    extraIn.value = text(j.extraData) ?? '';
    paint();
  };
  const pick = seg([['block', 'Block from 2026'], ['genesis', 'Genesis, 2015']], which, load);

  gasIn.addEventListener('input', () => {
    const s = gasIn.value.replace(/[,\s_]/g, ''), max = BigInt(SRC[which].j.gasLimit);
    if (!/^\d{1,12}$/.test(s) || BigInt(s) > max) { err = `Gas used must be a whole number from 0 to the gas limit, ${max.toLocaleString('en-US')}.`; gasIn.classList.add('bad'); }
    else { err = ''; gasIn.classList.remove('bad'); gas = BigInt(s); }
    paint();
  });
  extraIn.addEventListener('input', () => {
    const n = utf8(extraIn.value).length;
    if (n > 32) { err = `Extra data holds at most 32 bytes. This text is ${n}.`; extraIn.classList.add('bad'); }
    else { err = ''; extraIn.classList.remove('bad'); extra = extraIn.value; }
    paint();
  });

  body.append(
    h('div.hd-top', pick, sum),
    hexBox,
    h('div.hd-edit',
      h('div.field', h('label', 'Gas used (edit it)'), gasIn),
      h('div.field', h('label', 'Extra data, as text (edit it)'), extraIn)),
    errEl,
    h('div.label', { style: { margin: '6px 0' } }, 'Block hash = Keccak-256 of the bytes above'), hashEl, verdict,
    tableBox);

  function paint() {
    const o = SRC[which], j = { ...o.j };
    if (gas != null) j.gasUsed = '0x' + gas.toString(16);
    if (extra != null) j.extraData = '0x' + bytesToHex(utf8(extra));
    const bytes = encodeHeader(j), root = decodeNode(bytes);
    const fields = [{ key: 'list', label: 'List prefix', start: 0, end: root.dataStart, group: 'len', value: `a list of ${fmt(root.end - root.dataStart)} bytes follows`, info: 'RLP: the header is one list of byte strings. Every gray byte is a length prefix.' }];
    root.items.forEach((it, i) => {
      const [key, kind] = HEADER_FIELDS[i], [label, group, info] = META[key];
      if (it.dataStart > it.start) fields.push({ key: key + ':p', label: `${label}: length prefix`, start: it.start, end: it.dataStart, group: 'len', skip: true });
      fields.push({ key, label, start: it.dataStart, end: it.end, group, info, kind, raw: j[key] });
    });
    const view = hexView(bytes, fields, { formatValue: show });
    const table = view.querySelector('.fields');
    [...table.children].forEach((row, i) => fields[i].skip && row.remove());
    const bloom = view.spans.get('logsBloom'), full = bloom.textContent;
    if (!bloomOpen) bloom.textContent = `${full.slice(0, 24)} … ${full.length / 2 - 24} more bytes … ${full.slice(-24)}`;
    bloomB.textContent = bloomOpen ? 'Shorten the bloom' : 'Show all 256 bloom bytes';
    hexBox.replaceChildren(view, h('div.row', legend(['type', 'len', 'id', 'gas', 'addr', 'data']), h('span.grow'), bloomB));
    hexBox.querySelector('.row > .row').style.marginBottom = '0';
    tableBox.replaceChildren(table);
    sum.textContent = `${root.items.length} fields, ${fmt(bytes.length)} bytes. ${o.sum}`;
    errEl.textContent = err;

    const hash = bytesToHex(keccak256(bytes)), real = o.j.hash.slice(2);
    const edited = gas != null && j.gasUsed !== o.j.gasUsed || extra != null && j.extraData !== o.j.extraData;
    resetB.disabled = !edited && !hashed;
    hashEl.classList.toggle('idle', !hashed);
    if (!hashed) { hashEl.textContent = 'Not hashed yet.'; verdict.replaceChildren(); return; }
    if (hash !== last) { last = hash; scramble(hashEl, '0x' + hash, { dur: 350 }); }
    let diff = 0;
    for (let i = 0; i < 64; i++) { let x = parseInt(hash[i], 16) ^ parseInt(real[i], 16); while (x) { diff += x & 1; x >>= 1; } }
    verdict.replaceChildren(status(!diff, diff
      ? `No longer ${o.name}: ${diff} of 256 bits differ from its real hash.`
      : `Equals the real hash of ${o.name}.`));
  }

  const resetB = btn('Restore real values', () => load(which), { icon: 'reset' });
  const hashB = btn('Hash the header', () => { hashed = true; last = ''; paint(); }, { cls: 'btn-primary hd-go', icon: 'hash' });
  setFoot(hashB, resetB, h('span.grow'), h('span', 'Change one digit and about half of the 256 bits flip.'));
  load('block');
}
