// RLP lab. Encode: type a structure ("text", numbers, 0x hex, [ ] lists) and see every byte.
// Decode: paste hex and get the tree back, or a clear error. All rules come from lib/rlp.js.
import { h, frame, css, btn, seg, out, setOut, status, legend, debounce, short, fmt } from '../ui/dom.js?v=99d03820';
import { encode, decodeNode, intToBytes } from '../lib/rlp.js?v=99d03820';
import { utf8, hexToBytes, bytesToHex, bytesToBig } from '../lib/bytes.js?v=99d03820';
import { encodeTx, txFromRpc, signedFields } from '../lib/eth.js?v=99d03820';
import { TX_TRANSFER, FIRST_TX } from '../lib/data.js?v=99d03820';

css('rlp-lab', `
.rl-top { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.rl-in { font-family: var(--mono); min-height: 64px; }
.rl-pre { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.rl-pre .btn { font-family: var(--mono); }
.rl-sec { margin-top: 16px; }
.rl-sec > .label { display: block; margin-bottom: 6px; }
.rl-hex { padding: 6px 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); max-height: 190px; overflow-y: auto; }
.rl-tree { display: grid; gap: 4px; max-height: 420px; overflow-y: auto; }
.rl-row { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 10px; align-items: baseline; text-align: left; padding: 7px 10px; border-radius: var(--r); border: 1px solid var(--border); background: var(--surface); color: var(--text-2); font: 14px/1.45 var(--sans); cursor: pointer; }
.rl-row:hover, .rl-row.hl { border-color: var(--accent); background: var(--accent-soft); }
.rl-row .pf { font: 600 14px var(--mono); color: var(--fc); white-space: nowrap; }
.rl-row .val { grid-column: 2; font: 14px/1.45 var(--mono); color: var(--text); word-break: break-all; }
.rl-row .nm { font-weight: 600; color: var(--text); }
`);

const PRESETS = [
  ['"dog"', '"dog"'], ['["cat","dog"]', '["cat", "dog"]'], ['1024', '1024'], ['0', '0'], ['[]', '[]'],
  ['nested lists', '[ [], [[]], [ [], [[]] ] ]'],
  ['56 bytes', '"Lorem ipsum dolor sit amet, consectetur adipisicing elit"'],
];
const TXS = [['Real transaction', TX_TRANSFER], ['First transaction ever', FIRST_TX]];

// "text", 'text', 123, 0x1f2e, [ item, item ]  ->  Uint8Array | Array
function parse(src) {
  let i = 0;
  const ws = () => { while (/\s/.test(src[i] || '')) i++; };
  const item = () => {
    ws();
    const c = src[i];
    if (c === undefined) throw new Error('Nothing to encode yet. Type "text", a number, 0x hex or a [ ] list.');
    if (c === '[') {
      i++;
      const list = [];
      for (;;) {
        ws();
        if (src[i] === ']') { i++; return list; }
        if (src[i] === undefined) throw new Error('A list is missing its closing ].');
        if (list.length) { if (src[i] !== ',') throw new Error(`Put a comma between list items (position ${i + 1}).`); i++; }
        list.push(item());
      }
    }
    if (c === '"' || c === '\'') {
      const end = src.indexOf(c, i + 1);
      if (end < 0) throw new Error(`Text is missing its closing ${c}.`);
      const t = src.slice(i + 1, end);
      i = end + 1;
      return utf8(t);
    }
    const m = /^(0x[0-9a-f]*|\d+)/i.exec(src.slice(i));
    if (!m) throw new Error(`Cannot read “${src.slice(i, i + 8)}” at position ${i + 1}. Put text in quotes; numbers and 0x hex go without.`);
    i += m[0].length;
    if (/^0x/i.test(m[0])) {
      if (m[0].length % 2) throw new Error(`${m[0]} has an odd number of hex digits. A byte is two digits.`);
      return hexToBytes(m[0]);
    }
    return intToBytes(BigInt(m[0]));
  };
  const v = item();
  ws();
  if (i < src.length) throw new Error(`Extra characters after the item (position ${i + 1}). To encode several items, put them in one [ ] list.`);
  return v;
}

