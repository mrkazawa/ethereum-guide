// Transaction decoder: colour-coded raw bytes of a real transaction, its hash and the sender recovered from the signature.
// opts: data-preset="first|transfer|erc20|blob|setcode", data-compact (no presets, no paste box)
import { h, frame, css, seg, out, btn, sleep, reducedMotion, debounce, fmt } from '../ui/dom.js?v=99d03820';
import { hexView, legend } from '../ui/hexview.js?v=99d03820';
import { txFields } from '../ui/txview.js?v=99d03820';
import { hexToBytes } from '../lib/bytes.js?v=99d03820';
import { decodeTx, encodeTx, txFromRpc, txHash, txSender, toChecksum, formatUnits, TX_TYPES } from '../lib/eth.js?v=99d03820';
import { decodeCall } from '../lib/abi.js?v=99d03820';
import { FIRST_TX, TX_TRANSFER, TX_ERC20, TX_BLOB, TX_SETCODE } from '../lib/data.js?v=99d03820';

css('tx-decoder', `
.txd-top { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
.txd-paste { margin-bottom: 12px; }
.txd-about { font-size: 14px; color: var(--muted); min-height: 2.9em; }
.txd-bar { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px 12px; flex-wrap: wrap; margin-top: 10px; }
.txd-bar .row { margin-bottom: 0 !important; }
.txd-hex { max-height: 300px; overflow-y: auto; padding: 8px 10px; margin-top: 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
.txd-hex .f { transition: opacity .2s var(--ease), background-color .15s var(--ease), color .15s var(--ease); }
.txd-hex .f.cur { background: var(--fc); color: var(--bg); outline: 2px solid var(--fc); outline-offset: 1px; }
.txd-hex .f.dim { opacity: .2; }
.txd-cap { min-height: 64px; margin-top: 10px; padding: 10px 12px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); font-size: 14px; color: var(--text-2); }
.txd-cap b { color: var(--fc, var(--text)); }
.txd-ids { margin-top: 14px; }
.txd-ids dt { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
@media (max-width: 560px) { .txd-ids { grid-template-columns: 1fr; gap: 4px; } .txd-ids dd { margin-bottom: 8px; } }
.txd-call { margin-top: 10px; padding: 10px 12px; border-radius: var(--r); border: 1px solid var(--border); background: var(--bg-2); font-size: 14px; color: var(--text-2); }
.txd-call code { font: 14px var(--mono); color: var(--text); word-break: break-all; }
.txd-fields { max-height: 440px; overflow-y: auto; }
.txd-all { margin-top: 14px; }
.txd-all summary { cursor: pointer; min-height: 32px; color: var(--text-2); font-weight: 700; font-size: 14px; }
`);

const USDT = '0xdac17f958d2ee523a2206206994597c13d831ec7';
const PRESETS = {
  first: { label: 'First tx, 2015', rpc: FIRST_TX, about: 'Block 46,147, 7 August 2015: the first transaction on Ethereum. No type byte, one gas price, and no chain ID yet.' },
  transfer: { label: 'Transfer', rpc: TX_TRANSFER, about: 'A plain ether transfer from block 26,620,797 (13 December 2026). The data field is empty.' },
  erc20: { label: 'USDT transfer', rpc: TX_ERC20, about: 'A USDT transfer from the same block. Value is 0: the tokens move inside the contract named in “to”, and the data says who gets how much.' },
  blob: { label: 'Blob', rpc: TX_BLOB, about: 'A type-3 transaction with 5 blob hashes. The blobs themselves travel outside these bytes.' },
  setcode: { label: 'Set code', rpc: TX_SETCODE, about: 'A type-4 transaction. Its authorization list points an account at contract code.' },
};

// Friendly text for the commonest paste mistakes; the library message covers the rest.
function parse(text) {
  const hex = String(text).replace(/\s+/g, '').replace(/^0x/i, '');
  if (!hex) throw new Error('Paste the raw bytes of a signed transaction in hex.');
  if (/[^0-9a-f]/i.test(hex)) throw new Error('Only the characters 0-9 and a-f are hex. Remove everything else.');
  if (hex.length % 2) throw new Error('A hex digit is missing: every byte is two characters.');
  if (hex.length === 64) throw new Error('That is 32 bytes, the size of a transaction hash. Paste the whole signed transaction instead.');
  if (hex.length === 40) throw new Error('That is 20 bytes, the size of an address. Paste the whole signed transaction instead.');
  const raw = hexToBytes(hex);
  return { raw, tx: decodeTx(raw) };
}

