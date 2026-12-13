// Chapter 4 (Transactions & Gas): the sandwich math of lib/mev.js, with exact vectors. Run with node.
import { minOut, sandwich, maxFrontRun } from '../site/js/lib/mev.js';
import { swapOut } from '../site/js/lib/amm.js';
let fail = 0; const eq = (n, a, b) => { if (a !== b) { fail++; console.log('FAIL', n, a, b); } };
const U = 10n ** 6n, pool = { x: 2_000_000n * U, y: 1_000n * U }, V = 40_000n * U; // the pool and swap of the mev-sim widget

eq('fair quote', swapOut(pool.x, pool.y, V), 19550169n);
eq('min out 3%', minOut(pool, V, 300n), 18963663n);
eq('min out 0.5%', minOut(pool, V, 50n), 19452418n);

const none = sandwich(pool, V, minOut(pool, V, 300n), 0n);
eq('no searcher: fair fill', none.victimOut, 19550169n); eq('no searcher: no profit', none.profit, 0n);

const s = sandwich(pool, V, minOut(pool, V, 300n), 20_000n * U);
eq('bought', s.bought, 9871580n); eq('victim out', s.victimOut, 19169233n); eq('victim loss', s.victimLoss, 380936n);
eq('sold', s.sold, 20671313842n); eq('profit', s.profit, 671313842n); eq('not reverted', s.reverted, false);
eq('k never shrinks', s.pool.x * s.pool.y >= pool.x * pool.y, true);

// a tighter tolerance makes the same sandwich fail: the victim reverts and the searcher pays the fee twice
const r = sandwich(pool, V, minOut(pool, V, 100n), 20_000n * U);
eq('reverted', r.reverted, true); eq('reverted: nothing out', r.victimOut, 0n); eq('reverted: loss', r.profit, -118641394n);
eq('reverted: pool has its ETH back', r.pool.y, pool.y);

eq('largest buy at 3%', maxFrontRun(pool, V, minOut(pool, V, 300n), 60_000n * U, 1_000n * U), 31_000n * U);
eq('largest buy at 1%', maxFrontRun(pool, V, minOut(pool, V, 100n), 60_000n * U, 1_000n * U), 10_000n * U);
eq('largest buy at 0.1%', maxFrontRun(pool, V, minOut(pool, V, 10n), 60_000n * U, 1_000n * U), 1_000n * U);
eq('profit at the 3% limit', sandwich(pool, V, minOut(pool, V, 300n), 31_000n * U).profit, 1031517881n);
eq('one step more reverts', sandwich(pool, V, minOut(pool, V, 300n), 32_000n * U).reverted, true);
eq('unsold position', sandwich(pool, V, minOut(pool, V, 300n), 20_000n * U, { sell: false }).sold, 0n);
console.log(`tx (mev): ${fail} failed`); process.exit(fail ? 1 : 0);
