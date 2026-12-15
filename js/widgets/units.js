// Unit converter: wei, gwei, ether. Exact (BigInt): the three boxes show one whole number of wei,
// and the strip below shows that the units only move the decimal point.
import { h, frame, css, btn } from '../ui/dom.js?v=99d03820';
import { parseUnits, formatUnits } from '../lib/eth.js?v=99d03820';

css('units', `
.un-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
@media (max-width: 640px) { .un-grid { grid-template-columns: 1fr; } }
.un-grid .input { font-family: var(--mono); }
.un-grid small { font-size: 14px; color: var(--muted); }
.un-strip { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 6px; margin-top: 16px; padding: 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); }
.un-part { border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface); padding: 6px 9px; min-width: 0; }
.un-part b { display: block; font: 600 15px/1.4 var(--mono); color: var(--text); word-break: break-all; }
.un-part b i { font-style: normal; color: var(--muted); font-weight: 400; }
.un-part small { display: block; font-size: 14px; color: var(--muted); }
.un-dot { font: 600 20px/1.6 var(--mono); color: var(--accent); }
.un-msg { font-size: 14px; color: var(--muted); margin-top: 8px; min-height: 22px; }
.un-msg.bad { color: var(--bad); }
`);

const UNITS = [
  ['ether', 18, '1 ether = 10¹⁸ wei'],
  ['gwei', 9, '1 gwei = 10⁹ wei'],
  ['wei', 0, 'the smallest unit'],
];
const MAX = 1n << 256n;

export default function units(el, opts = {}) {
  const { body } = frame(el, { title: 'Wei, gwei, ether', sub: 'Type in any box' });
  const start = parseUnits(String(opts.ether ?? '1.5'), 18);
  let wei = start;

  const msg = h('div.un-msg', { 'aria-live': 'polite' });
  const strip = h('div.un-strip');
  const fields = UNITS.map(([name, dec, note]) => {
    const inp = h('input.input', { spellcheck: false, autocomplete: 'off', inputmode: 'decimal', 'aria-label': name });
    inp.addEventListener('input', () => {
      let v;
      try {
        v = parseUnits(inp.value, dec);
        if (v >= MAX) throw new Error('big');
      } catch (e) {
        inp.classList.add('bad'); msg.classList.add('bad');
        msg.textContent = e.message === 'big' ? 'Too big: a balance is a 256-bit number of wei.'
          : /decimal/.test(e.message) ? (dec ? `Too many decimals: ${name} has ${dec}. Anything smaller would be less than 1 wei, which does not exist.` : 'Wei is the smallest unit, so it has no decimals. Type a whole number.')
          : 'Not a number. Use digits and at most one decimal point.';
        return;
      }
      wei = v;
      paint(inp);
    });
    return { inp, dec, el: h('div.field', h('label', name[0].toUpperCase() + name.slice(1)), inp, h('small', note)) };
  });

  const part = (digits, label, lead) => h('div.un-part', h('b', lead ? h('i', lead) : null, digits), h('small', label));
  const paint = (skip) => {
    for (const f of fields) { if (f.inp !== skip) f.inp.value = formatUnits(wei, f.dec); f.inp.classList.remove('bad'); }
    const d = wei.toString().padStart(19, '0');
    const eth = d.slice(0, -18), mid = d.slice(-18, -9), low = d.slice(-9);
    strip.replaceChildren(part(eth, 'whole ether'), h('span.un-dot', { 'aria-hidden': 'true' }, '.'), part(mid, 'next 9 digits: gwei'), part(low, 'last 9 digits: wei'));
    msg.classList.remove('bad');
    msg.textContent = `On chain this amount is the whole number ${wei.toLocaleString('en-US')} wei. Gwei and ether only move the decimal point.`;
  };
  const setTo = (v) => { wei = v; paint(); };

  body.append(
    h('div.un-grid', fields.map((f) => f.el)), strip, msg,
    h('div.row.tight', { style: { marginTop: '12px' } },
      btn('1 wei', () => setTo(1n), { cls: 'btn-sm' }), btn('1 gwei', () => setTo(10n ** 9n), { cls: 'btn-sm' }), btn('1 ether', () => setTo(10n ** 18n), { cls: 'btn-sm' }),
      btn('Fee: 21,000 gas × 1 gwei', () => setTo(21000n * 10n ** 9n), { cls: 'btn-sm' }),
      btn('Reset', () => setTo(start), { cls: 'btn-sm btn-ghost', icon: 'reset' })),
  );
  paint();
}
