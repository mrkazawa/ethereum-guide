// ABI lab: a function signature and values → selector + annotated 32-byte words, or calldata → decoded arguments.
// opts: {"mode":"decode","preset":"usdt"} (presets: usdt | string | array | clash)
import { h, frame, css, seg, out, setOut, fmt, debounce } from '../ui/dom.js?v=99d03820';
import { bytesToHex, hexToBytes, utf8 } from '../lib/bytes.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import { parseSig, typeName, encodeWords, encodeCall, decodeCall } from '../lib/abi.js?v=99d03820';
import { TX_ERC20 } from '../lib/data.js?v=99d03820';

css('abi-lab', `
.ab-presets { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0; }
.ab-presets button.on { border-color: var(--text-2); color: var(--text); background: var(--surface-3); }
.ab-in { display: grid; gap: 10px; }
.ab-in .textarea { min-height: 96px; word-break: break-all; }
.ab-h { margin: 16px 0 6px; font: 700 14px var(--sans); color: var(--muted); }
.ab-hash { font: 14px/1.55 var(--mono); word-break: break-all; color: var(--muted); padding: 7px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
.ab-hash b { color: var(--accent); font-weight: 700; background: var(--accent-soft); padding: 1px 2px; border-radius: 2px; }
.ab-words { display: grid; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
.ab-w { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 0 10px; padding: 7px 10px; }
.ab-w + .ab-w { border-top: 1px solid var(--border); } /* divider */
.ab-w .o { font: 14px/1.55 var(--mono); color: var(--muted); }
.ab-w .x { font: 14px/1.55 var(--mono); color: var(--text); word-break: break-all; }
.ab-w .x i { font-style: normal; color: var(--muted); }
.ab-w .n { grid-column: 2; font-size: 14px; color: var(--text-2); }
.ab-w.sel .x { color: var(--accent); font-weight: 700; }
.ab-vals { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.ab-vals li { margin: 0; font: 14px/1.5 var(--mono); color: var(--text); word-break: break-all; }
.ab-vals span { font-family: var(--sans); color: var(--muted); }
`);

const A1 = '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf', A2 = '0x2B5AD5c4795c026514f8317c7a215E218DcCD6cF';
const PRESETS = {
  usdt: ['Real USDT transfer', 'transfer(address,uint256)', '0x74aa5387681505c806ff1e972b12cdfd01406828, 39600000', TX_ERC20.input],
  string: ['A string', 'setGreeting(string)', '"hello"'],
  array: ['An array', 'airdrop(address[],uint256)', `[${A1}, ${A2}], 5`],
  clash: ['Same selector', 'many_msg_babbage(bytes1)', '0x00'],
};

// "0xabc…, 5, [1, 2], "text"" → nested arrays of strings (the encoder converts each one by its type)
function parseValues(text) {
  const items = []; let cur = '', depth = 0, q = null;
  for (const c of text) {
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === '\'') q = c;
    if (c === '[') depth++;
    if (c === ']') depth--;
    if (c === ',' && depth === 0) { items.push(cur); cur = ''; } else cur += c;
  }
  if (q) throw new Error('A quote is not closed.');
  if (depth) throw new Error('A [ bracket is not closed.');
  if (cur.trim() || items.length) items.push(cur);
  return items.map((s) => {
    s = s.trim();
    if (s[0] === '[' && s.endsWith(']')) return parseValues(s.slice(1, -1));
    if (/^(".*"|'.*')$/s.test(s)) return s.slice(1, -1);
    return /^\d[\d_]*$/.test(s) ? s.replace(/_/g, '') : s;
  });
}
const showVal = (v) => (Array.isArray(v) ? `[${v.map(showVal).join(', ')}]` : typeof v === 'bigint' ? fmt(v) + (v > 9n ? ` (0x${v.toString(16)})` : '') : typeof v === 'boolean' ? String(v) : /^0x/.test(v) ? v : `"${v}"`);
const friendly = (e) => (e instanceof SyntaxError ? 'A number is expected here: digits only, or 0x hex.' : e.message);

