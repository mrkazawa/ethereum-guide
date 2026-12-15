// Transaction signer: build a type-2 transfer, watch every step from fields to hash, then try to cheat.
import { h, frame, css, btn, out, setOut, status } from '../ui/dom.js?v=99d03820';
import { hexView, legend } from '../ui/hexview.js?v=99d03820';
import { txFields } from '../ui/txview.js?v=99d03820';
import { bytesToHex } from '../lib/bytes.js?v=99d03820';
import { encodeTx, decodeTx, signingHash, signTx, txHash, txSender, addressFromPriv, toChecksum, isAddress, parseUnits } from '../lib/eth.js?v=99d03820';

css('tx-signer', `
.txs-key { display: flex; gap: 6px 12px; flex-wrap: wrap; align-items: baseline; padding: 10px 12px; margin-bottom: 14px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); font-size: 14px; color: var(--text-2); }
.txs-key code { font: 14px var(--mono); color: var(--text); word-break: break-all; }
.txs-form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 12px; }
.txs-form .wide { grid-column: 1 / -1; }
@media (max-width: 560px) { .txs-form { grid-template-columns: 1fr 1fr; } }
.txs-form .input { min-height: 44px; }
.txs-err { min-height: 1.5em; margin-top: 6px; }
.txs-steps { list-style: none; margin: 8px 0 0 !important; padding: 0 !important; display: grid; gap: 14px; counter-reset: txs; }
.txs-steps > li { margin: 0 !important; display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 4px 10px; counter-increment: txs; }
.txs-steps > li::before { content: counter(txs); grid-row: 1 / span 2; width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--border-2); display: grid; place-items: center; font: 700 14px/1 var(--mono); color: var(--text); }
.txs-steps b { font-size: 15px; color: var(--text); }
.txs-steps small { font-size: 14px; color: var(--muted); font-weight: 400; margin-left: 6px; }
.txs-steps .body { grid-column: 2; min-width: 0; display: grid; gap: 6px; }
.txs-steps .hex { padding: 7px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); line-height: 1.9; }
.txs-sig { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 10px; font: 14px/1.55 var(--mono); color: var(--f-sig); word-break: break-all; padding: 7px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
.txs-sig span { color: var(--muted); font-family: var(--sans); }
.txs-try { margin-top: 18px; padding: 12px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface-2); display: grid; gap: 10px; }
.txs-try .btn { min-height: 44px; }
.txs-try .hex { padding: 7px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); line-height: 1.9; }
.txs-try p { margin: 0; }
.txs-try code { font: 14px var(--mono); color: var(--text); word-break: break-all; }
`);

const KEY = 1n; // toy key: everyone knows it
const DEF = { to: toChecksum(addressFromPriv(2n)), value: '0.01', nonce: '0', maxFee: '2', tip: '0.1', chainId: '1' };
const int = (s, name, min = 0n) => { s = String(s).trim(); if (!/^\d+$/.test(s)) throw new Error(`${name} must be a whole number`); const v = BigInt(s); if (v < min) throw new Error(`${name} must be at least ${min}`); return v; };
const amount = (s, name, dec) => { try { return parseUnits(s, dec); } catch (e) { throw new Error(`${name}: ${e.message.toLowerCase()}`); } };

