// HD wallets: BIP 32 key derivation and BIP 39 seeds.
import { concat, bigToBytes, bytesToBig, uintLE, hexToBytes, bytesToBin } from './bytes.js?v=99d03820';
import { hmacSha512, hash160, sha256, pbkdf2Sha512 } from './hash.js?v=99d03820';
import { N, mul, add, pointFromBytes, pointToBytes, pubFromPriv } from './secp256k1.js?v=99d03820';
import { base58CheckEncode } from './base58.js?v=99d03820';

export const HARD = 0x80000000;

export function masterFromSeed(seed) {
  if (typeof seed === 'string') seed = hexToBytes(seed);
  const I = hmacSha512('Bitcoin seed', seed);
  const k = bytesToBig(I.subarray(0, 32));
  if (k === 0n || k >= N) throw new Error('Invalid master key (astronomically unlikely)');
  return node(k, I.slice(32), 0, 0, new Uint8Array(4));
}

function node(k, chain, depth, index, parentFp, pub) {
  const publicKey = pub || pubFromPriv(k);
  return { key: k, publicKey, chainCode: chain, depth, index, parentFingerprint: parentFp, fingerprint: hash160(publicKey).subarray(0, 4) };
}

// Child key derivation. Works for private nodes (key set) and public nodes (key null, normal index only)
export function deriveChild(parent, index) {
  const hardened = index >= HARD;
  let data;
  if (hardened) {
    if (parent.key == null) throw new Error('Cannot derive a hardened child from a public key');
    data = concat(Uint8Array.of(0), bigToBytes(parent.key), uintLE(index, 4).reverse());
  } else data = concat(parent.publicKey, uintLE(index, 4).reverse());
  const I = hmacSha512(parent.chainCode, data);
  const IL = bytesToBig(I.subarray(0, 32));
  if (IL >= N) throw new Error('Invalid child, try the next index');
  if (parent.key != null) {
    const k = (IL + parent.key) % N;
    return { ...node(k, I.slice(32), parent.depth + 1, index, parent.fingerprint), IL: I.slice(0, 32) };
  }
  const pt = add(mul(IL), pointFromBytes(parent.publicKey));
  const pub = pointToBytes(pt, true);
  return { ...node(null, I.slice(32), parent.depth + 1, index, parent.fingerprint, pub), IL: I.slice(0, 32) };
}

export function parsePath(path) {
  const parts = path.trim().replace(/^m\/?/, '').split('/').filter(Boolean);
  return parts.map((p) => {
    const h = /['hH]$/.test(p);
    const n = parseInt(p, 10);
    if (Number.isNaN(n) || n < 0 || n >= HARD) throw new Error(`Bad path part "${p}"`);
    return h ? n + HARD : n;
  });
}
export function derivePath(master, path) {
  const chain = [master];
  for (const i of parsePath(path)) chain.push(deriveChild(chain[chain.length - 1], i));
  return chain;
}
export const neuter = (n) => ({ ...n, key: null });

export const VERSIONS = { xprv: 0x0488ade4, xpub: 0x0488b21e };
export function serialize(n, pub = n.key == null) {
  const ver = pub ? VERSIONS.xpub : VERSIONS.xprv;
  const keyData = pub ? n.publicKey : concat(Uint8Array.of(0), bigToBytes(n.key));
  return base58CheckEncode(concat(uintLE(ver, 4).reverse(), Uint8Array.of(n.depth), n.parentFingerprint, uintLE(n.index, 4).reverse(), n.chainCode, keyData));
}
export const indexLabel = (i) => (i >= HARD ? `${i - HARD}'` : String(i));

/* ---------- BIP 39 ---------- */
// Wordlist is loaded on demand from /data/bip39-english.txt (2048 words).
let WORDS = null;
export async function loadWordlist(url = 'data/bip39-english.txt') {
  if (WORDS) return WORDS;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Wordlist not found');
  WORDS = (await res.text()).trim().split(/\s+/);
  if (WORDS.length !== 2048) throw new Error('Wordlist must have 2048 words');
  return WORDS;
}
export const setWordlist = (w) => { WORDS = w; };

// Returns the steps so the UI can show them: entropy bits, checksum bits, 11-bit groups
export function entropyToMnemonic(entropy) {
  const ENT = entropy.length * 8;
  const CS = ENT / 32;
  const bits = bytesToBin(entropy) + bytesToBin(sha256(entropy)).slice(0, CS);
  const groups = bits.match(/.{11}/g);
  const indexes = groups.map((g) => parseInt(g, 2));
  return { ENT, CS, entropyBits: bits.slice(0, ENT), checksumBits: bits.slice(ENT), groups, indexes, words: WORDS ? indexes.map((i) => WORDS[i]) : null };
}
export function mnemonicToEntropy(words) {
  if (!WORDS) throw new Error('Wordlist not loaded');
  const list = words.trim().toLowerCase().split(/\s+/);
  if (![12, 15, 18, 21, 24].includes(list.length)) throw new Error('Use 12, 15, 18, 21 or 24 words');
  const bits = list.map((w) => {
    const i = WORDS.indexOf(w);
    if (i < 0) throw new Error(`"${w}" is not in the BIP 39 word list`);
    return i.toString(2).padStart(11, '0');
  }).join('');
  const CS = list.length / 3, ENT = bits.length - CS;
  const entropy = Uint8Array.from(bits.slice(0, ENT).match(/.{8}/g).map((b) => parseInt(b, 2)));
  const valid = bytesToBin(sha256(entropy)).slice(0, CS) === bits.slice(ENT);
  return { entropy, valid };
}
export const mnemonicToSeed = (mnemonic, passphrase = '') =>
  pbkdf2Sha512(mnemonic.normalize('NFKD'), ('mnemonic' + passphrase).normalize('NFKD'), 2048, 64);
