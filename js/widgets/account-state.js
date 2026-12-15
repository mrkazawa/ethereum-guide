// One account as the state trie stores it: rlp([nonce, balance, storageRoot, codeHash]).
import { h, frame, css, btn, seg, legend, debounce } from '../ui/dom.js?v=99d03820';
import { hexView } from '../ui/hexview.js?v=99d03820';
import { bytesToHex, hexToBytes, bigToBytes, concat } from '../lib/bytes.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import * as rlp from '../lib/rlp.js?v=99d03820';
import { Trie, encodeAccount } from '../lib/trie.js?v=99d03820';
import { parseUnits, isAddress } from '../lib/eth.js?v=99d03820';

css('account-state', `
.as-top { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.as-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 12px; }
.as-code { display: grid; gap: 8px; margin-bottom: 14px; padding: 12px; border-radius: var(--r); background: var(--surface-2); }
.as-sum { font-size: 14px; color: var(--muted); margin: 10px 0 0; }
.as-sum b { color: var(--text); font-family: var(--mono); }
.as-key { margin-top: 14px; }
`);

const ADDRESS = '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf'; // private key 1
const TARGET = '0x000000009b1d0af20d8c6d0a44e162d11f9b8f00'; // delegation target of the real set-code tx in lib/data.js
const CODES = [['00', 'STOP'], ['6001600055', 'Store 1 in slot 0'], ['602a60005260206000f3', 'Return 42']];
const START = { kind: 'eoa', nonce: '0', balance: '1', code: CODES[1][0], slot: '0', target: TARGET };

