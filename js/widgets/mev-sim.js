// Sandwich simulator: you order the block around a pending swap. Exact constant-product math from lib/amm.js.
import { h, frame, css, btn, seg, status } from '../ui/dom.js?v=99d03820';
import { spotPrice } from '../lib/amm.js?v=99d03820';
import { minOut, sandwich, maxFrontRun } from '../lib/mev.js?v=99d03820';

css('mev-sim', `
.mv-pool { display: flex; gap: 6px 24px; flex-wrap: wrap; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); font-size: 14px; color: var(--text-2); }
.mv-pool b, .mv-tx b, .mv-res b { font-family: var(--mono); color: var(--text); }
.mv-ctl { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 20px; margin: 14px 0; }
@media (max-width: 640px) { .mv-ctl { grid-template-columns: 1fr; } }
.mv-ctl label, .mv-ctl .label { display: block; font-size: 14px; font-weight: 700; color: var(--text-2); margin-bottom: 6px; }
.mv-ctl small { display: block; font-size: 14px; color: var(--muted); margin-top: 6px; }
.mv-ctl small b { font-family: var(--mono); color: var(--text); }
.mv-block { display: grid; gap: 6px; padding: 10px; border: 1px solid var(--border-2); border-radius: var(--r-lg); }
.mv-block h4 { margin: 0 0 2px; font: 700 14px var(--sans); color: var(--text-2); }
.mv-tx, .mv-slot { display: grid; grid-template-columns: 62px minmax(0, 1fr); gap: 10px; align-items: center; min-height: 52px; padding: 8px 10px; border-radius: var(--r); border: 1px solid var(--border); background: var(--surface); font-size: 14px; color: var(--text-2); text-align: left; }
.mv-tx .who { font-weight: 700; color: var(--text); }
.mv-tx.you { background: var(--accent-soft); border-color: color-mix(in srgb, var(--accent) 40%, transparent); }
.mv-tx.you .who { color: var(--accent); }
.mv-tx.rev { background: var(--bad-soft); border-color: color-mix(in srgb, var(--bad) 40%, transparent); }
.mv-tx.rev .who { color: var(--bad); }
.mv-tx .x { justify-self: end; }
.mv-tx.you { grid-template-columns: 62px minmax(0, 1fr) auto; }
.mv-slot { border-style: dashed; border-color: var(--border-2); background: none; cursor: pointer; font: 700 14px var(--sans); color: var(--accent); }
.mv-slot:hover { background: var(--surface-2); }
.mv-slot:disabled { color: var(--muted); cursor: default; font-weight: 400; }
.mv-res { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 14px; }
@media (max-width: 640px) { .mv-res { grid-template-columns: 1fr; } }
.mv-res > div { padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); font-size: 14px; color: var(--text-2); min-height: 92px; }
.mv-res small { display: block; font-size: 14px; color: var(--muted); }
.mv-res .big { display: block; font: 700 20px/1.3 var(--mono); color: var(--text); margin: 2px 0; }
.mv-res .big.up { color: var(--good); } .mv-res .big.down { color: var(--bad); }
.mv-msg { margin-top: 12px; min-height: 40px; }
`);

