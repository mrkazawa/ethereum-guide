// Hash functions written from the specs, so students can read them.
// SHA-256 (FIPS 180-4), SHA-512, RIPEMD-160, HMAC, PBKDF2.
import { concat, utf8 } from './bytes.js?v=99d03820';

/* ---------------- SHA-256 ---------------- */
export const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
export const H256 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

const rotr = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256Pad(msg) {
  const bitLen = msg.length * 8;
  const padLen = ((msg.length + 9 + 63) >> 6) << 6;
  const p = new Uint8Array(padLen);
  p.set(msg);
  p[msg.length] = 0x80;
  const dv = new DataView(p.buffer);
  dv.setUint32(padLen - 8, Math.floor(bitLen / 2 ** 32));
  dv.setUint32(padLen - 4, bitLen >>> 0);
  return p;
}

// trace: optional callback receiving details of every block (for the visualiser)
export function sha256(msg, trace) {
  if (typeof msg === 'string') msg = utf8(msg);
  const p = sha256Pad(msg);
  const dv = new DataView(p.buffer);
  const H = H256.slice();
  const W = new Uint32Array(64);
  for (let off = 0; off < p.length; off += 64) {
    for (let t = 0; t < 16; t++) W[t] = dv.getUint32(off + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    const rounds = trace ? [] : null;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const T1 = (h + S1 + ch + K256[t] + W[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const T2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + T1) >>> 0;
      d = c; c = b; b = a; a = (T1 + T2) >>> 0;
      if (rounds) rounds.push({ t, S1, ch, T1, S0, maj, T2, state: [a, b, c, d, e, f, g, h] });
    }
    const before = H.slice();
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    if (trace) trace({ block: p.slice(off, off + 64), W: Array.from(W), rounds, before, after: H.slice() });
  }
  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  H.forEach((x, i) => odv.setUint32(i * 4, x));
  return out;
}

export const hash256 = (b) => sha256(sha256(b));

/* ---------------- SHA-512 (32-bit hi/lo pairs) ---------------- */
const K512 = (() => {
  const k = [
    '428a2f98d728ae22', '7137449123ef65cd', 'b5c0fbcfec4d3b2f', 'e9b5dba58189dbbc', '3956c25bf348b538', '59f111f1b605d019', '923f82a4af194f9b', 'ab1c5ed5da6d8118',
    'd807aa98a3030242', '12835b0145706fbe', '243185be4ee4b28c', '550c7dc3d5ffb4e2', '72be5d74f27b896f', '80deb1fe3b1696b1', '9bdc06a725c71235', 'c19bf174cf692694',
    'e49b69c19ef14ad2', 'efbe4786384f25e3', '0fc19dc68b8cd5b5', '240ca1cc77ac9c65', '2de92c6f592b0275', '4a7484aa6ea6e483', '5cb0a9dcbd41fbd4', '76f988da831153b5',
    '983e5152ee66dfab', 'a831c66d2db43210', 'b00327c898fb213f', 'bf597fc7beef0ee4', 'c6e00bf33da88fc2', 'd5a79147930aa725', '06ca6351e003826f', '142929670a0e6e70',
    '27b70a8546d22ffc', '2e1b21385c26c926', '4d2c6dfc5ac42aed', '53380d139d95b3df', '650a73548baf63de', '766a0abb3c77b2a8', '81c2c92e47edaee6', '92722c851482353b',
    'a2bfe8a14cf10364', 'a81a664bbc423001', 'c24b8b70d0f89791', 'c76c51a30654be30', 'd192e819d6ef5218', 'd69906245565a910', 'f40e35855771202a', '106aa07032bbd1b8',
    '19a4c116b8d2d0c8', '1e376c085141ab53', '2748774cdf8eeb99', '34b0bcb5e19b48a8', '391c0cb3c5c95a63', '4ed8aa4ae3418acb', '5b9cca4f7763e373', '682e6ff3d6b2b8a3',
    '748f82ee5defb2fc', '78a5636f43172f60', '84c87814a1f0ab72', '8cc702081a6439ec', '90befffa23631e28', 'a4506cebde82bde9', 'bef9a3f7b2c67915', 'c67178f2e372532b',
    'ca273eceea26619c', 'd186b8c721c0c207', 'eada7dd6cde0eb1e', 'f57d4f7fee6ed178', '06f067aa72176fba', '0a637dc5a2c898a6', '113f9804bef90dae', '1b710b35131c471b',
    '28db77f523047d84', '32caab7b40c72493', '3c9ebe0a15c9bebc', '431d67c49c100d4c', '4cc5d4becb3e42b6', '597f299cfc657e2a', '5fcb6fab3ad6faec', '6c44198c4a475817',
  ];
  const a = new Uint32Array(160);
  k.forEach((h, i) => { a[2 * i] = parseInt(h.slice(0, 8), 16); a[2 * i + 1] = parseInt(h.slice(8), 16); });
  return a;
})();
const IV512 = new Uint32Array([
  0x6a09e667, 0xf3bcc908, 0xbb67ae85, 0x84caa73b, 0x3c6ef372, 0xfe94f82b, 0xa54ff53a, 0x5f1d36f1,
  0x510e527f, 0xade682d1, 0x9b05688c, 0x2b3e6c1f, 0x1f83d9ab, 0xfb41bd6b, 0x5be0cd19, 0x137e2179,
]);

export function sha512(msg) {
  if (typeof msg === 'string') msg = utf8(msg);
  const padLen = ((msg.length + 17 + 127) >> 7) << 7;
  const p = new Uint8Array(padLen);
  p.set(msg);
  p[msg.length] = 0x80;
  const dv = new DataView(p.buffer);
  const bitLen = msg.length * 8;
  dv.setUint32(padLen - 8, Math.floor(bitLen / 2 ** 32));
  dv.setUint32(padLen - 4, bitLen >>> 0);

  const H = IV512.slice();
  const Wh = new Uint32Array(80), Wl = new Uint32Array(80);
  // 64-bit add of pairs
  const add = (...pairs) => {
    let lo = 0, hi = 0;
    for (let i = 0; i < pairs.length; i += 2) {
      const l = pairs[i + 1] >>> 0;
      const s = lo + l;
      hi = (hi + pairs[i] + Math.floor(s / 2 ** 32)) >>> 0;
      lo = s >>> 0;
    }
    return [hi, lo];
  };
  const rotrH = (h, l, n) => (n < 32 ? (h >>> n) | (l << (32 - n)) : (l >>> (n - 32)) | (h << (64 - n)));
  const rotrL = (h, l, n) => (n < 32 ? (l >>> n) | (h << (32 - n)) : (h >>> (n - 32)) | (l << (64 - n)));
  const shrH = (h, l, n) => h >>> n;
  const shrL = (h, l, n) => (l >>> n) | (h << (32 - n));

  for (let off = 0; off < padLen; off += 128) {
    for (let t = 0; t < 16; t++) { Wh[t] = dv.getUint32(off + t * 8); Wl[t] = dv.getUint32(off + t * 8 + 4); }
    for (let t = 16; t < 80; t++) {
      let h = Wh[t - 15], l = Wl[t - 15];
      const s0h = rotrH(h, l, 1) ^ rotrH(h, l, 8) ^ shrH(h, l, 7);
      const s0l = rotrL(h, l, 1) ^ rotrL(h, l, 8) ^ shrL(h, l, 7);
      h = Wh[t - 2]; l = Wl[t - 2];
      const s1h = rotrH(h, l, 19) ^ rotrH(h, l, 61) ^ shrH(h, l, 6);
      const s1l = rotrL(h, l, 19) ^ rotrL(h, l, 61) ^ shrL(h, l, 6);
      [Wh[t], Wl[t]] = add(Wh[t - 16], Wl[t - 16], s0h, s0l, Wh[t - 7], Wl[t - 7], s1h, s1l);
    }
    let [ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl] = H;
    for (let t = 0; t < 80; t++) {
      const S1h = rotrH(eh, el, 14) ^ rotrH(eh, el, 18) ^ rotrH(eh, el, 41);
      const S1l = rotrL(eh, el, 14) ^ rotrL(eh, el, 18) ^ rotrL(eh, el, 41);
      const chh = (eh & fh) ^ (~eh & gh), chl = (el & fl) ^ (~el & gl);
      const [T1h, T1l] = add(hh, hl, S1h, S1l, chh, chl, K512[2 * t], K512[2 * t + 1], Wh[t], Wl[t]);
      const S0h = rotrH(ah, al, 28) ^ rotrH(ah, al, 34) ^ rotrH(ah, al, 39);
      const S0l = rotrL(ah, al, 28) ^ rotrL(ah, al, 34) ^ rotrL(ah, al, 39);
      const mjh = (ah & bh) ^ (ah & ch) ^ (bh & ch), mjl = (al & bl) ^ (al & cl) ^ (bl & cl);
      const [T2h, T2l] = add(S0h, S0l, mjh, mjl);
      hh = gh; hl = gl; gh = fh; gl = fl; fh = eh; fl = el;
      [eh, el] = add(dh, dl, T1h, T1l);
      dh = ch; dl = cl; ch = bh; cl = bl; bh = ah; bl = al;
      [ah, al] = add(T1h, T1l, T2h, T2l);
    }
    const v = [ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl];
    for (let i = 0; i < 16; i += 2) [H[i], H[i + 1]] = add(H[i], H[i + 1], v[i], v[i + 1]);
  }
  const out = new Uint8Array(64);
  const o = new DataView(out.buffer);
  H.forEach((x, i) => o.setUint32(i * 4, x));
  return out;
}

/* ---------------- RIPEMD-160 ---------------- */
const RL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8,
  3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12, 1, 9, 11, 10, 0, 8, 12, 4, 13, 3, 7, 15, 14, 5, 6, 2,
  4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13];