export default function txSigner(el) {
  const { body, setFoot } = frame(el, { title: 'Sign a transaction', sub: 'Change any field and watch every step below', tag: 'Toy key' });
  const me = toChecksum(addressFromPriv(KEY));
  const inp = {};
  const field = (k, label, mono, wide) => {
    inp[k] = h(`input.input${mono ? '.mono' : ''}`, { value: DEF[k], spellcheck: false, autocomplete: 'off', inputmode: k === 'to' ? null : 'decimal', id: `txs-${k}`, on: { input: () => { clearTry(); update(); } } });
    return h(`div.field${wide ? '.wide' : ''}`, h('label', { for: `txs-${k}` }, label), inp[k]);
  };
  const err = h('div.w-error.txs-err', { role: 'alert' });
  const o = { pre: out(''), hash: out(''), raw: h('div'), id: out('', 'accent'), from: out('') };
  const sigEl = h('div.txs-sig');
  const okEl = h('div');
  const tryOut = h('div', { style: { display: 'grid', gap: '8px' } });
  let signed = null, raw = null, tryMode = null;

  body.append(
    h('div.txs-key', h('span', 'Private key ', h('code', '0x00…01')), h('span', 'Address ', h('code', me)), h('span', 'Teaching key: never send real ether to it.')),
    h('div.txs-form',
      field('to', 'To', true, true), field('value', 'Value (ETH)'), field('nonce', 'Nonce'), field('chainId', 'Chain ID'),
      field('maxFee', 'Max fee (gwei)'), field('tip', 'Max priority fee (gwei)'),
      h('div.field', h('label', 'Gas limit'), h('div.out', '21,000'))),
    err,
    h('ol.txs-steps',
      step('Bytes to sign', 'type byte 02 ‖ RLP of the 9 unsigned fields', o.pre),
      step('Hash them', 'Keccak-256', o.hash),
      step('Sign the hash', 'ECDSA with the private key', sigEl),
      step('Append the signature', 'the signed transaction', legend(['type', 'len', 'id', 'gas', 'addr', 'value', 'data', 'sig']), o.raw),
      step('Hash the signed bytes', 'this is the transaction hash', o.id),
      step('Recover the sender', 'what every node does', o.from, okEl)),
    h('div.txs-try',
      h('div.row',
        btn('Replay on another chain', () => { tryMode = 'chain'; paintTry(); }),
        btn('Flip one byte', () => { tryMode = 'flip'; flipAt = null; paintTry(); }),
        btn('Reset', () => { for (const k in DEF) inp[k].value = DEF[k]; clearTry(); update(); }, { icon: 'reset' })),
      tryOut));
  setFoot(h('span', 'Signed in your browser with the site’s own secp256k1 and Keccak-256. Nothing is broadcast.'));

  function step(title, sub, ...kids) { return h('li', h('div', h('b', title), h('small', sub)), h('div.body', kids)); }
  function clearTry() { tryMode = null; tryOut.replaceChildren(); }

  function read() {
    const to = inp.to.value.trim();
    if (!isAddress(to)) throw new Error('To must be an address: 0x and 40 hex characters');
    const tx = { type: 2, chainId: int(inp.chainId.value, 'Chain ID', 1n), nonce: int(inp.nonce.value, 'Nonce'), maxPriorityFeePerGas: amount(inp.tip.value, 'Max priority fee', 9), maxFeePerGas: amount(inp.maxFee.value, 'Max fee', 9), gasLimit: 21000n, to: to.toLowerCase(), value: amount(inp.value.value, 'Value', 18), data: '0x', accessList: [] };
    if (tx.maxPriorityFeePerGas > tx.maxFeePerGas) throw new Error('The priority fee cannot be above the max fee');
    if (tx.chainId >= 2n ** 64n || tx.nonce >= 2n ** 64n) throw new Error('That number is too large');
    return tx;
  }

  function update() {
    let tx;
    try { tx = read(); err.textContent = ''; } catch (e) { err.textContent = e.message; return; }
    signed = signTx(tx, KEY);
    raw = encodeTx(signed);
    setOut(o.pre, bytesToHex(encodeTx(tx, { forSigning: true })));
    setOut(o.hash, bytesToHex(signingHash(tx)));
    sigEl.replaceChildren(h('span', 'y parity'), String(signed.yParity), h('span', 'r'), signed.r.toString(16).padStart(64, '0'), h('span', 's'), signed.s.toString(16).padStart(64, '0'));
    o.raw.replaceChildren(hexView(raw, txFields(raw), { compact: true }));
    setOut(o.id, txHash(raw));
    const from = toChecksum(txSender(signed));
    setOut(o.from, from);
    okEl.replaceChildren(status(from === me, from === me ? 'Same address as the key that signed.' : 'Not the signer.'));
  }

  let flipAt = null;
  function paintTry() {
    if (!signed) return;
    if (tryMode === 'chain') {
      const other = signed.chainId === 10n ? 1n : 10n;
      const moved = { ...signed, chainId: other };
      let who; try { who = toChecksum(txSender(moved)); } catch { who = null; }
      tryOut.replaceChildren(
        h('p', `The same y parity, r and s, sent to chain ${other}. That chain hashes its own chain ID into step 2:`),
        out(bytesToHex(signingHash(moved))),
        h('p', 'A different hash, so the signature recovers a different sender:'),
        out(who || '(no valid sender)'),
        status(false, `Chain ${other} sees a transaction from an account that has no ether and never signed. Rejected.`));
    } else if (tryMode === 'flip') {
      const sp = txFields(raw).find((f) => f.key === 'to');
      if (flipAt == null) flipAt = { i: sp.start + 1 + Math.floor(Math.random() * 20), bit: 1 << Math.floor(Math.random() * 8) };
      const bad = Uint8Array.from(raw);
      bad[flipAt.i] ^= flipAt.bit;
      const hv = hexView(bad, txFields(bad), { compact: true });
      hv.highlight('to', true);
      let who; try { who = toChecksum(txSender(decodeTx(bad))); } catch { who = null; }
      const hx = (b) => b.toString(16).padStart(2, '0');
      tryOut.replaceChildren(
        h('p', 'Byte ', h('code', String(flipAt.i)), ' of the signed transaction, inside To, changed from ', h('code', hx(raw[flipAt.i])), ' to ', h('code', hx(bad[flipAt.i])), ':'),
        hv,
        h('p', 'The signature no longer fits these bytes. Recovery still returns an address, a different one:'),
        out(who || '(no valid sender)'),
        status(false, 'That account has no ether to pay the fee, so every node drops the transaction.'));
    }
  }

  update();
}
