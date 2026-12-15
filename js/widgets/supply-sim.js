// Supply: yearly issuance (from total stake) against yearly burn (base fee x gas used). Math from lib/pos.js.
import { h, frame, css, btn, legend, status, fmt } from '../ui/dom.js?v=99d03820';
import { eth, toEth, yearlyIssuance, yearlyBurn, breakEvenBaseFee, SUPPLY } from '../lib/pos.js?v=99d03820';

css('supply-sim', `
.su-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px 28px; align-items: start; }
@media (max-width: 720px) { .su-grid { grid-template-columns: 1fr; } }
.su-f label { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; color: var(--muted); }
.su-f label b { font: 700 15px var(--mono); color: var(--text); }
.su-bars { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 10px 12px; align-items: center; font-size: 14px; color: var(--text-2); }
.su-bars .tr { height: 22px; border-radius: 0 4px 4px 0; background: var(--surface-2); position: relative; }
.su-bars .tr i { display: block; height: 100%; min-width: 1px; border-radius: 0 4px 4px 0; transition: width .2s var(--ease); }
.su-bars .iss i { background: var(--c1); }
.su-bars .brn i { background: var(--text-2); }
.su-bars .val { grid-column: 2; margin-top: -6px; font: 14px var(--mono); color: var(--text); }
.su-kv { margin: 14px 0 12px; }
.su-kv dd { font-family: var(--mono); color: var(--text); }
`);

// base fee slider: fixed stops in gwei (roughly a log scale), turned into wei so the math stays exact
const STOPS = [0.01, 0.02, 0.03, 0.05, 0.07, 0.1, 0.2, 0.3, 0.5, 0.7, 1, 2, 3, 5, 7, 10, 12, 14, 16, 20, 25, 30, 40, 50, 70, 100];
const feeAt = (i) => BigInt(Math.round(STOPS[Math.round(i)] * 1e9));
const DEF = { total: 40, fee: STOPS.indexOf(0.07), gas: 30 };
const gweiStr = (wei) => (Number(wei) / 1e9).toLocaleString('en-US', { maximumFractionDigits: 2 });
const e0 = (n) => Math.round(n).toLocaleString('en-US');

export default function supplySim(el) {
  const { body, setFoot } = frame(el, { title: 'Issuance against burn', sub: 'Raise the base fee until the supply stops growing.' });
  const slider = (label, min, max, value) => {
    const val = h('b'), inp = h('input.range', { type: 'range', min, max, step: 1, value, 'aria-label': label, on: { input: () => paint() } });
    return { inp, val, el: h('div.su-f', h('label', h('span', label), val), inp) };
  };
  const total = slider('Total staked', 1, 120, DEF.total), fee = slider('Average base fee', 0, STOPS.length - 1, DEF.fee), gas = slider('Average gas used per block', 1, 60, DEF.gas);
  const iBar = h('i'), bBar = h('i'), iVal = h('div.val'), bVal = h('div.val'), kv = h('dl.kv.su-kv'), stEl = h('div');
  const set = (t, f, g) => { total.inp.value = t; fee.inp.value = f; gas.inp.value = g; paint(); };

  function paint() {
    const tot = eth(+total.inp.value * 1e6), feeWei = feeAt(+fee.inp.value), g = +gas.inp.value * 1e6;
    total.val.textContent = `${total.inp.value} million ETH`; fee.val.textContent = `${gweiStr(feeWei)} gwei`; gas.val.textContent = `${gas.inp.value} million`;
    const iss = toEth(yearlyIssuance(tot)), burn = Number(yearlyBurn(feeWei, g) / 10n ** 9n) / 1e9, net = iss - burn, top = Math.max(iss, burn);
    iBar.style.width = `${(iss / top) * 100}%`; bBar.style.width = `${(burn / top) * 100}%`;
    iVal.textContent = `+${e0(iss)} ETH per year`; bVal.textContent = `−${e0(burn)} ETH per year`;
    const row = (a, b) => [h('dt', a), h('dd', b)];
    kv.replaceChildren(
      ...row('Net change per year', `${net >= 0 ? '+' : '−'}${e0(Math.abs(net))} ETH = ${net >= 0 ? '+' : '−'}${Math.abs((net / SUPPLY.dec2026) * 100).toFixed(2)}% of the supply`),
      ...row('Supply is flat at a base fee of', `${gweiStr(breakEvenBaseFee(tot, g))} gwei`));
    stEl.replaceChildren(status(net < 0, net < 0 ? 'More ether is burned than issued: the supply shrinks.' : 'More ether is issued than burned: the supply grows.'));
  }

  body.append(
    h('div.su-grid',
      h('div', total.el, fee.el, gas.el,
        h('div.row', btn('Quiet: 0.07 gwei', () => set(total.inp.value, STOPS.indexOf(0.07), 30), { cls: 'btn-sm' }), btn('Busy: 30 gwei', () => set(total.inp.value, STOPS.indexOf(30), 30), { cls: 'btn-sm' }), btn('Reset', () => set(DEF.total, DEF.fee, DEF.gas), { cls: 'btn-sm', icon: 'reset' }))),
      h('div',
        h('div.su-bars', h('span', 'Issued'), h('div.tr.iss', iBar), iVal, h('span', 'Burned'), h('div.tr.brn', bBar), bVal),
        legend([['box', 'var(--c1)', 'New ether paid to validators'], ['box', 'var(--text-2)', 'Base fees burned']]),
        kv, stEl)),
  );
  setFoot(h('span', `Issuance at full participation; burn assumes a block in every slot. Percent of ${fmt(SUPPLY.dec2026)} ETH, the supply in December 2026. Blob fees burn a little more.`));
  paint();
}
