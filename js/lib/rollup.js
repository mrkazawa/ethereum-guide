// What it costs a rollup to post one batch of transactions to Ethereum in blobs.
// A model with stated assumptions (bytes per compressed transaction, gas to verify a proof), not a rule of the protocol.
import { GAS_PER_BLOB, BLOB_BYTES } from './fees.js?v=99d03820';

export const POST_GAS = 21000n;      // a blob transaction with empty calldata pays only the base 21,000 gas
export const MAX_BLOBS_PER_TX = 6;

export function batchCost({ txs, bytesPerTx = 100, baseFee, blobFee, proofGas = 0n }) {
  const bytes = txs * bytesPerTx;
  const blobs = Math.max(1, Math.ceil(bytes / BLOB_BYTES)); // blob space is bought whole
  const posts = Math.ceil(blobs / MAX_BLOBS_PER_TX);
  const gas = POST_GAS * BigInt(posts) + BigInt(proofGas);
  const exec = gas * BigInt(baseFee);
  const blob = BigInt(blobs) * GAS_PER_BLOB * BigInt(blobFee);
  const total = exec + blob;
  return { bytes, blobs, posts, gas, exec, blob, total, perTx: total / BigInt(txs), fill: bytes / (blobs * BLOB_BYTES) };
}
