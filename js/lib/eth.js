// Ethereum basics built on Keccak, RLP and secp256k1:
// addresses, units, transactions (types 0-4), contract addresses, block headers.
import { concat, hexToBytes, bytesToHex, bigToBytes, bytesToBig, utf8 } from './bytes.js?v=99d03820';
import { keccak256 } from './keccak.js?v=99d03820';
import * as rlp from './rlp.js?v=99d03820';
import { mul, pointFromBytes, ecdsaSign, ecdsaRecover, recoveryBit } from './secp256k1.js?v=99d03820';

export const hex0x = (b) => '0x' + bytesToHex(b);

/* ---------------- addresses ---------------- */
// Address = last 20 bytes of keccak256(x ‖ y), the 64-byte public key without the 0x04 prefix.
export function addressFromPub(pub) {
  const pt = pub.x !== undefined ? pub : pointFromBytes(pub);
  return hex0x(keccak256(concat(bigToBytes(pt.x), bigToBytes(pt.y))).subarray(12));
}
export const addressFromPriv = (d) => addressFromPub(mul(BigInt(d)));
export const isAddress = (s) => /^0x[0-9a-fA-F]{40}$/.test(s);

// EIP-55: a hex letter is upper case when the matching hex digit of
// keccak256(lowercase address text) is 8 or more.
export function toChecksum(addr) {
  const a = addr.replace(/^0x/i, '').toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(a)) throw new Error('An address is 40 hex characters');
  const hash = bytesToHex(keccak256(utf8(a)));
  return '0x' + [...a].map((c, i) => (parseInt(hash[i], 16) >= 8 ? c.toUpperCase() : c)).join('');
}
// 'ok' | 'bad' (mixed case that fails) | 'none' (all one case: no checksum to check)
export function checksumState(addr) {
  if (!isAddress(addr)) return 'bad';
  const a = addr.slice(2);
  if (a === a.toLowerCase() || a === a.toUpperCase()) return 'none';
  return toChecksum(addr) === addr ? 'ok' : 'bad';
}

