// SHA3-256 (NIST FIPS 202), only for comparison with Ethereum's Keccak-256.
// Same sponge, same 24 rounds; the one difference is the first padding byte: 0x06 instead of 0x01.
import { keccakF, stateBytes, RATE } from './keccak.js?v=99d03820';
import { utf8 } from './bytes.js?v=99d03820';

export function sha3Pad(msg, rate = RATE) {
  const p = new Uint8Array(Math.ceil((msg.length + 1) / rate) * rate);
  p.set(msg);
  p[msg.length] ^= 0x06;
  p[p.length - 1] ^= 0x80;
  return p;
}

export function sha3_256(msg) {
  if (typeof msg === 'string') msg = utf8(msg);
  const p = sha3Pad(msg);
  let A = new Array(25).fill(0n);
  for (let off = 0; off < p.length; off += RATE) {
    for (let i = 0; i < RATE / 8; i++) {
      let v = 0n;
      for (let j = 7; j >= 0; j--) v = (v << 8n) | BigInt(p[off + i * 8 + j]);
      A[i] ^= v;
    }
    A = keccakF(A);
  }
  return stateBytes(A).slice(0, 32);
}
