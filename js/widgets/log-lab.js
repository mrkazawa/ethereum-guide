// Log lab: build an ERC-20 Transfer log (topics, data, gas), light its bits in the 2,048-bit bloom of a real block,
// and ask that bloom whether an address or topic could be in the block.
import { h, s, frame, css, btn, status, legend, fmt, debounce } from '../ui/dom.js?v=99d03820';
import { bytesToHex, hexToBytes, bigToBytes } from '../lib/bytes.js?v=99d03820';
import { eventTopic, encode } from '../lib/abi.js?v=99d03820';
import { bloomBits, getBit, countBits } from '../lib/bloom.js?v=99d03820';
import { BLOCK, TX_ERC20 } from '../lib/data.js?v=99d03820';

css('log-lab', `
.ll-in { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
@media (max-width: 640px) { .ll-in { grid-template-columns: 1fr; } }
.ll-h { margin: 18px 0 6px; font: 700 15px var(--sans); color: var(--text); display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
.ll-log { display: grid; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
.ll-r { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 2px 12px; padding: 7px 10px; font-size: 14px; }
.ll-r + .ll-r { border-top: 1px solid var(--border); } /* divider */
@media (max-width: 640px) { .ll-r { grid-template-columns: 1fr; } }
.ll-r .k { color: var(--text-2); display: flex; gap: 8px; align-items: center; }
.ll-r .k i { width: 12px; height: 12px; border-radius: 2px; background: var(--c); flex: none; }
.ll-r .v { font: 14px/1.5 var(--mono); color: var(--text); word-break: break-all; }
.ll-r .v em { font-style: normal; color: var(--muted); }
.ll-r .b { grid-column: 2; color: var(--muted); font-size: 14px; }
@media (max-width: 640px) { .ll-r .b { grid-column: 1; } }
.ll-r .b b { font-family: var(--mono); color: var(--text); }
.ll-r .b b.no { color: var(--bad); }
.ll-grid { border: 1px solid var(--border-2); border-radius: var(--r); background: var(--bg); display: block; }
.ll-q { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
.ll-ans { display: grid; gap: 8px; margin-top: 8px; }
.ll-ans .status span b { font-family: var(--mono); }
`);

const USDT = '0xdAC17F958D2ee523a2206206994597C13D831ec7', SIG = 'Transfer(address,address,uint256)';
const REAL = { from: TX_ERC20.from, to: '0x' + TX_ERC20.input.slice(34, 74), amount: String(BigInt('0x' + TX_ERC20.input.slice(74))) };
const BLOOM = hexToBytes(BLOCK.logsBloom), NUM = fmt(BigInt(BLOCK.number)), SET = countBits(BLOOM);
const COL = ['var(--good)', 'var(--violet)', 'var(--teal)', 'var(--pink)'];
const isAddr = (x) => /^0x[0-9a-f]{40}$/i.test(x);
const pad = (a) => bigToBytes(BigInt(a));
const QUICK = [['USDT contract', USDT], ['Transfer event', SIG], ['Approval event', 'Approval(address,address,uint256)'], ['Deposit contract', '0x00000000219ab540356cBB839Cbe05303d7705Fa'], ['Deposit event', 'Deposit(address,uint256)']];

// one bloom test, with the evidence: [[bit, 0|1] × 3]
const test = (bytes) => { const bits = bloomBits(bytes).map((b) => [b, getBit(BLOOM, b)]); return { bits, maybe: bits.every((x) => x[1]) }; };
const bitList = (bits) => bits.flatMap(([b, on], i) => [i ? ', ' : '', h(`b${on ? '' : '.no'}`, `${b}${on ? '' : ' (0 in the block)'}`)]);

