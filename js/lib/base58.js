// Base58Check: only used for xprv/xpub strings (BIP 32). Ethereum addresses are plain hex.
import { concat, bytesToBig, hexToBytes } from './bytes.js?v=99d03820';
import { hash256 } from './hash.js?v=99d03820';

export const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Encode(b) {
  let n = bytesToBig(b), s = '';
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const x of b) { if (x !== 0) break; s = '1' + s; }
  return s;
}
export function base58Decode(s) {
  let n = 0n;
  for (const c of s) {
    const i = B58.indexOf(c);
    if (i < 0) throw new Error(`"${c}" is not a Base58 character`);
    n = n * 58n + BigInt(i);
  }
  let hex = n === 0n ? '' : n.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  let lead = 0;
  for (const c of s) { if (c !== '1') break; lead++; }
  return concat(new Uint8Array(lead), hexToBytes(hex));
}
export const base58CheckEncode = (b) => base58Encode(concat(b, hash256(b).subarray(0, 4)));
