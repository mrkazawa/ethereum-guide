import { swapOut, swapIn, trade } from '../site/js/lib/amm.js';
let fail = 0; const eq = (n, a, b) => { if (a !== b) { fail++; console.log('FAIL', n, a, b); } };
// Uniswap v2 getAmountOut(1e18, 100e18, 200000e6) with 0.3% fee
eq('out', swapOut(100n * 10n ** 18n, 200000n * 10n ** 6n, 10n ** 18n), 1974316068n);
eq('no fee', swapOut(1000n, 1000n, 1000n, 0n), 500n);
eq('in/out inverse', swapOut(5000n, 9000n, swapIn(5000n, 9000n, 300n)) >= 300n, true);
eq('zero', swapOut(10n, 10n, 0n), 0n);
const p0 = { x: 10n ** 21n, y: 2n * 10n ** 12n }, { pool, out } = trade(p0, 10n ** 19n);
eq('k never shrinks', pool.x * pool.y >= p0.x * p0.y, true); eq('out paid', p0.y - pool.y, out);
console.log(`amm: ${fail} failed`); process.exit(fail ? 1 : 0);
