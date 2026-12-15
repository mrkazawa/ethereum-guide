// ECDSA on the real secp256k1 curve, the Ethereum way: sign a Keccak-256 hash, get (r, s, y parity),
// then recover the signer's address from the signature alone (what ecrecover does).
import { h, frame, css, btn, out, setOut, status, flash, seg, legend, debounce, short } from '../ui/dom.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import { bytesToHex, bigToHex, utf8, randomBytes, bytesToBig } from '../lib/bytes.js?v=99d03820';
import { ecdsaSign, ecdsaRecover, recoveryBit, mul, validPriv } from '../lib/secp256k1.js?v=99d03820';
import { addressFromPub, toChecksum } from '../lib/eth.js?v=99d03820';

css('ecdsa-lab', `
.ec-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
@media (max-width: 760px) { .ec-cols { grid-template-columns: 1fr; } }
.ec-side { border-radius: var(--r-lg); border: 1px solid var(--border); background: var(--bg-2); padding: 14px; display: grid; gap: 12px; align-content: start; min-width: 0; }
.ec-side h4 { margin: 0; font: 600 15px var(--sans); color: var(--text); }
.ec-steps { display: grid; gap: 6px; }
.ec-step { display: grid; grid-template-columns: 74px minmax(0, 1fr); gap: 10px; align-items: baseline; padding: 7px 10px; border-radius: var(--r); background: var(--surface); border: 1px solid var(--border); font-size: 14px; }
.ec-step .k { font: 600 14px var(--mono); color: var(--text-2); }
.ec-step .v { font: 14px/1.45 var(--mono); color: var(--text); word-break: break-all; }
.ec-step .v small { display: block; font: 14px var(--sans); color: var(--muted); }
.ec-sig { line-height: 1.8; padding: 7px 10px; border-radius: var(--r); background: var(--bg); border: 1px solid var(--border); }
.ec-tamper { display: flex; flex-wrap: wrap; gap: 6px; }
.ec-par { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
`);

const TOY = '0000000000000000000000000000000000000000000000000000000000000001';
const hexBig = (s) => { s = s.trim().replace(/^0x/i, ''); if (!/^[0-9a-f]{1,64}$/i.test(s)) throw new Error('needs 1 to 64 hex digits'); return BigInt('0x' + s); };

