// Gas trip: pick an action, a gas limit and a gas price; see what is used, what comes back and what is paid.
import { h, frame, css, btn, seg, status, legend, fmt } from '../ui/dom.js?v=99d03820';
import { formatUnits } from '../lib/eth.js?v=99d03820';
import { G } from '../lib/fees.js?v=99d03820';

css('gas-trip', `
.gt-top { display: flex; gap: 8px 12px; flex-wrap: wrap; align-items: center; margin-bottom: 6px; }
.gt-top .seg button { min-height: 44px; }
.gt-need { font-size: 15px; color: var(--text-2); margin-bottom: 12px; }
.gt-need b { font-family: var(--mono); color: var(--text); }
.gt-sl { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 20px; }
@media (max-width: 620px) { .gt-sl { grid-template-columns: 1fr; } }
.gt-sl label { display: flex; justify-content: space-between; gap: 8px; font-size: 14px; color: var(--muted); font-weight: 500; }
.gt-sl label b { font: 700 15px var(--mono); color: var(--text); }
.gt-sl .range { margin: 20px 0; }
.gt-bar { position: relative; height: 22px; border-radius: var(--r); background: var(--surface-3); border: 1px solid var(--border-2); overflow: hidden; margin: 4px 0 8px; }
.gt-bar i { position: absolute; inset: 0 auto 0 0; background: var(--good); transition: width .2s var(--ease); }
.gt-bar.oog i { background: var(--bad); }
.gt-rows { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 16px; font-size: 15px; margin: 12px 0; }
.gt-rows dt { color: var(--muted); }
.gt-rows dd { margin: 0; font-family: var(--mono); color: var(--text); word-break: break-word; }
.gt-rows dd.fee { font-weight: 700; }
.gt-foot { display: flex; justify-content: flex-end; margin-top: 10px; }
`);

// A plain transfer costs exactly 21,000 gas (from the library). The other two depend on the contract's code: typical round figures.
const ACTIONS = {
  send: { label: 'Send ether', need: Number(G.tx), exact: true, limit: 21000, what: 'the ether arrives' },
  token: { label: 'Send a token', need: 65000, limit: 80000, what: 'the token balances change' },
  swap: { label: 'Swap tokens', need: 150000, limit: 200000, what: 'the swap happens' },
};
const PRICES = [0.05, 0.07, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]; // gwei
const GWEI = 10n ** 9n;

export default function gasTrip(el) {
  const { body, setFoot } = frame(el, { title: 'Gas for one transaction', sub: 'Lower the gas limit until the transaction fails' });
  let act = 'send';

  const need = h('div.gt-need');
  const limit = h('input.range', { type: 'range', min: 10000, max: 300000, step: 1000, id: 'gt-limit' });
  const price = h('input.range', { type: 'range', min: 0, max: PRICES.length - 1, step: 1, id: 'gt-price' });
  const limitV = h('b'), priceV = h('b');
  const bar = h('div.gt-bar', h('i'));
  const rows = h('dl.gt-rows');
  const verdict = h('div', { 'aria-live': 'polite' });
  const actSeg = seg(Object.entries(ACTIONS).map(([k, a]) => [k, a.label]), act, (v) => { act = v; limit.value = ACTIONS[v].limit; paint(); });

  // gas × price, exact in wei, shown in gwei and in ETH
  const cost = (gas, wei) => { const c = BigInt(gas) * wei; return `${formatUnits(c, 9).replace(/^\d+/, (m) => fmt(m))} gwei = ${formatUnits(c)} ETH`; };

  function paint() {
    const a = ACTIONS[act], lim = Number(limit.value), p = PRICES[Number(price.value)];
    const wei = BigInt(Math.round(p * 100)) * (GWEI / 100n);
    need.replaceChildren(`${a.label} needs `, h('b', `${a.exact ? '' : 'about '}${fmt(a.need)} gas`), a.exact ? ', always.' : '. The exact figure depends on the contract’s code.');
    limitV.textContent = fmt(lim); priceV.textContent = `${p} gwei`;
    const invalid = lim < Number(G.tx), oog = !invalid && lim < a.need;
    const used = invalid ? 0 : oog ? lim : a.need;
    bar.classList.toggle('oog', oog);
    bar.firstChild.style.width = `${(used / lim) * 100}%`;
    const row = (k, v, cls) => [h('dt', k), h(`dd${cls || ''}`, v)];
    rows.replaceChildren(...[
      row('Set aside up front', invalid ? 'nothing' : `${fmt(lim)} × ${p} gwei = ${cost(lim, wei)}`),
      row('Gas used', `${fmt(used)} of ${fmt(lim)}`),
      row('Gas returned', invalid ? 'nothing was taken' : `${fmt(lim - used)} gas = ${cost(lim - used, wei)}`),
      row('Fee paid', invalid ? '0 ETH' : `${fmt(used)} × ${p} gwei = ${cost(used, wei)}`, '.fee'),
    ].flat());
    verdict.replaceChildren(
      invalid ? status(false, `Not accepted: every transaction needs at least 21,000 gas, so no node will include this one. Nothing is paid.`)
        : oog ? status(false, `Out of gas after ${fmt(lim)} gas. Every change is undone, so nothing was sent, but the fee for all ${fmt(lim)} gas is paid.`)
          : status(true, `Success: ${a.what}. ${lim > used ? `The unused ${fmt(lim - used)} gas is returned.` : 'The limit was exactly enough.'}`));
  }

  const reset = () => { act = 'send'; actSeg.set(act); limit.value = ACTIONS.send.limit; price.value = PRICES.indexOf(1); paint(); };
  limit.addEventListener('input', paint);
  price.addEventListener('input', paint);

  body.append(
    h('div.gt-top', actSeg),
    need,
    h('div.gt-sl',
      h('div', h('label', { for: 'gt-limit' }, 'Gas limit', limitV), limit),
      h('div', h('label', { for: 'gt-price' }, 'Gas price', priceV), price)),
    bar,
    legend([['box', 'var(--good)', 'gas used'], ['box', 'var(--bad)', 'gas used, then out of gas'], ['box', 'var(--surface-3)', 'gas returned']]),
    rows, verdict,
    h('div.gt-foot', btn('Reset', reset, { icon: 'reset' })));
  setFoot(h('span', '1 gwei = 0.000000001 ETH. The bar is as wide as the gas limit.'));
  reset();
}
