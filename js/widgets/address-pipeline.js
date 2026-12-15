// Address builder: private key → public key (curve point) → Keccak-256 → last 20 bytes → EIP-55 address.
import { h, frame, css, btn, out, setOut, debounce, legend } from '../ui/dom.js?v=99d03820';
import { bytesToHex, bigToHex, bigToBytes, bytesToBig, randomBytes, concat } from '../lib/bytes.js?v=99d03820';
import { mul, validPriv } from '../lib/secp256k1.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import { addressFromPub, toChecksum } from '../lib/eth.js?v=99d03820';

css('address-pipeline', `
.ap-bar { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
.ap-step { display: grid; gap: 5px; }
.ap-lab { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; font-size: 14px; color: var(--muted); }
.ap-lab b { color: var(--text); font-weight: 700; }
.ap-lab .n { font: 700 14px var(--mono); color: var(--text-2); }
.ap-via { display: flex; align-items: center; gap: 10px; margin: 10px 0; color: var(--text-2); font-size: 14px; }
.ap-via::before, .ap-via::after { content: ''; flex: 1; height: 1px; background: var(--border); }
.ap-via span { padding: 3px 9px; border-radius: var(--r); border: 1px solid var(--border-2); background: var(--surface); }
.ap-box { font: 14px/1.6 var(--mono); word-break: break-all; padding: 8px 10px; border-radius: var(--r); background: var(--bg); border: 1px solid var(--border); color: var(--text); }
.ap-box .x { color: var(--f-id); } .ap-box .y { color: var(--f-data); }
.ap-box .cut { color: var(--muted); text-decoration: line-through; }
.ap-box .keep { color: var(--accent); font-weight: 700; background: var(--accent-soft); border-radius: 2px; }
.ap-addr .out { font-size: 15px; font-weight: 700; }
.ap-cmp { margin-top: 14px; padding: 10px 12px; border-radius: var(--r); background: var(--surface-2); font-size: 14px; color: var(--text-2); display: grid; gap: 6px; }
.ap-cmp code { font: 14px/1.5 var(--mono); word-break: break-all; color: var(--text); }
.ap-cmp code i { font-style: normal; color: var(--good); background: var(--good-soft); border-radius: 2px; font-weight: 700; }
`);

export default function addressPipeline(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Address builder', sub: 'Flip one bit of the key and compare the address' });
  let priv = 1n, before = null;
  try { if (opts.key) priv = BigInt(opts.key); } catch { priv = 1n; }

  const keyIn = h('input.input.mono', { spellcheck: false, autocomplete: 'off', 'aria-label': 'Private key, hex' });
  const err = h('div.w-error');
  const pubBox = h('div.ap-box'), hashBox = h('div.ap-box');
  const addrOut = out('', 'accent');
  const cmp = h('div.ap-cmp'); cmp.hidden = true;

  const step = (n, name, size, ...kids) => h('div.ap-step', h('div.ap-lab', h('span.n', n), h('b', name), size), ...kids);
  const via = (t) => h('div.ap-via', h('span', t));

  const build = (d) => {
    const pt = mul(d);
    const x = bigToBytes(pt.x), y = bigToBytes(pt.y);
    const hash = keccak256(concat(x, y));
    return { x, y, hash, address: toChecksum(addressFromPub(pt)) };
  };

  const render = () => {
    const r = build(priv);
    pubBox.replaceChildren(h('span.x', bytesToHex(r.x)), h('span.y', bytesToHex(r.y)));
    hashBox.replaceChildren(h('span.cut', bytesToHex(r.hash.subarray(0, 12))), h('span.keep', bytesToHex(r.hash.subarray(12))));
    setOut(addrOut, r.address);
    if (before) {
      const a = before.address.slice(2).toLowerCase(), b = r.address.slice(2).toLowerCase();
      let same = 0;
      const marked = [...b].map((c, i) => (c === a[i] ? (same++, h('i', r.address[i + 2])) : r.address[i + 2]));
      cmp.hidden = false;
      cmp.replaceChildren(
        h('div', `Bit ${before.bit} of the key flipped. Address before and after:`),
        h('code', before.address), h('code', '0x', ...marked),
        h('div', `${same} of 40 hex characters are the same. With 16 possible characters, 2 or 3 match by chance.`),
        legend([['box', 'var(--good)', 'Same character in the same place']]));
    } else cmp.hidden = true;
  };

  const set = (d, keep) => {
    if (!keep) before = null;
    priv = d; keyIn.value = bigToHex(d); keyIn.classList.remove('bad'); err.textContent = '';
    render();
  };

  keyIn.addEventListener('input', debounce(() => {
    const v = keyIn.value.trim().replace(/^0x/i, '');
    let d = null;
    if (/^[0-9a-f]{1,64}$/i.test(v)) d = BigInt('0x' + v);
    if (d === null || !validPriv(d)) {
      keyIn.classList.add('bad');
      err.textContent = 'A private key is 1 to 64 hex characters, and a number from 1 up to just under 2²⁵⁶.';
      return;
    }
    before = null; priv = d; keyIn.classList.remove('bad'); err.textContent = '';
    render();
  }, 120));

  const flip = () => {
    const old = build(priv);
    let d, bit;
    do { bit = (Math.random() * 256) | 0; d = priv ^ (1n << BigInt(bit)); } while (!validPriv(d));
    before = { address: old.address, bit };
    set(d, true);
  };
  const random = () => { let d; do { d = bytesToBig(randomBytes(32)); } while (!validPriv(d)); set(d); };

  body.append(
    h('div.ap-bar', btn('Flip a bit', flip, { cls: 'btn-primary' }), btn('Random key', random, { icon: 'dice' }), btn('Toy key 1', () => set(1n), { icon: 'reset' })),
    step(1, 'Private key', '32 bytes, a random number', keyIn, err),
    via('multiply the curve’s base point G by the key'),
    step(2, 'Public key', '64 bytes, the point’s x then y', pubBox, legend([['box', 'var(--f-id)', 'x'], ['box', 'var(--f-data)', 'y']])),
    via('Keccak-256'),
    step(3, 'Hash of the public key', '32 bytes', hashBox, legend([['box', 'var(--muted)', 'First 12 bytes, dropped'], ['box', 'var(--accent)', 'Last 20 bytes, kept']])),
    via('write the 20 bytes as hex, add the checksum capitals'),
    h('div.ap-addr', step(4, 'Address', '20 bytes, 40 hex characters', addrOut)),
    cmp);
  setFoot(h('span', 'Teaching code. Never paste a real private key into a website, including this one.'));
  set(priv);
}