const RR = [5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12, 6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4, 9, 1, 2,
  15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13, 8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2, 13, 9, 7, 10, 14,
  12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11];
const SL = [11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8, 7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12,
  11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5, 11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12,
  9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6];
const SR = [8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6, 9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11,
  9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5, 15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8,
  8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11];
const KL = [0x00000000, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xa953fd4e];
const KR = [0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0x00000000];
const rotl = (x, n) => (x << n) | (x >>> (32 - n));
function rf(j, x, y, z) {
  if (j < 16) return x ^ y ^ z;
  if (j < 32) return (x & y) | (~x & z);
  if (j < 48) return (x | ~y) ^ z;
  if (j < 64) return (x & z) | (y & ~z);
  return x ^ (y | ~z);
}

export function ripemd160(msg) {
  if (typeof msg === 'string') msg = utf8(msg);
  const padLen = ((msg.length + 9 + 63) >> 6) << 6;
  const p = new Uint8Array(padLen);
  p.set(msg);
  p[msg.length] = 0x80;
  const dv = new DataView(p.buffer);
  const bitLen = msg.length * 8;
  dv.setUint32(padLen - 8, bitLen >>> 0, true);
  dv.setUint32(padLen - 4, Math.floor(bitLen / 2 ** 32), true);
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const X = new Uint32Array(16);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) X[i] = dv.getUint32(off + i * 4, true);
    let al = h0, bl = h1, cl = h2, dl = h3, el = h4;
    let ar = h0, br = h1, cr = h2, dr = h3, er = h4;
    for (let j = 0; j < 80; j++) {
      const r = j >> 4;
      let t = (rotl((al + rf(j, bl, cl, dl) + X[RL[j]] + KL[r]) | 0, SL[j]) + el) | 0;
      al = el; el = dl; dl = rotl(cl, 10); cl = bl; bl = t;
      t = (rotl((ar + rf(79 - j, br, cr, dr) + X[RR[j]] + KR[r]) | 0, SR[j]) + er) | 0;
      ar = er; er = dr; dr = rotl(cr, 10); cr = br; br = t;
    }
    const t = (h1 + cl + dr) | 0;
    h1 = (h2 + dl + er) | 0; h2 = (h3 + el + ar) | 0; h3 = (h4 + al + br) | 0; h4 = (h0 + bl + cr) | 0; h0 = t;
  }
  const out = new Uint8Array(20);
  const o = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((x, i) => o.setUint32(i * 4, x >>> 0, true));
  return out;
}

