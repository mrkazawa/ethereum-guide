// Fee rules, as exact integer math (BigInt), straight from the EIPs.
import { hexToBytes } from './bytes.js?v=99d03820';

/* ---------- EIP-1559: the base fee ---------- */
export const ELASTICITY = 2n;            // gas target = gas limit / 2
export const BASE_FEE_CHANGE_DENOM = 8n; // at most ±12.5% per block
export function nextBaseFee({ baseFee, gasUsed, gasLimit }) {
  baseFee = BigInt(baseFee); gasUsed = BigInt(gasUsed);
  const target = BigInt(gasLimit) / ELASTICITY;
  if (gasUsed === target) return baseFee;
  if (gasUsed > target) {
    const delta = baseFee * (gasUsed - target) / target / BASE_FEE_CHANGE_DENOM;
    return baseFee + (delta > 1n ? delta : 1n);
  }
  return baseFee - baseFee * (target - gasUsed) / target / BASE_FEE_CHANGE_DENOM;
}
// What a type-2 transaction really pays per gas, and who gets it.
export function effectiveFee({ maxFeePerGas, maxPriorityFeePerGas, baseFee }) {
  maxFeePerGas = BigInt(maxFeePerGas); maxPriorityFeePerGas = BigInt(maxPriorityFeePerGas); baseFee = BigInt(baseFee);
  if (maxFeePerGas < baseFee) return null; // cannot be included in this block
  const room = maxFeePerGas - baseFee;
  const tip = room < maxPriorityFeePerGas ? room : maxPriorityFeePerGas;
  return { gasPrice: baseFee + tip, burn: baseFee, tip };
}

/* ---------- intrinsic gas: paid before the first opcode runs ---------- */
export const G = { tx: 21000n, create: 32000n, zeroByte: 4n, nonZeroByte: 16n, initCodeWord: 2n, accessAddress: 2400n, accessKey: 1900n, authorization: 25000n, floorToken: 10n };
export function intrinsicGas({ data = '0x', to = '0x00', accessList = [], authorizationList = [] }) {
  const b = typeof data === 'string' ? hexToBytes(data) : data;
  let zero = 0n; for (const x of b) if (x === 0) zero++;
  const nonZero = BigInt(b.length) - zero;
  const create = to == null;
  const parts = {
    base: G.tx,
    calldata: zero * G.zeroByte + nonZero * G.nonZeroByte,
    create: create ? G.create + G.initCodeWord * BigInt(Math.ceil(b.length / 32)) : 0n,
    accessList: BigInt(accessList.length) * G.accessAddress + BigInt(accessList.reduce((n, a) => n + a.storageKeys.length, 0)) * G.accessKey,
    authorizations: BigInt(authorizationList.length) * G.authorization,
  };
  const total = Object.values(parts).reduce((a, x) => a + x, 0n);
  // EIP-7623 (2025): data-heavy transactions pay at least 10 gas per token. token = zero byte; a non-zero byte is 4 tokens.
  const tokens = zero + 4n * nonZero;
  const floor = G.tx + G.floorToken * tokens;
  return { ...parts, zero, nonZero, tokens, total, floor };
}
export const TX_GAS_CAP = 16777216n; // EIP-7825 (2025): one transaction can use at most 2^24 gas

/* ---------- EIP-4844: blob gas ---------- */
export const GAS_PER_BLOB = 131072n; // 2^17
export const BLOB_BYTES = 131072;    // 4096 field elements × 32 bytes
export const MIN_BLOB_BASE_FEE = 1n;
export const BLOB_BASE_COST = 8192n; // EIP-7918
// target and max blobs per block, and how fast the fee reacts
export const BLOB_SCHEDULE = {
  cancun: { target: 3n, max: 6n, fraction: 3338477n, since: '2024-03-13' },
  prague: { target: 6n, max: 9n, fraction: 5007716n, since: '2025-05-07' },
  bpo1: { target: 10n, max: 15n, fraction: 8346193n, since: '2025-12-09' },
  bpo2: { target: 14n, max: 21n, fraction: 11684671n, since: '2026-01-07' },
};
// factor × e^(numerator / denominator), with integers only (Taylor series)
export function fakeExponential(factor, numerator, denominator) {
  factor = BigInt(factor); numerator = BigInt(numerator); denominator = BigInt(denominator);
  let i = 1n, output = 0n, acc = factor * denominator;
  while (acc > 0n) { output += acc; acc = acc * numerator / (denominator * i); i++; }
  return output / denominator;
}
export const blobBaseFee = (excessBlobGas, s = BLOB_SCHEDULE.bpo2) => fakeExponential(MIN_BLOB_BASE_FEE, excessBlobGas, s.fraction);
export function nextExcessBlobGas({ excessBlobGas, blobGasUsed, baseFee }, s = BLOB_SCHEDULE.bpo2) {
  excessBlobGas = BigInt(excessBlobGas); blobGasUsed = BigInt(blobGasUsed);
  const target = s.target * GAS_PER_BLOB;
  if (excessBlobGas + blobGasUsed < target) return 0n;
  // EIP-7918: while blobs are cheaper than the execution gas they cost to handle, the fee may only go up
  if (baseFee != null && BLOB_BASE_COST * BigInt(baseFee) > GAS_PER_BLOB * blobBaseFee(excessBlobGas, s)) return excessBlobGas + blobGasUsed * (s.max - s.target) / s.max;
  return excessBlobGas + blobGasUsed - target;
}