export default function ecdsaLab(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Sign & recover', sub: 'Change the message on the right and watch the recovered address', tag: 'ECDSA · secp256k1' });
  const startMsg = opts.message ?? 'Pay Bob 1 ETH';
  const startKey = opts.priv ?? TOY;

  let sig = null, signedMsg = '', signer = '';
  const privIn = h('input.input.mono', { spellcheck: false, autocomplete: 'off', 'aria-label': 'Private key (hex)' });
  const addrOut = out('');
  const msgIn = h('textarea.textarea', { rows: 2, spellcheck: false, 'aria-label': 'Message' });
  const zOut = out('');
  let kMode = 'rfc';
  const kSeg = seg([['rfc', 'k from key and hash'], ['rand', 'Random k']], kMode, (v) => { kMode = v; sign(); });
  const signSteps = h('div.ec-steps');
  const sigBox = h('div.hex.ec-sig');

  const vMsg = h('textarea.textarea', { rows: 2, spellcheck: false, 'aria-label': 'Received message' });
  const vR = h('input.input.mono', { spellcheck: false, 'aria-label': 'r' });
  const vS = h('input.input.mono', { spellcheck: false, 'aria-label': 's' });
  let vPar = 0;
  const parSeg = seg([['0', '0'], ['1', '1']], '0', (v) => { vPar = Number(v); recover(true); });
  const vSteps = h('div.ec-steps');
  const verdict = h('div');

  const newKey = () => {
    let k;
    do { k = bytesToBig(randomBytes(32)); } while (!validPriv(k));
    privIn.value = bigToHex(k);
    sign();
  };
  const reset = () => { privIn.value = startKey; msgIn.value = startMsg; kMode = 'rfc'; kSeg.set(kMode); sign(); };

  body.append(h('div.ec-cols',
    h('div.ec-side',
      h('h4', '1 · Sign'),
      h('div.field', h('label', 'Private key d (secret)'), privIn,
        h('div.row.tight', btn('Toy key 1', () => { privIn.value = TOY; sign(); }, { cls: 'btn-sm' }), btn('Random key', newKey, { cls: 'btn-sm' }))),
      h('div.field', h('label', 'Signer’s address (from the public key d·G)'), addrOut),
      h('div.field', h('label', 'Message'), msgIn),
      h('div.field', h('label', 'z = Keccak-256(message)'), zOut),
      h('div.row', kSeg),
      signSteps,
      h('div.field', h('label', 'Signature: 65 bytes'), sigBox,
        legend([['box', 'var(--f-id)', 'r (32 bytes)'], ['box', 'var(--f-data)', 's (32 bytes)'], ['box', 'var(--f-sig)', 'y parity (1 byte)']]))),
    h('div.ec-side',
      h('h4', '2 · Recover the signer'),
      h('div.field', h('label', 'Message received'), vMsg),
      h('div.field', h('label', 'r'), vR),
      h('div.field', h('label', 's'), vS),
      h('div.ec-par', h('span.label', 'y parity'), parSeg),
      vSteps, verdict,
      h('div.field', h('label', 'Tamper with it'), h('div.ec-tamper',
        btn('Change one character', () => { const m = vMsg.value || ' '; vMsg.value = /\d/.test(m) ? m.replace(/\d/, (c) => (c === '9' ? '8' : '9')) : m.slice(0, -1) + (m.endsWith('!') ? '?' : '!'); recover(true); }, { cls: 'btn-sm' }),
        btn('Flip y parity', () => { vPar ^= 1; parSeg.set(String(vPar)); recover(true); }, { cls: 'btn-sm' }),
        btn('Change one digit of s', () => { const v = vS.value, i = v.length - 1; vS.value = v.slice(0, i) + (v[i] === '0' ? '1' : '0'); recover(true); }, { cls: 'btn-sm' }),
        btn('Undo tampering', () => copyOver(), { cls: 'btn-sm btn-ghost' }))))));
  setFoot(btn('Reset', reset, { cls: 'btn-sm', icon: 'reset' }), h('span', 'Teaching code: never paste a real private key into a web page.'));

  const step = (k, v, note) => h('div.ec-step', h('span.k', k), h('span.v', v, note && h('small', note)));

  const sign = () => {
    let d;
    try { d = hexBig(privIn.value); if (!validPriv(d)) throw new Error(); privIn.classList.remove('bad'); }
    catch { privIn.classList.add('bad'); setOut(addrOut, 'A private key is 1 to 64 hex digits, between 1 and n − 1.'); return; }
    signer = toChecksum(addressFromPub(mul(d)));
    setOut(addrOut, signer);
    signedMsg = msgIn.value;
    const z = keccak256(utf8(signedMsg));
    setOut(zOut, '0x' + bytesToHex(z));
    let k;
    if (kMode === 'rand') do { k = bytesToBig(randomBytes(32)); } while (!validPriv(k));
    sig = ecdsaSign(d, z, k);
    sig.yParity = recoveryBit(sig);
    signSteps.replaceChildren(
      step('k', short(bigToHex(sig.k), 8), kMode === 'rfc' ? 'Secret one-time number, computed from d and z (RFC 6979), so it never repeats for a new message.' : 'Fresh random number. Sign again: r and s change, the signer does not.'),
      step('R = k·G', short(bigToHex(sig.R.x), 8), `A curve point (x shown). Its y is ${sig.R.y & 1n ? 'odd' : 'even'}.`),
      step('r', short(bigToHex(sig.r), 8), 'r = x of R'),
      step('s', short(bigToHex(sig.s), 8), `s = (z + r·d) / k mod n${sig.flippedS ? '. It came out in the upper half, so it was replaced by n − s (low-s rule). That is the signature for the mirrored point −R, so the parity flips too.' : ''}`),
      step('y parity', String(sig.yParity), 'Tells the receiver which of the two points with x = r to use: 0 = even y, 1 = odd y.'),
    );
    sigBox.replaceChildren(h('span.f.f-id', bigToHex(sig.r)), h('span.f.f-data', bigToHex(sig.s)), h('span.f.f-sig', sig.yParity ? '01' : '00'));
    flash(sigBox);
    copyOver();
  };

  const copyOver = () => {
    if (!sig) return;
    vMsg.value = signedMsg;
    vR.value = bigToHex(sig.r);
    vS.value = bigToHex(sig.s);
    vPar = sig.yParity; parSeg.set(String(vPar));
    recover(true);
  };

  let lastOk = null;
  const recover = (anim) => {
    let ok = false, text;
    try {
      const r = hexBig(vR.value), s = hexBig(vS.value);
      const z = keccak256(utf8(vMsg.value));
      const Q = ecdsaRecover(z, { r, s, yParity: vPar });
      const addr = toChecksum(addressFromPub(Q));
      vSteps.replaceChildren(
        step('z', short(bytesToHex(z), 8), vMsg.value === signedMsg ? 'The receiver hashes the message again.' : 'Hash of the changed message: a completely different z.'),
        step('R', short(bigToHex(r), 8), `The point with x = r and ${vPar ? 'odd' : 'even'} y.`),
        step('Q', short(bigToHex(Q.x), 8), 'Q = (s·R − z·G) / r: the public key (x shown).'),
        step('address', addr, 'Last 20 bytes of Keccak-256(Q).'),
      );
      ok = addr === signer;
      text = ok ? 'Recovered the signer’s address. Nobody sent a public key or a “from” field.' : 'Recovered a different, unrelated address. Recovery always returns some address; only a match with the expected one proves who signed.';
    } catch (e) {
      vSteps.replaceChildren(step('error', e.message || 'Bad input', 'r and s are hex numbers between 1 and n − 1, and r must be the x of a curve point.'));
      text = 'No address can be recovered from these values.';
    }
    const v = status(ok, text);
    verdict.replaceChildren(v);
    if (anim || lastOk !== ok) flash(v, ok ? 'pop' : 'shake');
    lastOk = ok;
  };

  const deb = debounce(sign, 200);
  privIn.addEventListener('input', deb);
  msgIn.addEventListener('input', deb);
  const debV = debounce(() => recover(false), 120);
  [vMsg, vR, vS].forEach((i) => i.addEventListener('input', debV));

  privIn.value = startKey; msgIn.value = startMsg;
  sign();
}
