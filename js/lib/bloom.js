// The 2,048-bit log bloom filter of receipts and block headers (Yellow Paper, M3:2048).
// Every address and topic sets 3 bits: for each of the first three byte pairs of keccak256(item),
// the low 11 bits of the pair pick a bit. Bit 0 is the last (lowest) bit of the 256-byte array.
import { hexToBytes } from './bytes.js?v=99d03820';
import { keccak256 } from './keccak.js?v=99d03820';

const bytes = (x) => (typeof x === 'string' ? hexToBytes(x) : x);
export const emptyBloom = () => new Uint8Array(256);
// The 3 bit numbers (0..2047) an item sets.
export function bloomBits(item) {
  const d = keccak256(bytes(item));
  return [0, 2, 4].map((i) => ((d[i] << 8) | d[i + 1]) & 2047);
}
export const getBit = (bloom, bit) => (bytes(bloom)[255 - (bit >> 3)] >> (bit & 7)) & 1;
export function bloomAdd(bloom, item) {
  for (const b of bloomBits(item)) bloom[255 - (b >> 3)] |= 1 << (b & 7);
  return bloom;
}
// false = certainly absent; true = maybe present
export const bloomHas = (bloom, item) => bloomBits(item).every((b) => getBit(bloom, b));
// Bloom of a list of logs [{ address, topics }]: the address and every topic, never the data.
export function logsBloom(logs) {
  const bloom = emptyBloom();
  for (const l of logs) { bloomAdd(bloom, l.address); for (const t of l.topics) bloomAdd(bloom, t); }
  return bloom;
}
export const countBits = (bloom) => bytes(bloom).reduce((n, x) => n + x.toString(2).replace(/0/g, '').length, 0);