export default function txDecoder(el, opts = {}) {
  const compact = opts.compact != null && opts.compact !== 'false';
  let preset = PRESETS[opts.preset] ? opts.preset : 'erc20';
  const { body, setFoot } = frame(el, { title: 'Transaction decoder', sub: 'Hover any byte. Click to pin it.', tag: 'Real bytes' });

  const about = h('div.txd-about');
  const ta = h('textarea.textarea.mono', { rows: 4, placeholder: 'Raw signed transaction in hex, for example 02f86f01…', spellcheck: false, 'aria-label': 'Raw transaction hex' });
  const err = h('div.w-error', { role: 'alert' });
  const paste = h('div.txd-paste', { hidden: true }, ta, err);
  const presetSeg = seg([...Object.entries(PRESETS).map(([k, p]) => [k, p.label]), ['custom', 'Paste']], preset, (v) => {
    stop = true;
    if (v === 'custom') { paste.hidden = false; about.textContent = 'Your transaction. Nothing leaves this page.'; if (ta.value.trim()) load(ta.value); ta.focus(); }
    else { preset = v; paste.hidden = true; load(); }
  });
  const view = h('div');
  body.append(compact ? null : h('div.txd-top', presetSeg), compact ? null : paste, about, view);
  ta.addEventListener('input', debounce(() => load(ta.value), 200));

  let stop = false, sweeping = false;

  function load(custom) {
    stop = true;
    err.textContent = '';
    let raw, tx, known = null;
    try {
      if (custom != null) ({ raw, tx } = parse(custom));
      else { known = PRESETS[preset].rpc; tx = txFromRpc(known); raw = encodeTx(tx); about.textContent = PRESETS[preset].about; }
    } catch (e) { err.textContent = `Can’t decode: ${e.message}`; ta.classList.add('bad'); return; }
    ta.classList.remove('bad');
    render(raw, tx, known);
  }

  function render(raw, tx, known) {
    const fields = txFields(raw);
    const hv = hexView(raw, fields);
    const hexEl = hv.querySelector('.hex'), table = hv.querySelector('.fields');
    table.classList.add('txd-fields');
    const cap = h('div.txd-cap', h('b', TX_TYPES[tx.type].name), ` · type ${tx.type} · ${fmt(raw.length)} bytes · ${fields.length} parts. `, 'Press ', h('b', 'Read field by field'), ' to go through them in order.');
    const walkB = btn('Read field by field', () => sweep(hv, fields, cap, walkB, raw), { cls: 'btn-sm', icon: 'play' });

    const hash = txHash(raw);
    let sender, senderErr = '';
    try { sender = toChecksum(txSender(tx)); } catch (e) { senderErr = e.message; }
    const same = (ok) => h(`span.chip.${ok ? 'good' : 'bad'}`, ok ? 'same as on mainnet' : 'differs from mainnet');
    const ids = h('dl.kv.txd-ids',
      h('dt', 'Hash', known && same(known.hash === hash)), h('dd', out(hash)),
      h('dt', 'Sender', known && sender && same(known.from === sender.toLowerCase())),
      h('dd', sender ? out(sender) : h('div.w-error', `No sender: ${senderErr}. The signature bytes are not a valid signature.`)));

    view.replaceChildren(
      h('div.txd-bar', legend([...new Set(fields.map((f) => f.group))]), walkB),
      h('div.txd-hex', hexEl), cap, ids, callInfo(tx),
      h('details.txd-all', { open: !compact }, h('summary', 'Every field'), hv));
    setFoot(h('span', 'Hash = Keccak-256 of exactly these bytes. No field holds the sender: it is recovered from y parity, r and s.'));
  }

  // The one call every wallet shows: an ERC-20 transfer(address,uint256).
  function callInfo(tx) {
    if (!tx.data.startsWith('0xa9059cbb') || tx.data.length !== 138) return null;
    try {
      const [to, amount] = decodeCall('transfer(address,uint256)', tx.data);
      const usdt = (tx.to || '').toLowerCase() === USDT;
      return h('div.txd-call', 'The data is a call: ', h('code', 'transfer(address,uint256)'), h('br'),
        'to ', h('code', toChecksum(to)), h('br'),
        'amount ', h('code', fmt(amount)), usdt ? ` = ${formatUnits(amount, 6)} USDT (6 decimals)` : ' of the token’s smallest unit');
    } catch { return null; }
  }

  async function sweep(hv, fields, cap, b, raw) {
    if (sweeping) { stop = true; return; }
    sweeping = true; stop = false;
    b.lastChild.textContent = 'Stop';
    const spans = [...hv.spans.entries()];
    spans.forEach(([, sp]) => sp.classList.add('dim'));
    const byKey = new Map(fields.map((f) => [f.key, f]));
    for (const [key, sp] of spans) {
      if (stop) break;
      const f = byKey.get(key), n = f.end - f.start;
      sp.classList.remove('dim'); sp.classList.add('cur');
      sp.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
      cap.style.setProperty('--fc', `var(--f-${f.group})`);
      cap.replaceChildren(h('b', f.label), ` · ${n} byte${n === 1 ? '' : 's'} · ${String(f.value).slice(0, 90)}`, h('br'), f.info);
      await sleep(reducedMotion() ? 60 : Math.min(1500, 900 + n * 6));
      sp.classList.remove('cur');
    }
    spans.forEach(([, sp]) => sp.classList.remove('dim', 'cur'));
    if (!stop) { cap.style.removeProperty('--fc'); cap.replaceChildren(h('b', 'Done. '), `${fields.length} parts, ${fmt(raw.length)} bytes. Every node reads a transaction in exactly this order.`); }
    sweeping = false; stop = false;
    if (b.isConnected) b.lastChild.textContent = 'Read field by field';
  }

  if (opts.hex) { presetSeg.set('custom'); paste.hidden = false; ta.value = String(opts.hex); load(ta.value); } else load();
  return () => { stop = true; };
}
