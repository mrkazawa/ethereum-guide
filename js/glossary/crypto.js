// Extra glossary terms for this chapter (same shape as js/glossary.js). Core terms live in js/glossary.js.
export default {
  'utf-8': { t: 'UTF-8', d: 'The usual way to turn text into bytes: plain letters take 1 byte, other symbols 2 to 4.', l: 'hex' },
  'sha-256': { t: 'SHA-256', d: 'An older 32-byte hash function with a different design. Bitcoin uses it; Ethereum uses it in a few places.', l: 'keccak' },
  lane: { t: 'Lane', d: 'One of the 25 64-bit words that make up Keccak’s state.', l: 'keccak-inside' },
  rate: { t: 'Rate', d: 'The part of Keccak’s state that takes input and gives output: 136 bytes in Keccak-256.', l: 'keccak-inside' },
  capacity: { t: 'Capacity', d: 'The part of Keccak’s state that input and output never touch directly: 64 bytes in Keccak-256.', l: 'keccak-inside' },
  'discrete logarithm': { t: 'Discrete logarithm problem', d: 'Finding k from the point k·G. No known method is fast enough on secp256k1.', l: 'elliptic-curves' },
  'bls12-381': { t: 'BLS12-381', d: 'The elliptic curve validators sign with. Its signatures can be added together into one.', l: 'validators' },
  'low-s': { t: 'Low-s rule', d: 'A transaction signature is valid only if s is in the lower half of its range (EIP-2), so it has one form.', l: 'signatures' },
};
