// lib/rollup.js: the batch cost model used by the rollup simulator.
import assert from 'node:assert/strict';
import { batchCost } from '../site/js/lib/rollup.js';
import { blobBaseFee } from '../site/js/lib/fees.js';
import { BLOCK } from '../site/js/lib/data.js';

const baseFee = BigInt(BLOCK.baseFeePerGas), blobFee = blobBaseFee(BigInt(BLOCK.excessBlobGas));
assert.equal(blobFee, 3422933n);

// 1,000 transactions of 100 bytes fit in one blob
let c = batchCost({ txs: 1000, baseFee, blobFee });
assert.equal(c.blobs, 1); assert.equal(c.posts, 1); assert.equal(c.gas, 21000n);
assert.equal(c.exec, 21000n * 68382153n);
assert.equal(c.blob, 131072n * 3422933n);
assert.equal(c.total, 1436025213000n + 448650674176n);
assert.equal(c.perTx, 1884675887n);

// 1,311 transactions are 131,100 bytes: 28 bytes too many for one blob
assert.equal(batchCost({ txs: 1310, baseFee, blobFee }).blobs, 1);
assert.equal(batchCost({ txs: 1311, baseFee, blobFee }).blobs, 2);

// more than 6 blobs need a second posting transaction; a proof adds its gas once
c = batchCost({ txs: 10000, baseFee: 10n ** 9n, blobFee: 1n, proofGas: 300000n });
assert.equal(c.blobs, 8); assert.equal(c.posts, 2); assert.equal(c.gas, 342000n);
assert.equal(c.total, 342000n * 10n ** 9n + 8n * 131072n);
assert.equal(c.perTx, c.total / 10000n);

// a tiny batch still pays for a whole blob
c = batchCost({ txs: 1, baseFee: 0n, blobFee: 5n });
assert.equal(c.total, 655360n); assert.ok(c.fill < 0.001);
console.log('scaling: rollup batch cost ok');