const U = 10n ** 6n;                                  // amounts are kept in millionths
const POOL = { x: 2_000_000n * U, y: 1_000n * U };    // x = USD, y = ETH: 2,000 USD per ETH
const VICTIM = 40_000n * U;                           // the user pays 40,000 USD
const STEP = 1_000n * U, MAX = 60_000n * U;
const num = (v, d) => (Number(v) / 1e6).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const usd = (v) => `${num(v, 2)} USD`, eth = (v) => `${num(v, 4)} ETH`;
const price = (p) => spotPrice(p).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function mevSim(el) {
  const { body, setFoot } = frame(el, { title: 'Sandwich a swap', sub: 'You are the searcher: fill the two empty slots', tag: 'Simulation' });
  let bps = 300n, buy = false, sell = false;
  const size = h('input.range', { type: 'range', min: 1, max: Number(MAX / STEP), step: 1, value: 20, id: 'mv-size' });
  const sizeV = h('b'), minV = h('b');
  const block = h('div.mv-block'), res = h('div.mv-res'), msg = h('div.mv-msg');
  const slipSeg = seg([[10, '0.1%'], [50, '0.5%'], [100, '1%'], [300, '3%']], 300, (v) => { bps = BigInt(v); paint(); });

  body.append(
    h('div.mv-pool', h('span', 'Pool ', h('b', '2,000,000 USD'), ' + ', h('b', '1,000 ETH')), h('span', 'Price ', h('b', `${price(POOL)} USD`), ' per ETH'), h('span', 'Pool fee ', h('b', '0.30%'), ' per swap')),
    h('div.mv-ctl',
      h('div', h('span.label', 'The user’s slippage tolerance'), slipSeg, h('small', 'The swap reverts if it would pay out less than ', minV, '.')),
      h('div', h('label', { for: 'mv-size' }, 'Your buy: ', sizeV), size,
        h('div.row', btn('Largest that still fits', () => { size.value = String(Math.max(1, Number(maxFrontRun(POOL, VICTIM, minOut(POOL, VICTIM, bps), MAX, STEP) / STEP))); buy = sell = true; paint(); }, { cls: 'btn-sm' }),
          btn('Reset', () => { bps = 300n; slipSeg.set(300); size.value = 20; buy = sell = false; paint(); }, { cls: 'btn-sm', icon: 'reset' })))),
    block, res, msg);
  setFoot(h('span', 'Round numbers, exact x · y = k math. Gas costs and the builder’s share are left out.'));

  function paint() {
    const front = BigInt(Math.max(1, Math.round(Number(size.value)) || 1)) * STEP, floor = minOut(POOL, VICTIM, bps);
    const r = sandwich(POOL, VICTIM, floor, buy ? front : 0n, { sell });
    sizeV.textContent = usd(front); minV.textContent = eth(floor);
    const slot = (text, on, off) => h('button.mv-slot', { type: 'button', disabled: off, on: { click: on } }, h('span', '+'), h('span', text));
    const undo = (fn) => h('button.btn.btn-sm.btn-ghost.x', { type: 'button', title: 'Remove', 'aria-label': 'Remove this transaction', on: { click: fn } }, '✕');
    block.replaceChildren(
      h('h4', 'Next block, in order'),
      buy ? h('div.mv-tx.you', h('span.who', 'You'), h('span', 'Buy ETH with ', h('b', usd(front)), ' → ', h('b', eth(r.bought)), '. Price is now ', h('b', price(r.afterBuy)), '.'), undo(() => { buy = sell = false; paint(); }))
        : slot('Put your buy before the user’s swap', () => { buy = true; paint(); }),
      h(`div.mv-tx${r.reverted ? '.rev' : ''}`, h('span.who', r.reverted ? 'Reverts' : 'User'), r.reverted
        ? h('span', 'Swap ', h('b', usd(VICTIM)), ' for ETH: the pool would pay less than the user’s minimum, so nothing is traded.')
        : h('span', 'Swap ', h('b', usd(VICTIM)), ' → ', h('b', eth(r.victimOut)), '. Price is now ', h('b', price(r.afterVictim)), '.')),
      sell && buy ? h('div.mv-tx.you', h('span.who', 'You'), h('span', 'Sell ', h('b', eth(r.bought)), ' → ', h('b', usd(r.sold)), '.'), undo(() => { sell = false; paint(); }))
        : slot(buy ? 'Put your sell after the user’s swap' : 'Your sell goes here, after you have bought', () => { sell = true; paint(); }, !buy));

    const lossUsd = BigInt(Math.round(Number(r.victimLoss) * spotPrice(POOL)));
    const done = buy && sell;
    res.replaceChildren(
      h('div', h('small', 'The user receives'), h('span.big', r.reverted ? '0 ETH' : eth(r.victimOut)),
        r.reverted ? 'Reverted: the user keeps the 40,000 USD and pays only gas.'
          : r.victimLoss > 0n ? h('span', h('b', eth(r.victimLoss)), ' less than the ', h('b', eth(r.fair)), ` quoted, about ${num(lossUsd, 0)} USD.`)
            : 'Exactly the quoted amount.'),
      h('div', h('small', done ? 'Your profit' : 'Your position'),
        done ? h(`span.big.${r.profit >= 0n ? 'up' : 'down'}`, `${r.profit >= 0n ? '+' : '−'}${usd(r.profit < 0n ? -r.profit : r.profit)}`) : h('span.big', buy ? eth(r.bought) : '0 USD'),
        done ? h('span', 'Paid ', h('b', usd(front)), ', got back ', h('b', usd(r.sold)), '.') : buy ? h('span', 'Bought for ', h('b', usd(front)), '. Not sold yet.') : 'No trades yet.'));
    msg.replaceChildren(
      !buy ? h('p', { style: { margin: 0 } }, 'Nobody interferes: the user gets the quoted amount.')
        : r.reverted ? status(false, done ? 'Your buy moved the price past the user’s limit. With no swap in the middle you sell straight back and lose the pool fee on both trades.' : 'Your buy moved the price past the user’s limit, so the swap reverts.')
          : done ? status(true, 'The sandwich works: you bought cheap, the user pushed the price up, you sold higher. Your profit comes out of the user’s fill.')
            : h('p', { style: { margin: 0 } }, 'Your buy made the user’s price worse. Now sell into the higher price.'));
  }

  size.addEventListener('input', paint);
  paint();
}
