// Extra glossary terms for this chapter (same shape as js/glossary.js). Core terms live in js/glossary.js.
export default {
  'branch node': { t: 'Branch node', d: 'A trie node with 16 slots, one per next hex digit, plus a value slot.', l: 'trie' },
  'extension node': { t: 'Extension node', d: 'A trie node that stores a stretch of hex digits shared by every key below it.', l: 'trie' },
  'leaf node': { t: 'Leaf node', d: 'A trie node that holds the rest of one key and its value.', l: 'trie' },
  'hex-prefix': { t: 'Hex-prefix encoding', d: 'Packs a node’s hex digits into bytes; the first digit says leaf or extension, odd or even length.', l: 'trie' },
  prevrandao: { t: 'prevRandao', d: 'The beacon chain’s random value for a block, stored in the header field still named mixHash.', l: 'block-header' },
  'sync committee': { t: 'Sync committee', d: '512 validators, re-drawn about every 27 hours, who sign each new header for light clients.', l: 'state-proofs' },
  'versioned hash': { t: 'Versioned hash', d: 'The 32 bytes that stand for a blob in a transaction: 0x01, then the SHA-256 of its KZG commitment without the first byte.', l: 'blobs' },
  'kzg commitment': { t: 'KZG commitment', d: 'A 48-byte fingerprint of a blob that lets small pieces of it be checked.', l: 'blobs' },
};
