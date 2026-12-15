// Merkle Patricia trie: the structure behind stateRoot, transactionsRoot and receiptsRoot.
// Three node kinds:
//   leaf      [ path, value ]            the rest of one key
//   extension [ path, child ]            a shared stretch of several keys
//   branch    [ 16 children, value ]     one slot per next nibble (hex digit)
// A child is referenced by keccak256(rlp(node)), or embedded as is when its RLP is under 32 bytes.
import { hexToBytes, bytesToHex, concat, equal } from './bytes.js?v=99d03820';
import { keccak256 } from './keccak.js?v=99d03820';
import * as rlp from './rlp.js?v=99d03820';

export const EMPTY_ROOT = keccak256(rlp.encode(new Uint8Array(0)));
export const toNibbles = (b) => Array.from(b).flatMap((x) => [x >> 4, x & 15]);

// Hex-prefix: pack nibbles into bytes, with a flag nibble (2 = leaf, 1 = odd length).
export function hexPrefix(nibbles, leaf) {
  const odd = nibbles.length % 2, flag = (leaf ? 2 : 0) + odd;
  const n = odd ? [flag, ...nibbles] : [flag, 0, ...nibbles];
  const out = new Uint8Array(n.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = (n[2 * i] << 4) | n[2 * i + 1];
  return out;
}
export function hexPrefixDecode(b) {
  const n = toNibbles(b), flag = n[0];
  return { leaf: flag >= 2, nibbles: n.slice(flag & 1 ? 1 : 2) };
}

const common = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };

// Build the node tree for a set of [nibbles, valueBytes] entries (all keys distinct).
function build(entries) {
  if (!entries.length) return null;
  if (entries.length === 1) return { type: 'leaf', path: entries[0][0], value: entries[0][1] };
  let pre = entries[0][0].length;
  for (const [k] of entries) pre = Math.min(pre, common(k, entries[0][0]));
  if (pre > 0) return { type: 'extension', path: entries[0][0].slice(0, pre), child: build(entries.map(([k, v]) => [k.slice(pre), v])) };
  const node = { type: 'branch', children: Array(16).fill(null), value: null };
  for (let i = 0; i < 16; i++) node.children[i] = build(entries.filter(([k]) => k[0] === i).map(([k, v]) => [k.slice(1), v]));
  const here = entries.find(([k]) => k.length === 0);
  if (here) node.value = here[1];
  return node;
}

// Fill in node.rlp (encoded bytes), node.hash and node.ref (what the parent stores).
function seal(node) {
  if (!node) return new Uint8Array(0);
  let item;
  if (node.type === 'leaf') item = [hexPrefix(node.path, true), node.value];
  else if (node.type === 'extension') item = [hexPrefix(node.path, false), seal(node.child)];
  else item = [...node.children.map(seal), node.value || new Uint8Array(0)];
  node.rlp = rlp.encode(item);
  node.hash = keccak256(node.rlp);
  node.embedded = node.rlp.length < 32;
  node.ref = node.embedded ? item : node.hash;
  return node.ref;
}

const asBytes = (x) => (typeof x === 'string' ? hexToBytes(x) : x);

export class Trie {
  // secure = true hashes every key with keccak256 first, as the state and storage tries do.
  constructor({ secure = false } = {}) { this.secure = secure; this.map = new Map(); this.root = null; }
  key(k) { k = asBytes(k); return this.secure ? keccak256(k) : k; }
  put(k, v) { v = asBytes(v); const kk = bytesToHex(this.key(k)); if (v.length) this.map.set(kk, v); else this.map.delete(kk); this.root = undefined; return this; }
  get(k) { return this.map.get(bytesToHex(this.key(k))) || null; }
  del(k) { return this.put(k, new Uint8Array(0)); }
  // the sealed node tree (null when empty)
  get tree() {
    if (this.root === undefined || (this.root === null && this.map.size)) {
      this.root = build([...this.map].map(([k, v]) => [toNibbles(hexToBytes(k)), v]));
      seal(this.root);
    }
    return this.root;
  }
  get rootHash() { return this.tree ? this.tree.hash : EMPTY_ROOT; }
  // Nodes on the way from the root to the key, as RLP bytes (embedded nodes travel inside their parent).
  prove(k) {
    const out = []; let node = this.tree, path = toNibbles(this.key(k));
    while (node) {
      if (!node.embedded || node === this.tree) out.push(node.rlp);
      if (node.type === 'leaf') break;
      if (node.type === 'extension') { if (common(node.path, path) < node.path.length) break; path = path.slice(node.path.length); node = node.child; }
      else { if (!path.length) break; node = node.children[path[0]]; path = path.slice(1); }
    }
    return out;
  }
}

// Walk a proof from the root hash down. Returns the value, or null if the proof shows the key is absent.
// Throws when a node does not match the hash its parent promised.
export function verifyProof(rootHash, key, proof, { secure = false } = {}) {
  rootHash = asBytes(rootHash); key = asBytes(key);
  let path = toNibbles(secure ? keccak256(key) : key), want = rootHash, i = 0, node = null;
  for (;;) {
    if (!node) {
      if (i >= proof.length) { if (equal(want, EMPTY_ROOT) || !want.length) return null; throw new Error('Proof ends before the key is reached'); }
      const raw = asBytes(proof[i++]);
      if (!equal(keccak256(raw), want)) throw new Error(`Proof node ${i} does not hash to what its parent points at`);
      node = rlp.decode(raw);
    }
    let next;
    if (node.length === 17) {
      if (!path.length) return node[16].length ? node[16] : null;
      next = node[path[0]]; path = path.slice(1);
    } else if (node.length === 2) {
      const { leaf, nibbles } = hexPrefixDecode(node[0]);
      if (leaf) return nibbles.length === path.length && common(nibbles, path) === path.length ? node[1] : null;
      if (common(nibbles, path) < nibbles.length) return null;
      path = path.slice(nibbles.length); next = node[1];
    } else throw new Error('Not a trie node');
    if (Array.isArray(next)) node = next; // embedded child
    else if (!next.length) return null; // empty slot: key is not in the trie
    else { want = next; node = null; }
  }
}

// Root of an ordered list (transactions, receipts, withdrawals): key = rlp(index).
export function listRoot(items) {
  const t = new Trie();
  items.forEach((v, i) => t.put(rlp.encode(BigInt(i)), v));
  return t.rootHash;
}

// An account as stored in the state trie.
export const EMPTY_CODE_HASH = keccak256(new Uint8Array(0));
export const encodeAccount = ({ nonce = 0n, balance = 0n, storageRoot = EMPTY_ROOT, codeHash = EMPTY_CODE_HASH }) =>
  rlp.encode([BigInt(nonce), BigInt(balance), asBytes(storageRoot), asBytes(codeHash)]);
export { concat };