export default function abiLab(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'ABI lab', sub: 'Change the signature or a value and read the words.' });
  let mode = opts.mode === 'decode' ? 'decode' : 'encode';

  const modeSeg = seg([['encode', 'Encode a call'], ['decode', 'Decode calldata']], mode, (v) => { if (v === 'decode') { try { dataIn.value = '0x' + bytesToHex(encodeCall(sigIn.value, parseValues(valIn.value))); } catch { /* keep what is there */ } } mode = v; draw(); });
  const presetBtns = h('div.ab-presets', Object.entries(PRESETS).map(([k, p]) => h('button.btn.btn-sm', { type: 'button', 'data-k': k, on: { click: () => setPreset(k) } }, p[0])));
  const sigIn = h('input.input.mono', { spellcheck: false, autocomplete: 'off', autocapitalize: 'off', id: 'ab-sig' + (abiLab.n = (abiLab.n || 0) + 1) });
  const valIn = h('input.input.mono', { spellcheck: false, autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Values, separated by commas' });
  const dataIn = h('textarea.textarea.mono', { spellcheck: false, rows: 4, 'aria-label': 'Calldata in hex' });
  const valField = h('div.field', h('label', 'Values, separated by commas'), valIn), dataField = h('div.field', h('label', 'Calldata (hex)'), dataIn);
  const err = h('div.w-error', { role: 'alert' }), res = h('div', { 'aria-live': 'polite' });
  body.append(modeSeg, presetBtns, h('div.ab-in', h('div.field', h('label', { for: sigIn.id }, 'Function signature'), sigIn), valField, dataField), err, res);
  setFoot('Offsets inside the arguments count from the first word after the selector.');

  const setPreset = (k) => {
    const [, sig, vals, data] = PRESETS[k];
    for (const b of presetBtns.children) b.classList.toggle('on', b.dataset.k === k);
    sigIn.value = sig; valIn.value = vals;
    dataIn.value = data || '0x' + bytesToHex(encodeCall(sig, parseValues(vals)));
    draw();
  };

  const draw = () => {
    valField.hidden = mode !== 'encode'; dataField.hidden = mode !== 'decode';
    err.textContent = ''; res.replaceChildren();
    for (const i of [sigIn, valIn, dataIn]) i.classList.remove('bad');
    let sig;
    try { sig = parseSig(sigIn.value); } catch (e) { sigIn.classList.add('bad'); err.textContent = 'Signature: ' + e.message + '. Use the function name and the types only, such as transfer(address,uint256).'; return; }
    const hash = bytesToHex(keccak256(utf8(sig.canonical))), selHex = hash.slice(0, 8);
    let words = null, values = null, data;
    try {
      if (mode === 'encode') {
        values = parseValues(valIn.value);
        words = encodeWords(sig.types, values);
        data = encodeCall(sig.canonical, values);
      } else {
        try { data = hexToBytes(dataIn.value); } catch (e) { throw new Error('Calldata: ' + e.message + '.'); }
        if (data.length < 4) throw new Error('Calldata is shorter than 4 bytes, so it has no selector.');
        if (bytesToHex(data.subarray(0, 4)) !== selHex) throw new Error(`The calldata starts with ${bytesToHex(data.subarray(0, 4))}, but ${sig.canonical} has the selector ${selHex}. This data calls a different function.`);
        if ((data.length - 4) % 32) throw new Error(`After the selector there are ${data.length - 4} bytes. Arguments come in whole 32-byte words.`);
        values = decodeCall(sig.canonical, data);
        try { const w = encodeWords(sig.types, values); if (w.length * 32 === data.length - 4 && w.every((x, i) => bytesToHex(x.w) === bytesToHex(data.subarray(4 + i * 32, 36 + i * 32)))) words = w; } catch { /* odd but decodable layout: show plain words */ }
        if (!words) words = Array.from({ length: (data.length - 4) / 32 }, (_, i) => ({ w: data.subarray(4 + i * 32, 36 + i * 32), note: `word ${i}` }));
      }
    } catch (e) { (mode === 'encode' ? valIn : dataIn).classList.add('bad'); err.textContent = friendly(e); }

    const hashEl = h('div.ab-hash', h('b', selHex), hash.slice(8));
    res.append(h('div.ab-h', `keccak256("${sig.canonical}"): the first 4 bytes are the selector`), hashEl);
    if (!words) return;
    const row = (off, hex, note, cls) => h(`div.ab-w${cls || ''}`, h('span.o', '0x' + off.toString(16).padStart(2, '0')), h('span.x', { html: hex.replace(/^(0{2,})(?=.)/, '<i>$1</i>').replace(/([1-9a-f][0-9a-f]*?)(0{8,})$/, '$1<i>$2</i>') }), h('span.n', note));
    res.append(h('div.ab-h', `Calldata: ${fmt(data.length)} bytes = 4 + ${words.length} × 32`),
      h('div.ab-words', row(0, selHex, 'selector: which function to run', '.sel'), words.map((w, i) => row(4 + i * 32, bytesToHex(w.w), w.note))));
    if (mode === 'decode') res.append(h('div.ab-h', 'Decoded arguments'), h('ul.ab-vals', values.length ? values.map((v, i) => h('li', h('span', `arg ${i} (${typeName(sig.types[i])}) = `), showVal(v))) : h('li', h('span', 'This function takes no arguments.'))));
    else { const o = out(''); setOut(o, '0x' + bytesToHex(data)); res.append(h('div.ab-h', 'The whole calldata'), o); }
  };

  const onEdit = debounce(() => { for (const b of presetBtns.children) b.classList.remove('on'); draw(); }, 120);
  for (const i of [sigIn, valIn, dataIn]) i.addEventListener('input', onEdit);
  setPreset(PRESETS[opts.preset] ? opts.preset : 'usdt');
}
