// Keccak-256, written from the Keccak reference so students can read it.
// Ethereum uses the original Keccak padding (0x01), not NIST SHA3-256 (0x06).
// The state is 25 lanes of 64 bits, kept as BigInt. Lane (x, y) is A[x + 5 * y].
import { utf8 } from './bytes.js?v=99d03820';

const M64 = (1n << 64n) - 1n;
export const rotl = (v, n) => (n === 0 ? v : ((v << BigInt(n)) | (v >> BigInt(64 - n))) & M64);

// Round constants come from a tiny 8-bit shift register (LFSR), 7 bits per round.
export const RC = (() => {
  const out = [];
  let r = 1;
  for (let round = 0; round < 24; round++) {
    let c = 0n;
    for (let j = 0; j < 7; j++) {
      if (r & 1) c |= 1n << BigInt((1 << j) - 1);
      r = r & 0x80 ? ((r << 1) ^ 0x71) & 0xff : r << 1;
    }
    out.push(c);
  }
  return out;
})();

// Rotation offsets: walk (x, y) -> (y, 2x + 3y) from (1, 0); step t rotates by (t+1)(t+2)/2.
export const ROT = (() => {
  const r = new Array(25).fill(0);
  let x = 1, y = 0;
  for (let t = 0; t < 24; t++) {
    r[x + 5 * y] = ((t + 1) * (t + 2) / 2) % 64;
    [x, y] = [y, (2 * x + 3 * y) % 5];
  }
  return r;
})();

// The five steps of one round. Each returns a new 25-lane array.
export function theta(A) {
  const C = [0, 1, 2, 3, 4].map((x) => A[x] ^ A[x + 5] ^ A[x + 10] ^ A[x + 15] ^ A[x + 20]);
  const D = [0, 1, 2, 3, 4].map((x) => C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1));
  return A.map((v, i) => v ^ D[i % 5]);
}
export function rhoPi(A) {
  const B = new Array(25);
  for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(A[x + 5 * y], ROT[x + 5 * y]);
  return B;
}
export function chi(B) {
  return B.map((v, i) => {
    const x = i % 5, row = i - x;
    return v ^ (~B[row + (x + 1) % 5] & M64 & B[row + (x + 2) % 5]);
  });
}
export function iota(A, round) {
  const out = A.slice();
  out[0] ^= RC[round];
  return out;
}

// Keccak-f[1600]: 24 rounds. onStep(round, name, state) is for the visualiser.
export function keccakF(A, onStep) {
  for (let round = 0; round < 24; round++) {
    A = theta(A); onStep?.(round, 'theta', A);
    A = rhoPi(A); onStep?.(round, 'rho-pi', A);
    A = chi(A); onStep?.(round, 'chi', A);
    A = iota(A, round); onStep?.(round, 'iota', A);
  }
  return A;
}

export const RATE = 136; // bytes absorbed per block for a 256-bit output (1088 bits)

export function keccakPad(msg, rate = RATE) {
  const p = new Uint8Array(Math.ceil((msg.length + 1) / rate) * rate);
  p.set(msg);
  p[msg.length] ^= 0x01;
  p[p.length - 1] ^= 0x80;
  return p;
}

const readLane = (b, o) => { let v = 0n; for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(b[o + i]); return v; };
export function stateBytes(A) {
  const out = new Uint8Array(200);
  A.forEach((v, i) => { for (let j = 0; j < 8; j++) out[i * 8 + j] = Number((v >> BigInt(8 * j)) & 0xffn); });
  return out;
}

// trace: optional { absorb(blockIndex, stateAfterXor), step(blockIndex, round, name, state) }
export function keccak256(msg, trace) {
  if (typeof msg === 'string') msg = utf8(msg);
  const p = keccakPad(msg);
  let A = new Array(25).fill(0n);
  for (let off = 0, blk = 0; off < p.length; off += RATE, blk++) {
    for (let i = 0; i < RATE / 8; i++) A[i] ^= readLane(p, off + i * 8);
    trace?.absorb?.(blk, A.slice());
    A = keccakF(A, trace?.step && ((r, n, s) => trace.step(blk, r, n, s)));
  }
  return stateBytes(A).slice(0, 32);
}