const isText = (b) => b.length > 0 && b.every((x) => x >= 0x20 && x < 0x7f);
const hx = (n) => '0x' + n.toString(16).padStart(2, '0');

export default function rlpLab(el, opts = {}) {
  const { body } = frame(el, { title: 'RLP lab', sub: 'Type a structure and read its bytes' });
  const startText = opts.input ?? '["cat", "dog"]';
  let mode = opts.mode === 'decode' ? 'decode' : 'encode';
  let names = null; // field names for a known transaction
  const text = { encode: startText, decode: '0xc88363617483646f67' };

  const input = h('textarea.textarea.rl-in', { rows: 2, spellcheck: false, autocomplete: 'off' });
  const label = h('label');
  const modeSeg = seg([['encode', 'Encode'], ['decode', 'Decode hex']], mode, (v) => { names = null; setMode(v); });
  const hexBox = h('div.hex.rl-hex');
  const tree = h('div.rl-tree');
  const result = out('');
  const msg = h('div');
  const outLabel = h('span.label');
  const view = h('div', h('div.rl-sec', outLabel, hexBox,
    legend([['box', 'var(--f-type)', 'list prefix'], ['box', 'var(--f-gas)', 'string prefix'], ['box', 'var(--f-id)', 'length bytes'], ['box', 'var(--f-data)', 'payload'], ['box', 'var(--f-sig)', 'transaction type (not RLP)']])),
    h('div.rl-sec', h('span.label', 'Tree: tap a row to find its bytes'), tree),
    h('div.rl-sec', h('span.label', 'All bytes'), result));

  const setMode = (v, keep) => {
    if (!keep) text[mode] = input.value;
    mode = v; modeSeg.set(v);
    input.value = text[mode];
    label.textContent = mode === 'encode' ? 'Structure: "text", numbers, 0x hex, [ lists ]' : 'RLP bytes as hex';
    input.setAttribute('aria-label', label.textContent);
    update();
  };
  const load = (m, s, n = null) => { names = n; text[m] = s; setMode(m, true); };

  body.append(
    h('div.rl-top', modeSeg, btn('Reset', () => { text.decode = '0xc88363617483646f67'; load('encode', startText); }, { cls: 'btn-sm btn-ghost', icon: 'reset' })),
    h('div.field', label, input),
    h('div.rl-pre', PRESETS.map(([l, s]) => btn(l, () => load('encode', s), { cls: 'btn-sm' })),
      TXS.map(([l, j]) => btn(l, () => { const tx = txFromRpc(j); load('decode', '0x' + bytesToHex(encodeTx(tx)), signedFields(tx.type)); }, { cls: 'btn-sm' }))),
    h('div', { style: { marginTop: '12px' } }, msg), view);

  const spans = [];
  let pinned = null;
  const hl = (n, on) => { for (const sp of spans) if (sp.s >= n.start && sp.e <= n.end) sp.el.classList.toggle('hl', on); };
  const span = (bytes, s, e, cls) => { if (e > s) { const sp = h(`span.f.f-${cls}`, bytesToHex(bytes.subarray(s, e))); spans.push({ s, e, el: sp }); hexBox.append(sp); } };

  const describe = (b, n) => {
    const p = b[n.start], len = n.end - n.dataStart, ll = n.dataStart - n.start - 1;
    const long = ll > 0 ? `${hx(n.list ? 0xf7 : 0xb7)} + ${ll} length byte${ll > 1 ? 's' : ''}, then the length ${fmt(len)}` : '';
    if (n.list) return !len ? 'empty list' : `list of ${n.items.length} item${n.items.length > 1 ? 's' : ''}, payload ${fmt(len)} byte${len > 1 ? 's' : ''}. Prefix ${long || `0xc0 + ${len} = ${hx(p)}`}`;
    if (n.dataStart === n.start) return 'one byte below 0x80: it is its own encoding, no prefix';
    if (!len) return 'empty string. The number 0 is written this way';
    return `string of ${fmt(len)} byte${len > 1 ? 's' : ''}. Prefix ${long || `0x80 + ${len} = ${hx(p)}`}`;
  };
  const value = (bs) => {
    const parts = ['0x' + (bs.length > 40 ? short(bytesToHex(bs), 24) : bytesToHex(bs))];
    if (bs.length > 2 && isText(bs)) parts.push(`as text: "${new TextDecoder().decode(bs)}"`);
    if (bs.length <= 8 && bs[0] !== 0) parts.push(`as a number: ${bytesToBig(bs).toLocaleString('en-US')}`);
    return parts.join(' · ');
  };

  const walk = (b, n, depth, name) => {
    const self = !n.list && n.dataStart === n.start;
    if (!self) span(b, n.start, n.start + 1, n.list ? 'type' : 'gas');
    span(b, n.start + 1, n.dataStart, 'id');
    const row = h('button.rl-row', { type: 'button', style: { marginLeft: `${Math.min(depth, 6) * 18}px` } },
      h(`span.pf.f-${self ? 'data' : n.list ? 'type' : 'gas'}`, bytesToHex(b.subarray(n.start, self ? n.end : n.dataStart))),
      h('span', name && h('span.nm', name + ': '), describe(b, n)),
      !n.list && !self && n.end > n.dataStart && h('span.val', value(b.subarray(n.dataStart, n.end))),
      self && h('span.val', value(b.subarray(n.start, n.end))));
    row.addEventListener('mouseenter', () => hl(n, true));
    row.addEventListener('mouseleave', () => pinned !== row && hl(n, false));
    row.addEventListener('click', () => {
      if (pinned) { pinned.classList.remove('hl'); for (const sp of spans) sp.el.classList.remove('hl'); }
      pinned = pinned === row ? null : row;
      if (pinned) { row.classList.add('hl'); hl(n, true); }
    });
    tree.append(row);
    if (n.list) n.items.forEach((c, i) => walk(b, c, depth + 1, depth === 0 && names && names.length === n.items.length ? names[i] : null));
    else span(b, n.dataStart, n.end, 'data');
  };

  const update = () => {
    spans.length = 0; pinned = null;
    hexBox.replaceChildren(); tree.replaceChildren();
    try {
      let b, off = 0, typed = null;
      if (mode === 'encode') b = encode(parse(input.value));
      else {
        const s = input.value.replace(/\s+/g, '').replace(/^0x/i, '');
        if (!s) throw new Error('Paste RLP bytes as hex, for example 0xc88363617483646f67.');
        if (/[^0-9a-f]/i.test(s)) throw new Error('This is not hex. Use only 0-9 and a-f.');
        if (s.length % 2) throw new Error('Odd number of hex digits. A byte is two digits, so one is missing.');
        b = hexToBytes(s);
        if (b[0] >= 1 && b[0] <= 4 && b[1] >= 0xc0) { off = 1; typed = b[0]; }
      }
      const node = decodeNode(b, off);
      if (node.end !== b.length) throw new Error(`RLP: ${b.length - node.end} extra byte(s) after the first item. A valid encoding is exactly one item.`);
      if (typed) {
        span(b, 0, 1, 'sig');
        if (!names) names = signedFields(typed);
        tree.append(h('div.rl-row', { style: { cursor: 'default' } }, h('span.pf.f-sig', bytesToHex(b.subarray(0, 1))), h('span', `transaction type ${typed}. This byte is not RLP; the list after it is. The field names below come from the transaction format, not from the bytes.`)));
      }
      walk(b, node, 0, null);
      outLabel.textContent = `${fmt(b.length)} byte${b.length > 1 ? 's' : ''}`;
      setOut(result, '0x' + bytesToHex(b));
      msg.replaceChildren();
      view.hidden = false;
      input.classList.remove('bad');
    } catch (e) {
      view.hidden = true;
      input.classList.toggle('bad', !!input.value.trim());
      msg.replaceChildren(status(false, e.message.replace(/^RLP: (.)/, (_, c) => 'Invalid RLP: ' + c)));
    }
  };

  input.addEventListener('input', debounce(() => { names = null; update(); }, 80));
  setMode(mode, true);
}
