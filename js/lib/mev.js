// A sandwich on a constant-product pool { x, y }: the victim pays x and receives y.
// The searcher buys y just before the victim (pushing the price up) and sells it just after.
import { swapOut, trade, FEE_BPS } from './amm.js?v=99d03820';

// The least the victim accepts: the quote on the untouched pool minus the slippage tolerance (in basis points).
export function minOut(pool, amountIn, slippageBps, feeBps = FEE_BPS) {
  return swapOut(pool.x, pool.y, amountIn, feeBps) * (10000n - BigInt(slippageBps)) / 10000n;
}

// Run the block in order: searcher buys with frontIn (0 = no buy), the victim swaps, the searcher sells what it bought.
// The victim's swap reverts, leaving the pool as it was, when it would pay out less than victimMinOut.
export function sandwich(pool, victimIn, victimMinOut, frontIn, { sell = true, feeBps = FEE_BPS } = {}) {
  let p = { x: BigInt(pool.x), y: BigInt(pool.y) };
  frontIn = BigInt(frontIn);
  const fair = swapOut(p.x, p.y, victimIn, feeBps);
  let bought = 0n;
  if (frontIn > 0n) { const t = trade(p, frontIn, feeBps); p = t.pool; bought = t.out; }
  const afterBuy = p;
  let victimOut = swapOut(p.x, p.y, victimIn, feeBps);
  const reverted = victimOut < BigInt(victimMinOut);
  if (reverted) victimOut = 0n; else p = trade(p, victimIn, feeBps).pool;
  const afterVictim = p;
  let sold = 0n;
  if (sell && bought > 0n) { const t = trade({ x: p.y, y: p.x }, bought, feeBps); sold = t.out; p = { x: t.pool.y, y: t.pool.x }; }
  // profit in x; when the searcher has not sold yet it still holds `bought` of y
  return { fair, bought, victimOut, reverted, victimLoss: reverted ? 0n : fair - victimOut, sold, profit: sold - frontIn, afterBuy, afterVictim, pool: p };
}

// The largest buy (a multiple of `step`, at most `max`) that still lets the victim's swap go through.
export function maxFrontRun(pool, victimIn, victimMinOut, max, step = 1n, feeBps = FEE_BPS) {
  step = BigInt(step);
  let lo = 0n, hi = BigInt(max) / step;
  while (lo < hi) {
    const mid = (lo + hi + 1n) / 2n;
    if (sandwich(pool, victimIn, victimMinOut, mid * step, { feeBps }).reverted) hi = mid - 1n; else lo = mid;
  }
  return lo * step;
}