export default function logLab(el) {
  const { body } = frame(el, { title: 'Logs and the bloom filter', sub: 'Change the recipient and see if the block could still hold this log.' });
  const inp = (label, value, extra = {}) => { const id = 'll' + (logLab.n = (logLab.n || 0) + 1), i = h('input.input.mono', { id, value, spellcheck: false, autocomplete: 'off', autocapitalize: 'off', ...extra }); return [h('div.field', h('label', { for: id }, label), i), i]; };
  const [fTok, tok] = inp('Token contract (it emits the log)', USDT), [fFrom, from] = inp('from (indexed)', REAL.from), [fTo, to] = inp('to (indexed)', REAL.to), [fAmt, amt] = inp('amount (smallest units)', REAL.amount, { inputmode: 'numeric' });
  const err = h('div.w-error', { role: 'alert' }), logEl = h('div.ll-log'), gasEl = h('p'), grid = h('div'), key = h('div'), verdict = h('div', { 'aria-live': 'polite' });
  const [fQ, q] = inp('An address, a 32-byte topic or an event signature', USDT), ans = h('div.ll-ans', { 'aria-live': 'polite' });
  const reset = btn('Reset to the real transfer', () => { tok.value = USDT; from.value = REAL.from; to.value = REAL.to; amt.value = REAL.amount; draw(); }, { icon: 'reset', cls: 'btn-sm' });
  body.append(
    h('div.ll-in', fTok, fAmt, fFrom, fTo), err,
    h('div.ll-h', h('span', `The log: ${SIG}`), reset), logEl, gasEl,
    h('div.ll-h', `Its bits in the bloom of block ${NUM}`), grid, key, verdict,
    h('div.ll-h', `Ask the bloom of block ${NUM}`), fQ,
    h('div.ll-q', QUICK.map(([label, v]) => btn(label, () => { q.value = v; ask(); }, { cls: 'btn-sm' }))), ans);

  const draw = () => {
    err.textContent = '';
    const bad = [[tok, isAddr(tok.value.trim())], [from, isAddr(from.value.trim())], [to, isAddr(to.value.trim())], [amt, /^\d{1,77}$/.test(amt.value.trim().replace(/[,_]/g, ''))]];
    for (const [i, ok] of bad) i.classList.toggle('bad', !ok);
    if (bad.some((x) => !x[1])) { err.textContent = bad[3][1] ? 'An address is 0x followed by 40 hex characters.' : 'The amount is a whole number of the token’s smallest units.'; return; }
    const data = encode(['uint256'], [amt.value.trim().replace(/[,_]/g, '')]);
    const items = [
      ['address', hexToBytes(tok.value.trim()), 'the contract that emitted it'],
      ['topic 0', eventTopic(SIG), `keccak256("${SIG}")`],
      ['topic 1', pad(from.value.trim()), 'from, padded to 32 bytes'],
      ['topic 2', pad(to.value.trim()), 'to, padded to 32 bytes'],
    ].map(([name, bytes, note], i) => ({ name, bytes, note, c: COL[i], ...test(bytes) }));
    const zeros = (x) => { const m = bytesToHex(x).match(/^(0{8,})(.*)$/); return m ? [h('em', m[1]), m[2]] : bytesToHex(x); };
    logEl.replaceChildren(...items.map((it) => h('div.ll-r', h('span.k', h('i', { style: { '--c': it.c }, 'aria-hidden': 'true' }), it.name), h('span.v', zeros(it.bytes)), h('span.b', it.note, ' · bits ', bitList(it.bits)))),
      h('div.ll-r', h('span.k', 'data'), h('span.v', zeros(data)), h('span.b', 'amount: not indexed, so it is not in the bloom')));
    gasEl.textContent = `LOG3 costs 375 + 3 × 375 + 8 × ${data.length} = ${fmt(375 + 3 * 375 + 8 * data.length)} gas.`;

    // 64 × 32 cells; bit 2,047 is top left, bit 0 bottom right, the order of the 256 bytes in the header
    const xy = (bit) => [(63 - (bit % 64)) * 10, (31 - (bit >> 6)) * 10];
    let d = '';
    for (let b = 0; b < 2048; b++) if (getBit(BLOOM, b)) { const [x, y] = xy(b); d += `M${x + 2} ${y + 2}h6v6h-6z`; }
    const svg = s('svg', { viewBox: '-2 -2 644 324', class: 'svgbox ll-grid', role: 'img', 'aria-label': `The 2,048 bits of the block’s bloom filter, ${SET} of them set, with the bits of this log marked` }, s('path', { d, style: 'fill: var(--border-2)' }));
    for (const it of items) for (const [b, on] of it.bits) { const [x, y] = xy(b); svg.append(s('rect', { x: x - 5, y: y - 5, width: 20, height: 20, rx: 2, style: on ? `fill: ${it.c}` : `fill: var(--bg); stroke: var(--bad); stroke-width: 3; stroke-dasharray: 5 3` }, s('title', { text: `${it.name}: bit ${b}` }))); }
    grid.replaceChildren(svg);
    key.replaceChildren(legend([...items.map((it) => ['box', it.c, it.name]), ['box', 'var(--border-2)', `set by the block’s logs (${SET} of 2,048)`], ['outline', 'var(--bad)', 'needed by your log, 0 in the block']]));
    const miss = items.flatMap((it) => it.bits.filter((x) => !x[1]).map((x) => x[0]));
    const real = tok.value.trim().toLowerCase() === USDT.toLowerCase() && from.value.trim().toLowerCase() === REAL.from && to.value.trim().toLowerCase() === REAL.to;
    verdict.replaceChildren(miss.length
      ? status(false, `Bit ${fmt(miss[0])} is 0 in the block’s bloom, so this log is definitely not in block ${NUM}. No receipt has to be read.`)
      : status(true, `Every bit is set: block ${NUM} may contain this log.${real ? ' It does: this is the log of its USDT transfer.' : ' Only reading the receipts can tell.'}`));
  };

  const ask = () => {
    const v = q.value.trim();
    q.classList.remove('bad');
    let tests;
    try {
      if (isAddr(v)) tests = [['As the contract that emitted a log (20 bytes)', hexToBytes(v)], ['As an indexed address in a topic (padded to 32 bytes)', pad(v)]];
      else if (/^0x[0-9a-f]{64}$/i.test(v)) tests = [['As a topic', hexToBytes(v)]];
      else if (/\(.*\)/.test(v)) tests = [[`As topic 0 = keccak256("${v.replace(/\s+/g, '')}") = ${bytesToHex(eventTopic(v)).slice(0, 8)}…`, eventTopic(v)]];
      else throw new Error('x');
    } catch { q.classList.add('bad'); ans.replaceChildren(h('div.w-error', 'Type an address (0x + 40 hex), a topic (0x + 64 hex) or an event signature such as Transfer(address,address,uint256).')); return; }
    ans.replaceChildren(...tests.map(([label, bytes]) => { const t = test(bytes); return status(t.maybe, h('span', `${label}: `, h('strong', t.maybe ? 'maybe' : 'definitely not'), '. Bits ', bitList(t.bits), t.maybe ? ' are all set.' : '.')); }));
  };

  for (const i of [tok, from, to, amt]) i.addEventListener('input', debounce(draw, 120));
  q.addEventListener('input', debounce(ask, 120));
  draw(); ask();
}