export default function accountState(el, opts = {}) {
  const { body } = frame(el, { title: 'One account in the state', sub: 'Edit a field and watch its bytes change' });
  const st = { ...START, ...(opts.kind ? { kind: opts.kind } : {}) };

  const num = (label, key, extra = {}) => {
    const i = h('input.input.mono', { inputmode: 'decimal', autocomplete: 'off', spellcheck: false, 'aria-label': label, ...extra });
    i.addEventListener('input', debounce(() => { st[key] = i.value; render(); }, 60));
    return i;
  };
  const nonceIn = num('Nonce', 'nonce'), balIn = num('Balance in ether', 'balance');
  const codeIn = num('Code, hex', 'code', { inputmode: 'text' }), slotIn = num('Value of storage slot 0', 'slot');
  const targetIn = num('Contract the account delegates to', 'target', { inputmode: 'text' });
  const kindSeg = seg([['eoa', 'Key account'], ['contract', 'Contract'], ['delegated', 'Key account + EIP-7702']], st.kind, (v) => { st.kind = v; if (v === 'contract' && st.nonce.trim() === '0') st.nonce = '1'; fill(); render(); });
  const codeBox = h('div.as-code');
  const err = h('div.w-error');
  const view = h('div');
  const sum = h('p.as-sum');

  const fill = () => {
    nonceIn.value = st.nonce; balIn.value = st.balance; codeIn.value = '0x' + st.code.replace(/^0x/i, ''); slotIn.value = st.slot; targetIn.value = st.target;
    codeBox.hidden = st.kind === 'eoa';
    const slot = h('div.field', h('label', 'Storage slot 0 (a number)'), slotIn);
    if (st.kind === 'contract') codeBox.replaceChildren(
      h('div.field', h('label', 'Code (hex bytes)'), codeIn),
      h('div.row.tight', CODES.map(([c, name]) => btn(name, () => { st.code = c; fill(); render(); }, { cls: 'btn-sm' }))), slot);
    else codeBox.replaceChildren(h('div.field', h('label', 'Delegates to this contract (its code becomes 0xef0100 + the address)'), targetIn), slot);
  };

  const read = () => {
    if (!/^\d+$/.test(st.nonce.trim())) throw new Error('The nonce is a whole number: 0, 1, 2, …');
    const nonce = BigInt(st.nonce.trim());
    if (nonce >= 1n << 64n) throw new Error('The nonce must stay below 2⁶⁴.');
    let balance;
    try { balance = parseUnits(st.balance || '0'); } catch { throw new Error('Write the balance in ether, such as 1 or 0.25 (at most 18 decimals).'); }
    let code = new Uint8Array(0), storageRoot;
    if (st.kind === 'contract') {
      try { code = hexToBytes(st.code); } catch { throw new Error('Code is hex: pairs of 0-9 and a-f.'); }
    } else if (st.kind === 'delegated') {
      if (!isAddress(st.target.trim())) throw new Error('The delegation target is an address: 0x and 40 hex characters.');
      code = concat(Uint8Array.of(0xef, 0x01, 0x00), hexToBytes(st.target.trim()));
    }
    if (st.kind !== 'eoa') {
      if (!/^\d+$/.test(st.slot.trim())) throw new Error('The slot value is a whole number.');
      const v = BigInt(st.slot.trim());
      if (v >= 1n << 256n) throw new Error('A storage slot holds at most 32 bytes.');
      // the storage trie: key keccak256(slot number as 32 bytes), value rlp(number); a zero slot is not stored
      storageRoot = new Trie({ secure: true }).put(bigToBytes(0n), v ? rlp.encode(v) : new Uint8Array(0)).rootHash;
    }
    return { nonce, balance, code, storageRoot, slot: st.kind === 'eoa' ? 0n : BigInt(st.slot.trim()) };
  };

  const render = () => {
    let a;
    try { a = read(); err.textContent = ''; } catch (e) { err.textContent = e.message; return; }
    const codeHash = keccak256(a.code);
    const bytes = encodeAccount({ nonce: a.nonce, balance: a.balance, storageRoot: a.storageRoot, codeHash });
    const node = rlp.decodeNode(bytes);
    const [n, b, s, c] = node.items;
    const empty = a.code.length === 0;
    const fields = [
      { key: 'list', label: 'List prefix', start: node.start, end: node.dataStart, group: 'len', value: `a list of ${node.end - node.dataStart} bytes follows`, info: 'RLP wraps the four fields in one list.' },
      { key: 'nonce', label: 'Nonce', start: n.start, end: n.end, group: 'id', value: String(a.nonce), info: a.nonce === 0n ? 'RLP writes the number 0 as the empty string, byte 80.' : 'Transactions sent so far (for a contract: contracts it has created, starting at 1).' },
      { key: 'balance', label: 'Balance', start: b.start, end: b.end, group: 'value', value: `${a.balance.toLocaleString('en-US')} wei`, info: 'Stored in wei, as the shortest big-endian number.' },
      { key: 'storage', label: 'Storage root', start: s.start, end: s.end, group: 'hash', value: a.slot ? `root of a trie holding slot 0 = ${a.slot}` : 'the empty trie root: no storage', info: 'Prefix a0 (a 32-byte string), then the root hash of this account’s own storage trie.' },
      { key: 'code', label: 'Code hash', start: c.start, end: c.end, group: 'data', value: empty ? 'Keccak-256 of nothing: no code' : `Keccak-256 of ${a.code.length} byte${a.code.length === 1 ? '' : 's'} of code`, info: empty ? 'Every account without code has this same hash, c5d246…a470.' : `The code itself (0x${bytesToHex(a.code)}) is stored elsewhere, found by this hash.` },
    ];
    view.replaceChildren(hexView(bytes, fields));
    sum.replaceChildren('The whole account is ', h('b', bytes.length), ' bytes. In the state trie it sits under the key ', h('b', 'keccak256(address)'), '.');
  };

  body.append(
    h('div.as-top', kindSeg, btn('Reset', () => { Object.assign(st, START); kindSeg.set(st.kind); fill(); render(); }, { cls: 'btn-sm', icon: 'reset' })),
    h('div.as-grid', h('div.field', h('label', 'Nonce'), nonceIn), h('div.field', h('label', 'Balance (ETH)'), balIn)),
    codeBox, err, view,
    legend([['box', 'var(--f-len)', 'List prefix'], ['box', 'var(--f-id)', 'Nonce'], ['box', 'var(--f-value)', 'Balance'], ['box', 'var(--f-type)', 'Storage root'], ['box', 'var(--f-data)', 'Code hash']]),
    sum,
    h('dl.kv.as-key', h('dt', 'Address'), h('dd', h('div.out', ADDRESS)), h('dt', 'Trie key'), h('dd', h('div.out', '0x' + bytesToHex(keccak256(hexToBytes(ADDRESS)))))));
  fill(); render();
}