export const hash160 = (b) => ripemd160(sha256(b));

/* ---------------- HMAC / PBKDF2 / tagged hash ---------------- */
export function hmac(hashFn, blockSize, key, msg) {
  if (typeof key === 'string') key = utf8(key);
  if (typeof msg === 'string') msg = utf8(msg);
  if (key.length > blockSize) key = hashFn(key);
  const k = new Uint8Array(blockSize);
  k.set(key);
  const ipad = k.map((x) => x ^ 0x36), opad = k.map((x) => x ^ 0x5c);
  return hashFn(concat(opad, hashFn(concat(ipad, msg))));
}
export const hmacSha256 = (key, msg) => hmac(sha256, 64, key, msg);
export const hmacSha512 = (key, msg) => hmac(sha512, 128, key, msg);

export function pbkdf2Sha512(password, salt, iterations, dkLen = 64) {
  if (typeof password === 'string') password = utf8(password);
  if (typeof salt === 'string') salt = utf8(salt);
  const out = new Uint8Array(dkLen);
  for (let block = 1, pos = 0; pos < dkLen; block++) {
    let u = hmacSha512(password, concat(salt, Uint8Array.of(block >>> 24, block >>> 16, block >>> 8, block)));
    const t = u.slice();
    for (let i = 1; i < iterations; i++) {
      u = hmacSha512(password, u);
      for (let j = 0; j < t.length; j++) t[j] ^= u[j];
    }
    out.set(t.subarray(0, Math.min(64, dkLen - pos)), pos);
    pos += 64;
  }
  return out;
}

const tagCache = new Map();
export function taggedHash(tag, ...msgs) {
  let th = tagCache.get(tag);
  if (!th) { th = sha256(utf8(tag)); tagCache.set(tag, th); }
  return sha256(concat(th, th, ...msgs));
}
