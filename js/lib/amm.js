// Constant-product market maker (the Uniswap v2 formula), in whole token units as BigInt.
// A pool holds reserves x and y. A trade must leave x · y at least as large as before.
export const FEE_BPS = 30n; // 0.30% of the amount paid in stays in the pool

// Tokens out for `amountIn` tokens in.
export function swapOut(reserveIn, reserveOut, amountIn, feeBps = FEE_BPS) {
  reserveIn = BigInt(reserveIn); reserveOut = BigInt(reserveOut); amountIn = BigInt(amountIn); feeBps = BigInt(feeBps);
  if (amountIn <= 0n || reserveIn <= 0n || reserveOut <= 0n) return 0n;
  const inAfterFee = amountIn * (10000n - feeBps);
  return inAfterFee * reserveOut / (reserveIn * 10000n + inAfterFee);
}
// Tokens in needed to receive exactly `amountOut` (rounded up, in the pool's favour).
export function swapIn(reserveIn, reserveOut, amountOut, feeBps = FEE_BPS) {
  reserveIn = BigInt(reserveIn); reserveOut = BigInt(reserveOut); amountOut = BigInt(amountOut); feeBps = BigInt(feeBps);
  if (amountOut <= 0n || amountOut >= reserveOut) throw new Error('The pool cannot pay out that much');
  return reserveIn * amountOut * 10000n / ((reserveOut - amountOut) * (10000n - feeBps)) + 1n;
}
// Apply a swap to a pool { x, y } (x in, y out). Returns the new pool and the amount paid out.
export function trade(pool, amountIn, feeBps = FEE_BPS) {
  const out = swapOut(pool.x, pool.y, amountIn, feeBps);
  return { pool: { x: BigInt(pool.x) + BigInt(amountIn), y: BigInt(pool.y) - out }, out };
}
// Price of x in units of y, as a Number (for display only).
export const spotPrice = (pool) => Number(pool.y) / Number(pool.x);
