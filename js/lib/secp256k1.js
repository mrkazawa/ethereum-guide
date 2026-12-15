// secp256k1 elliptic curve, ECDSA (RFC 6979) and Schnorr (BIP 340), using BigInt.
// Teaching code: readable, not constant-time. Never use it for real money.
import { bigToBytes, bytesToBig, concat, hexToBytes, bytesToHex } from './bytes.js?v=99d03820';
import { hmacSha256, sha256, taggedHash } from './hash.js?v=99d03820';

export const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
export const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
export const Gx = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
export const Gy = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;
export const G = { x: Gx, y: Gy };
export const INF = null; // point at infinity

export const mod = (a, m = P) => { const r = a % m; return r >= 0n ? r : r + m; };
export function powmod(b, e, m = P) {
  let r = 1n; b = mod(b, m);
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
}
export function inv(a, m = P) {
  // extended Euclid
  let [lo, hi] = [mod(a, m), m], [x0, x1] = [1n, 0n];
  if (lo === 0n) throw new Error('No inverse of 0');
  while (lo > 1n) {
    const q = hi / lo;
    [lo, hi] = [hi - q * lo, lo];
    [x0, x1] = [x1 - q * x0, x0];
  }
  return mod(x0, m);
}

export const onCurve = (pt) => pt === INF || mod(pt.y * pt.y - pt.x ** 3n - 7n) === 0n;

// Affine add (clear, used for small demos and visual steps)
export function add(p1, p2) {
  if (p1 === INF) return p2;
  if (p2 === INF) return p1;
  if (p1.x === p2.x && mod(p1.y + p2.y) === 0n) return INF;
  let m;
  if (p1.x === p2.x) m = mod(3n * p1.x * p1.x * inv(2n * p1.y));
  else m = mod((p2.y - p1.y) * inv(p2.x - p1.x));
  const x = mod(m * m - p1.x - p2.x);
  const y = mod(m * (p1.x - x) - p1.y);
  return { x, y };
}
export const neg = (p) => (p === INF ? INF : { x: p.x, y: mod(-p.y) });

// Jacobian coordinates for fast scalar multiplication
function jDouble([X, Y, Z]) {
  if (Y === 0n) return [0n, 1n, 0n];
  const S = mod(4n * X * Y * Y), M = mod(3n * X * X);
  const X3 = mod(M * M - 2n * S);
  const Y3 = mod(M * (S - X3) - 8n * Y ** 4n);
  return [X3, Y3, mod(2n * Y * Z)];
}
function jAdd(p, q) {
  if (p[2] === 0n) return q;
  if (q[2] === 0n) return p;
  const [X1, Y1, Z1] = p, [X2, Y2, Z2] = q;
  const Z1Z1 = mod(Z1 * Z1), Z2Z2 = mod(Z2 * Z2);
  const U1 = mod(X1 * Z2Z2), U2 = mod(X2 * Z1Z1);
  const S1 = mod(Y1 * Z2 * Z2Z2), S2 = mod(Y2 * Z1 * Z1Z1);
  if (U1 === U2) return S1 === S2 ? jDouble(p) : [0n, 1n, 0n];
  const H = mod(U2 - U1), R = mod(S2 - S1);
  const H2 = mod(H * H), H3 = mod(H * H2);
  const X3 = mod(R * R - H3 - 2n * U1 * H2);
  const Y3 = mod(R * (U1 * H2 - X3) - S1 * H3);
  return [X3, Y3, mod(H * Z1 * Z2)];
}
function toAffine([X, Y, Z]) {
  if (Z === 0n) return INF;
  const zi = inv(Z), zi2 = mod(zi * zi);
  return { x: mod(X * zi2), y: mod(Y * zi2 * zi) };
}

export function mul(k, pt = G) {
  k = mod(BigInt(k), N);
  if (k === 0n || pt === INF) return INF;
  let R = [0n, 1n, 0n], Q = [pt.x, pt.y, 1n];
  while (k > 0n) {
    if (k & 1n) R = jAdd(R, Q);
    Q = jDouble(Q);
    k >>= 1n;
  }
  return toAffine(R);
}

/* ---------- key encoding ---------- */
export function pointToBytes(pt, compressed = true) {
  if (compressed) return concat(Uint8Array.of(pt.y & 1n ? 3 : 2), bigToBytes(pt.x));
  return concat(Uint8Array.of(4), bigToBytes(pt.x), bigToBytes(pt.y));
}
export function liftX(x) {
  if (x >= P) throw new Error('x out of range');
  const y2 = mod(x ** 3n + 7n);
  const y = powmod(y2, (P + 1n) / 4n);
  if (mod(y * y) !== y2) throw new Error('x is not on the curve');
  return { x, y: (y & 1n) ? P - y : y }; // BIP 340: the even y
}
export function pointFromBytes(b) {
  if (typeof b === 'string') b = hexToBytes(b);
  if (b.length === 33 && (b[0] === 2 || b[0] === 3)) {
    const pt = liftX(bytesToBig(b.subarray(1)));
    const odd = (pt.y & 1n) === 1n;
    return odd === (b[0] === 3) ? pt : { x: pt.x, y: mod(-pt.y) };
  }
  if (b.length === 65 && b[0] === 4) {
    const pt = { x: bytesToBig(b.subarray(1, 33)), y: bytesToBig(b.subarray(33)) };
    if (!onCurve(pt)) throw new Error('Point is not on the curve');
    return pt;
  }
  throw new Error('Unknown public key format');
}
export const pubFromPriv = (d, compressed = true) => pointToBytes(mul(d), compressed);
export const validPriv = (d) => d > 0n && d < N;

