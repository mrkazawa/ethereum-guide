// Number converter: decimal / hex / binary, the bytes of the number, and the same
// number as a 32-byte EVM word (big-endian, zeros added on the left). Text → UTF-8 bytes below.
import { h, frame, css, btn, out, setOut, legend } from '../ui/dom.js?v=99d03820';
import { utf8, bytesToHex } from '../lib/bytes.js?v=99d03820';

css('hex-converter', `
.hx-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
@media (max-width: 640px) { .hx-grid { grid-template-columns: 1fr; } }
.hx-grid .input { font-family: var(--mono); }
.hx-tiles { display: flex; flex-wrap: wrap; gap: 6px; min-height: 58px; padding: 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); }
.hx-tile { width: 46px; flex: none; text-align: center; border-radius: var(--r); padding: 6px 0 5px; background: var(--surface); border: 1px solid var(--border-2); }
.hx-tile b { display: block; font: 600 15px/1.2 var(--mono); color: var(--text); }
.hx-tile small { display: block; font: 14px/1.2 var(--mono); color: var(--muted); }
.hx-meta { font-size: 14px; color: var(--muted); margin-top: 8px; }
.hx-meta b { color: var(--text); font-family: var(--mono); }
.hx-meta.bad { color: var(--bad); }
.hx-sec { margin-top: 16px; }
.hx-label { display: flex; align-items: center; gap: 10px; justify-content: space-between; margin-bottom: 8px; flex-wrap: wrap; }
.hx-bin { font: 14px/1.7 var(--mono); color: var(--text-2); word-break: break-all; }
.hx-bin span:nth-child(odd) { color: var(--text); }
.hx-word { font: 14px/1.7 var(--mono); word-break: break-all; padding: 8px 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); color: var(--muted); }
.hx-word b { color: var(--accent); font-weight: 600; background: var(--accent-soft); border-radius: 2px; }
.hx-chars { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.hx-ch { text-align: center; border-radius: var(--r); padding: 5px 7px; background: var(--surface); border: 1px solid var(--border-2); }
.hx-ch b { display: block; font: 600 15px/1.3 var(--sans); color: var(--text); min-width: 16px; }
.hx-ch small { display: block; font: 14px/1.3 var(--mono); color: var(--text-2); }
`);

const MAX = (1n << 256n) - 1n;

export default function hexConverter(el, opts = {}) {
  const { body } = frame(el, { title: 'Number converter', sub: 'Type in any box' });
  const start = BigInt(opts.value ?? 2015);
  let value = start;

  const meta = h('div.hx-meta');
  const fields = [
    ['Decimal', /^\d+$/, (v) => v.toString(10), (s) => BigInt(s)],
    ['Hex', /^(0x)?[0-9a-f]+$/i, (v) => '0x' + v.toString(16), (s) => BigInt('0x' + s.replace(/^0x/i, ''))],
    ['Binary', /^(0b)?[01]+$/, (v) => v.toString(2), (s) => BigInt('0b' + s.replace(/^0b/i, ''))],
  ].map(([name, re, fmt, parse]) => {
    const inp = h('input.input', { spellcheck: false, autocomplete: 'off', 'aria-label': name, inputmode: name === 'Decimal' ? 'numeric' : null });
    inp.addEventListener('input', () => {
      const s = inp.value.replace(/[\s_,]/g, '');
      const v = re.test(s) ? parse(s) : null;
      if (v == null || v > MAX) {
        inp.classList.add('bad'); meta.classList.add('bad');
        meta.textContent = v == null ? `Not a ${name.toLowerCase()} number. Use only ${name === 'Decimal' ? 'the digits 0-9' : name === 'Hex' ? '0-9 and a-f' : '0 and 1'}.` : 'Too big: a word holds 256 bits, so the largest number is 2²⁵⁶ − 1.';
        return;
      }
      value = v;
      paint(inp);
    });
    return { inp, fmt, name };
  });

  const tiles = h('div.hx-tiles');
  const bin = h('div.hx-bin');
  const word = h('div.hx-word', { 'aria-label': 'The number as a 32-byte word' });
  const setTo = (v) => { value = v; paint(); };

  body.append(
    h('div.hx-grid', fields.map(({ inp, name }) => h('div.field', h('label', name), inp))),
    h('div.hx-sec', h('div.hx-label', h('span.label', 'Bytes, biggest first (big-endian)')), tiles, meta),
    h('div.hx-sec', h('div.hx-label', h('span.label', 'Bits')), bin),
    h('div.hx-sec', h('div.hx-label', h('span.label', 'As a 32-byte word (uint256)')), word,
      legend([['box', 'var(--accent)', 'the number'], ['box', 'var(--muted)', 'zeros added on the left']])),
    h('div.row.tight', { style: { marginTop: '14px' } },
      btn('255', () => setTo(255n), { cls: 'btn-sm' }), btn('256', () => setTo(256n), { cls: 'btn-sm' }),
      btn('1 ether in wei', () => setTo(10n ** 18n), { cls: 'btn-sm' }), btn('Largest word', () => setTo(MAX), { cls: 'btn-sm' }),
      btn('Reset', () => { setTo(start); textIn.value = startText; paintText(); }, { cls: 'btn-sm btn-ghost', icon: 'reset' })),
  );

  // text → bytes
  const startText = opts.text ?? 'Ether Ξ';
  const textIn = h('input.input', { value: startText, spellcheck: false, 'aria-label': 'Text' });
  const chars = h('div.hx-chars');
  const textHex = out('');
  const textMeta = h('div.hx-meta');
  const paintText = () => {
    chars.replaceChildren(...[...textIn.value].map((c) => h('div.hx-ch', h('b', c === ' ' ? '␠' : c), h('small', bytesToHex(utf8(c))))));
    const all = utf8(textIn.value);
    setOut(textHex, all.length ? '0x' + bytesToHex(all) : '0x');
    textMeta.replaceChildren(h('b', [...textIn.value].length), ' characters → ', h('b', all.length), ' bytes (UTF-8). Plain letters take 1 byte, other symbols take more.');
  };
  textIn.addEventListener('input', paintText);
  if (opts.mode !== 'number-only') {
    body.append(h('div.hx-sec', h('hr', { style: { margin: '6px 0 16px' } }), h('div.hx-label', h('span.label', 'Text → bytes')), textIn, chars, h('div', { style: { marginTop: '8px' } }, textHex), textMeta));
    paintText();
  }

  const paint = (skip) => {
    for (const f of fields) { if (f.inp !== skip) f.inp.value = f.fmt(value); f.inp.classList.remove('bad'); }
    let hx = value.toString(16);
    if (hx.length % 2) hx = '0' + hx;
    const bs = hx.match(/../g);
    tiles.replaceChildren(...bs.map((b) => h('div.hx-tile', h('b', b), h('small', parseInt(b, 16)))));
    meta.classList.remove('bad');
    meta.replaceChildren(h('b', bs.length), bs.length > 1 ? ' bytes' : ' byte', ' · uses ', h('b', value === 0n ? 0 : value.toString(2).length), ' of 256 bits. Under each byte: its value in decimal.');
    bin.replaceChildren(...value.toString(2).padStart(bs.length * 8, '0').match(/.{8}/g).map((x) => h('span', x + ' ')));
    word.replaceChildren('0x' + '0'.repeat(64 - hx.length), h('b', hx));
  };
  paint();
}