/* ---------------- units ---------------- */
export const GWEI = 10n ** 9n, ETHER = 10n ** 18n;
export function parseUnits(s, decimals = 18) {
  s = String(s).trim().replace(/[,_\s]/g, '');
  if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') throw new Error('Not a number');
  const [i, f = ''] = s.split('.');
  if (f.length > decimals) throw new Error(`At most ${decimals} decimal places`);
  return BigInt(i || '0') * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0');
}
export function formatUnits(v, decimals = 18) {
  v = BigInt(v);
  const neg = v < 0n; if (neg) v = -v;
  const base = 10n ** BigInt(decimals);
  const f = (v % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return (neg ? '-' : '') + (v / base).toString() + (f ? '.' + f : '');
}

/* ---------------- transactions ---------------- */
export const TX_TYPES = {
  0: { name: 'Legacy', fields: ['nonce', 'gasPrice', 'gasLimit', 'to', 'value', 'data'] },
  1: { name: 'Access list (EIP-2930)', fields: ['chainId', 'nonce', 'gasPrice', 'gasLimit', 'to', 'value', 'data', 'accessList'] },
  2: { name: 'Fee market (EIP-1559)', fields: ['chainId', 'nonce', 'maxPriorityFeePerGas', 'maxFeePerGas', 'gasLimit', 'to', 'value', 'data', 'accessList'] },
  3: { name: 'Blob (EIP-4844)', fields: ['chainId', 'nonce', 'maxPriorityFeePerGas', 'maxFeePerGas', 'gasLimit', 'to', 'value', 'data', 'accessList', 'maxFeePerBlobGas', 'blobVersionedHashes'] },
  4: { name: 'Set code (EIP-7702)', fields: ['chainId', 'nonce', 'maxPriorityFeePerGas', 'maxFeePerGas', 'gasLimit', 'to', 'value', 'data', 'accessList', 'authorizationList'] },
};
const INT = new Set(['chainId', 'nonce', 'gasPrice', 'gasLimit', 'value', 'maxPriorityFeePerGas', 'maxFeePerGas', 'maxFeePerBlobGas', 'yParity', 'v', 'r', 's']);

const toRlp = (tx, k) => {
  const v = tx[k];
  if (INT.has(k)) return rlp.intToBytes(v ?? 0n);
  if (k === 'to') return v ? hexToBytes(v) : new Uint8Array(0);
  if (k === 'data') return hexToBytes(v || '0x');
  if (k === 'accessList') return (v || []).map((a) => [hexToBytes(a.address), a.storageKeys.map((s) => hexToBytes(s))]);
  if (k === 'blobVersionedHashes') return (v || []).map((x) => hexToBytes(x));
  if (k === 'authorizationList') return (v || []).map((a) => [a.chainId, hexToBytes(a.address), a.nonce, a.yParity, a.r, a.s].map((x) => rlp.toItem(x)));
  throw new Error('Unknown field ' + k);
};
const fromRlp = (k, x) => {
  if (INT.has(k)) return rlp.bytesToInt(x);
  if (k === 'to') return x.length ? hex0x(x) : null;
  if (k === 'data') return hex0x(x);
  if (k === 'accessList') return x.map(([a, keys]) => ({ address: hex0x(a), storageKeys: keys.map(hex0x) }));
  if (k === 'blobVersionedHashes') return x.map(hex0x);
  if (k === 'authorizationList') return x.map(([c, a, n, y, r, s]) => ({ chainId: rlp.bytesToInt(c), address: hex0x(a), nonce: rlp.bytesToInt(n), yParity: rlp.bytesToInt(y), r: rlp.bytesToInt(r), s: rlp.bytesToInt(s) }));
};

// Names of the RLP list items of a signed transaction, in order.
export const signedFields = (type) => [...TX_TYPES[type].fields, type === 0 ? 'v' : 'yParity', 'r', 's'];

// forSigning: the bytes that get hashed and signed (no signature inside).
export function encodeTx(tx, { forSigning = false } = {}) {
  const type = Number(tx.type || 0);
  const items = TX_TYPES[type].fields.map((k) => toRlp(tx, k));
  if (type === 0) {
    if (!forSigning) items.push(...['v', 'r', 's'].map((k) => toRlp(tx, k)));
    else if (tx.chainId != null) items.push(rlp.intToBytes(tx.chainId), new Uint8Array(0), new Uint8Array(0)); // EIP-155
    return rlp.encode(items);
  }
  if (!forSigning) items.push(...['yParity', 'r', 's'].map((k) => toRlp(tx, k)));
  return concat(Uint8Array.of(type), rlp.encode(items));
}

export function decodeTx(bytes) {
  if (typeof bytes === 'string') bytes = hexToBytes(bytes);
  if (!bytes.length) throw new Error('Empty transaction');
  const type = bytes[0] >= 0xc0 ? 0 : bytes[0];
  if (!TX_TYPES[type]) throw new Error(`Unknown transaction type 0x${bytes[0].toString(16)}`);
  const list = rlp.decode(type === 0 ? bytes : bytes.subarray(1));
  const names = signedFields(type);
  if (!Array.isArray(list) || list.length !== names.length) throw new Error(`A type ${type} transaction has ${names.length} fields, found ${Array.isArray(list) ? list.length : 0}`);
  const tx = { type };
  names.forEach((k, i) => { tx[k] = fromRlp(k, list[i]); });
  if (type === 0) {
    if (tx.v >= 35n) { tx.chainId = (tx.v - 35n) / 2n; tx.yParity = (tx.v - 35n) % 2n; }
    else { tx.chainId = null; tx.yParity = tx.v - 27n; }
  }
  return tx;
}

// Where each field sits in the raw bytes (for colour-coded hex views).
export function txSpans(bytes) {
  if (typeof bytes === 'string') bytes = hexToBytes(bytes);
  const type = bytes[0] >= 0xc0 ? 0 : bytes[0];
  const off = type === 0 ? 0 : 1;
  const node = rlp.decodeNode(bytes, off);
  const spans = [];
  if (off) spans.push({ key: 'type', start: 0, end: 1 });
  spans.push({ key: 'list', start: node.start, end: node.dataStart });
  signedFields(type).forEach((k, i) => { const n = node.items[i]; if (n) spans.push({ key: k, start: n.start, end: n.end, node: n }); });
  return spans;
}

export const signingHash = (tx) => keccak256(encodeTx(tx, { forSigning: true }));
export const txHash = (tx) => hex0x(keccak256(tx instanceof Uint8Array ? tx : encodeTx(tx)));

export function signTx(tx, priv) {
  const sig = ecdsaSign(BigInt(priv), signingHash(tx));
  const yParity = BigInt(recoveryBit(sig));
  const out = { ...tx, yParity, r: sig.r, s: sig.s };
  if (!Number(tx.type || 0)) out.v = tx.chainId != null ? 35n + 2n * BigInt(tx.chainId) + yParity : 27n + yParity;
  return out;
}
// The sender is not a field of the transaction: it is recovered from the signature.
export const txSender = (tx) => addressFromPub(ecdsaRecover(signingHash(tx), tx));

// A transaction object as JSON-RPC returns it (hex quantities) -> our shape (BigInt).
export function txFromRpc(j) {
  const n = (x) => (x == null ? undefined : BigInt(x));
  const tx = { type: Number(j.type || 0), nonce: n(j.nonce), gasLimit: n(j.gas), to: j.to || null, value: n(j.value), data: j.input, r: n(j.r), s: n(j.s) };
  if (j.chainId != null) tx.chainId = n(j.chainId);
  if (tx.type < 2) tx.gasPrice = n(j.gasPrice); else { tx.maxPriorityFeePerGas = n(j.maxPriorityFeePerGas); tx.maxFeePerGas = n(j.maxFeePerGas); }
  if (tx.type === 0) { tx.v = n(j.v); if (tx.v < 35n) tx.chainId = null; tx.yParity = tx.v >= 35n ? (tx.v - 35n) % 2n : tx.v - 27n; }
  else { tx.yParity = n(j.yParity ?? j.v); tx.accessList = j.accessList || []; }
  if (tx.type === 3) { tx.maxFeePerBlobGas = n(j.maxFeePerBlobGas); tx.blobVersionedHashes = j.blobVersionedHashes; }
  if (tx.type === 4) tx.authorizationList = (j.authorizationList || []).map((a) => ({ chainId: n(a.chainId), address: a.address, nonce: n(a.nonce), yParity: n(a.yParity), r: n(a.r), s: n(a.s) }));
  return tx;
}

/* ---------------- signed messages ---------------- */
// personal_sign: the prefix makes sure a signed message can never be a valid transaction.
export function personalHash(msg) {
  if (typeof msg === 'string') msg = utf8(msg);
  return keccak256(concat(utf8('\x19Ethereum Signed Message:\n' + msg.length), msg));
}
export function signHash(hash, priv) {
  const sig = ecdsaSign(BigInt(priv), hash);
  return { r: sig.r, s: sig.s, yParity: BigInt(recoveryBit(sig)) };
}
export const recoverAddress = (hash, sig) => addressFromPub(ecdsaRecover(hash, sig));
// 65-byte wallet format: r ‖ s ‖ v, v = 27 + yParity
export const sigToBytes = (sig) => concat(bigToBytes(sig.r), bigToBytes(sig.s), Uint8Array.of(27 + Number(sig.yParity)));
export function sigFromBytes(b) {
  if (typeof b === 'string') b = hexToBytes(b);
  if (b.length !== 65) throw new Error('A signature is 65 bytes: r, s, v');
  return { r: bytesToBig(b.subarray(0, 32)), s: bytesToBig(b.subarray(32, 64)), yParity: BigInt(b[64] >= 27 ? b[64] - 27 : b[64]) };
}

/* ---------------- contract addresses ---------------- */
export const createAddress = (sender, nonce) => hex0x(keccak256(rlp.encode([hexToBytes(sender), BigInt(nonce)])).subarray(12));
export function create2Address(sender, salt, initCode) {
  const code = typeof initCode === 'string' ? hexToBytes(initCode) : initCode;
  return hex0x(keccak256(concat(Uint8Array.of(0xff), hexToBytes(sender), bigToBytes(BigInt(salt)), keccak256(code))).subarray(12));
}

/* ---------------- block headers ---------------- */
// [name, kind, fork that added it]; kind: h = fixed bytes, n = integer
export const HEADER_FIELDS = [
  ['parentHash', 'h'], ['sha3Uncles', 'h'], ['miner', 'h'], ['stateRoot', 'h'], ['transactionsRoot', 'h'], ['receiptsRoot', 'h'],
  ['logsBloom', 'h'], ['difficulty', 'n'], ['number', 'n'], ['gasLimit', 'n'], ['gasUsed', 'n'], ['timestamp', 'n'],
  ['extraData', 'h'], ['mixHash', 'h'], ['nonce', 'h'],
  ['baseFeePerGas', 'n', 'London'], ['withdrawalsRoot', 'h', 'Shanghai'],
  ['blobGasUsed', 'n', 'Cancun'], ['excessBlobGas', 'n', 'Cancun'], ['parentBeaconBlockRoot', 'h', 'Cancun'],
  ['requestsHash', 'h', 'Prague'],
];
// Header as JSON-RPC returns it -> RLP bytes. Fields of later forks are left out when absent.
export function encodeHeader(j) {
  const items = [];
  for (const [k, kind] of HEADER_FIELDS) {
    if (j[k] == null) break;
    items.push(kind === 'n' ? rlp.intToBytes(BigInt(j[k])) : hexToBytes(j[k]));
  }
  return rlp.encode(items);
}
export const blockHash = (j) => hex0x(keccak256(j instanceof Uint8Array ? j : encodeHeader(j)));

export { keccak256 };