/* ---------- ECDSA ---------- */
// RFC 6979 deterministic nonce
export function rfc6979(d, h) {
  const x = bigToBytes(d), hb = bigToBytes(mod(bytesToBig(h), N));
  let V = new Uint8Array(32).fill(1), K = new Uint8Array(32);
  K = hmacSha256(K, concat(V, Uint8Array.of(0), x, hb)); V = hmacSha256(K, V);
  K = hmacSha256(K, concat(V, Uint8Array.of(1), x, hb)); V = hmacSha256(K, V);
  for (;;) {
    V = hmacSha256(K, V);
    const k = bytesToBig(V);
    if (k > 0n && k < N) return k;
    K = hmacSha256(K, concat(V, Uint8Array.of(0))); V = hmacSha256(K, V);
  }
}

// h: 32-byte message hash. Returns {r, s, k, R} (k and R for teaching).
export function ecdsaSign(d, h, kOverride) {
  const z = mod(bytesToBig(h), N);
  const k = kOverride ?? rfc6979(d, h);
  const R = mul(k);
  const r = mod(R.x, N);
  let s = mod(inv(k, N) * (z + r * d), N);
  let lowS = true;
  if (s > N / 2n) { s = N - s; lowS = false; }
  return { r, s, k, R, z, flippedS: !lowS };
}

export function ecdsaVerify(sig, h, pub) {
  const { r, s } = sig;
  if (!(r > 0n && r < N && s > 0n && s < N)) return { ok: false };
  const Q = pub.x !== undefined ? pub : pointFromBytes(pub);
  const z = mod(bytesToBig(h), N);
  const w = inv(s, N);
  const u1 = mod(z * w, N), u2 = mod(r * w, N);
  const X = toAffine(jAdd(toJ(mul(u1)), toJ(mul(u2, Q))));
  const ok = X !== INF && mod(X.x, N) === r;
  return { ok, z, w, u1, u2, X };
}
const toJ = (p) => (p === INF ? [0n, 1n, 0n] : [p.x, p.y, 1n]);

/* ---------- DER ---------- */
function derInt(n) {
  let b = bigToBytes(n);
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  b = b.subarray(i);
  if (b[0] & 0x80) b = concat(Uint8Array.of(0), b);
  return concat(Uint8Array.of(0x02, b.length), b);
}
export function derEncode({ r, s }) {
  const body = concat(derInt(r), derInt(s));
  return concat(Uint8Array.of(0x30, body.length), body);
}
export function derDecode(b) {
  if (typeof b === 'string') b = hexToBytes(b);
  if (b[0] !== 0x30 || b[1] !== b.length - 2) throw new Error('Bad DER sequence');
  if (b[2] !== 0x02) throw new Error('Bad DER integer (r)');
  const rl = b[3];
  const r = bytesToBig(b.subarray(4, 4 + rl));
  const o = 4 + rl;
  if (b[o] !== 0x02) throw new Error('Bad DER integer (s)');
  const sl = b[o + 1];
  const s = bytesToBig(b.subarray(o + 2, o + 2 + sl));
  if (o + 2 + sl !== b.length) throw new Error('Trailing bytes in DER');
  return { r, s, rLen: rl, sLen: sl };
}

/* ---------- Schnorr (BIP 340) ---------- */
const hasEvenY = (p) => (p.y & 1n) === 0n;
export function xonly(d) { return bigToBytes(mul(d).x); }

export function schnorrSign(d, msg, aux = new Uint8Array(32)) {
  const Pp = mul(d);
  const dd = hasEvenY(Pp) ? d : N - d;
  const t = bigToBytes(dd ^ bytesToBig(taggedHash('BIP0340/aux', aux)));
  const px = bigToBytes(Pp.x);
  const k0 = mod(bytesToBig(taggedHash('BIP0340/nonce', t, px, msg)), N);
  if (k0 === 0n) throw new Error('Bad nonce');
  const R = mul(k0);
  const k = hasEvenY(R) ? k0 : N - k0;
  const rx = bigToBytes(R.x);
  const e = mod(bytesToBig(taggedHash('BIP0340/challenge', rx, px, msg)), N);
  const s = mod(k + e * dd, N);
  return { sig: concat(rx, bigToBytes(s)), e, k, R, s };
}

export function schnorrVerify(pubx, msg, sig) {
  try {
    const Pp = liftX(bytesToBig(pubx));
    const r = bytesToBig(sig.subarray(0, 32)), s = bytesToBig(sig.subarray(32));
    if (r >= P || s >= N) return false;
    const e = mod(bytesToBig(taggedHash('BIP0340/challenge', sig.subarray(0, 32), pubx, msg)), N);
    const R = toAffine(jAdd(toJ(mul(s)), toJ(neg(mul(e, Pp)))));
    return R !== INF && hasEvenY(R) && R.x === r;
  } catch { return false; }
}

export { sha256, bytesToHex };

/* ---------- public key recovery (Ethereum's ecrecover) ---------- */
// A signature (r, s) fits two possible public keys. One extra bit, yParity
// (is R's y odd?), picks the right one, so Ethereum never sends the public key.
export function recoveryBit(sig) {
  return Number(sig.R.y & 1n) ^ (sig.flippedS ? 1 : 0);
}
// Q = r⁻¹ · (s·R − z·G)
export function ecdsaRecover(h, { r, s, yParity }) {
  if (!(r > 0n && r < N && s > 0n && s < N)) throw new Error('r and s must be between 1 and n − 1');
  const even = liftX(r);
  const R = Number(yParity) ? neg(even) : even;
  const z = mod(bytesToBig(h), N), ri = inv(r, N);
  const Q = add(mul(mod(s * ri, N), R), neg(mul(mod(z * ri, N))));
  if (Q === INF) throw new Error('Recovered the point at infinity');
  return Q;
}
