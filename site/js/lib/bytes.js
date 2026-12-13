// Byte helpers. Everything in the library works on Uint8Array.

export const te = new TextEncoder();
export const td = new TextDecoder();

export function hexToBytes(hex) {
  hex = String(hex).replace(/\s+/g, '').replace(/^0x/i, '');
  if (hex.length % 2) throw new Error('Hex string must have an even number of characters');
  if (/[^0-9a-f]/i.test(hex)) throw new Error('Not a hex string');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

export function bytesToHex(b) {
  let s = '';
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}

export const utf8 = (s) => te.encode(s);
export const fromUtf8 = (b) => td.decode(b);

export function concat(...arrs) {
  const len = arrs.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}

export const reverse = (b) => Uint8Array.from(b).reverse();

export function equal(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// Integers <-> little-endian bytes
export function uintLE(n, size) {
  let v = BigInt(n);
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i++) { out[i] = Number(v & 0xffn); v >>= 8n; }
  return out;
}
export function readUintLE(b, off = 0, size = 4) {
  let v = 0n;
  for (let i = size - 1; i >= 0; i--) v = (v << 8n) | BigInt(b[off + i]);
  return size <= 6 ? Number(v) : v;
}

// BigInt <-> big-endian bytes
export function bigToBytes(n, size = 32) {
  let v = BigInt(n);
  const out = new Uint8Array(size);
  for (let i = size - 1; i >= 0; i--) { out[i] = Number(v & 0xffn); v >>= 8n; }
  if (v !== 0n) throw new Error('Number too large');
  return out;
}
export function bytesToBig(b) {
  let v = 0n;
  for (const x of b) v = (v << 8n) | BigInt(x);
  return v;
}
export const bigToHex = (n, size = 32) => bytesToHex(bigToBytes(n, size));

// Bitcoin "CompactSize" varint
export function varint(n) {
  n = Number(n);
  if (n < 0xfd) return Uint8Array.of(n);
  if (n <= 0xffff) return concat(Uint8Array.of(0xfd), uintLE(n, 2));
  if (n <= 0xffffffff) return concat(Uint8Array.of(0xfe), uintLE(n, 4));
  return concat(Uint8Array.of(0xff), uintLE(n, 8));
}
export function readVarint(b, off) {
  const f = b[off];
  if (f < 0xfd) return { value: f, size: 1 };
  if (f === 0xfd) return { value: readUintLE(b, off + 1, 2), size: 3 };
  if (f === 0xfe) return { value: readUintLE(b, off + 1, 4), size: 5 };
  return { value: Number(readUintLE(b, off + 1, 8)), size: 9 };
}

export function randomBytes(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

export function bytesToBin(b) {
  return Array.from(b, (x) => x.toString(2).padStart(8, '0')).join('');
}

export const isHex = (s) => /^([0-9a-f]{2})*$/i.test(String(s).replace(/\s+/g, ''));
