// RLP (Recursive Length Prefix): Ethereum's encoding for transactions, blocks and trie nodes.
// An item is either a byte string (Uint8Array) or a list of items (Array).
import { concat, hexToBytes, bytesToBig } from './bytes.js?v=99d03820';

// Shortest big-endian bytes of a non-negative integer. Zero is the empty string.
export function intToBytes(n) {
  let v = BigInt(n);
  if (v < 0n) throw new Error('RLP has no negative numbers');
  const out = [];
  while (v > 0n) { out.unshift(Number(v & 0xffn)); v >>= 8n; }
  return Uint8Array.from(out);
}
export const bytesToInt = (b) => bytesToBig(b);

// Accepts Uint8Array, arrays, bigint/number (as integer) and '0x…' hex strings.
export function toItem(x) {
  if (x instanceof Uint8Array) return x;
  if (Array.isArray(x)) return x.map(toItem);
  if (typeof x === 'bigint' || typeof x === 'number') return intToBytes(x);
  if (typeof x === 'string' && /^0x/i.test(x)) return hexToBytes(x);
  if (x == null) return new Uint8Array(0);
  throw new Error('Cannot RLP-encode ' + typeof x);
}

const lenPrefix = (len, base) => {
  if (len < 56) return Uint8Array.of(base + len);
  const l = intToBytes(len);
  return concat(Uint8Array.of(base + 55 + l.length), l);
};

export function encode(x) {
  x = toItem(x);
  if (x instanceof Uint8Array) {
    if (x.length === 1 && x[0] < 0x80) return x; // one small byte is its own encoding
    return concat(lenPrefix(x.length, 0x80), x);
  }
  const body = concat(...x.map(encode));
  return concat(lenPrefix(body.length, 0xc0), body);
}

// Decode one item at offset `off`. Returns a node that also records where its bytes sit:
// { list, start, dataStart, end, bytes (strings) | items (lists) }
export function decodeNode(b, off = 0) {
  if (off >= b.length) throw new Error('RLP: ran out of bytes');
  const p = b[off];
  let list = p >= 0xc0, dataStart, len;
  const base = list ? 0xc0 : 0x80;
  if (p < 0x80) { dataStart = off; len = 1; }
  else if (p - base < 56) { dataStart = off + 1; len = p - base; }
  else {
    const ll = p - base - 55;
    if (off + 1 + ll > b.length) throw new Error('RLP: length field cut short');
    if (b[off + 1] === 0) throw new Error('RLP: length has a leading zero');
    len = Number(bytesToBig(b.subarray(off + 1, off + 1 + ll)));
    if (len < 56) throw new Error('RLP: long form used for a short item');
    dataStart = off + 1 + ll;
  }
  const end = dataStart + len;
  if (end > b.length) throw new Error(`RLP: item needs ${end - b.length} more byte(s)`);
  if (!list) {
    if (len === 1 && p >= 0x80 && b[dataStart] < 0x80) throw new Error('RLP: single byte below 0x80 must not have a prefix');
    return { list: false, start: off, dataStart, end, bytes: b.subarray(dataStart, end) };
  }
  const items = [];
  for (let o = dataStart; o < end;) { const n = decodeNode(b, o); items.push(n); o = n.end; }
  return { list: true, start: off, dataStart, end, items };
}

const plain = (n) => (n.list ? n.items.map(plain) : n.bytes);

export function decode(b) {
  if (typeof b === 'string') b = hexToBytes(b);
  const n = decodeNode(b, 0);
  if (n.end !== b.length) throw new Error(`RLP: ${b.length - n.end} extra byte(s) after the item`);
  return plain(n);
}
