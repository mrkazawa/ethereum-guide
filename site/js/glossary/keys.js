// Extra glossary terms for this chapter (same shape as js/glossary.js). Core terms live in js/glossary.js.
export default {
  entropy: { t: 'Entropy', d: 'Randomness, counted in bits. A 12-word seed phrase carries 128 bits of it.', l: 'hd-wallets' },
  'chain code': { t: 'Chain code', d: '32 extra bytes kept next to each key of an HD wallet. Deriving a child needs both.', l: 'hd-wallets' },
  hardened: { t: 'Hardened derivation', d: 'A step in a derivation path (marked ′) that needs the parent’s private key.', l: 'hd-wallets' },
  passphrase: { t: 'Passphrase', d: 'Optional extra text mixed into a seed phrase. A different passphrase gives a different set of accounts.', l: 'hd-wallets' },
  personal_sign: { t: 'personal_sign', d: 'Signing a text message. The wallet adds a fixed prefix so the signed bytes can never be a transaction.', l: 'signing-messages' },
  'domain separator': { t: 'Domain separator', d: 'The hash of an app’s name, version, chain ID and contract, mixed into every EIP-712 signature.', l: 'signing-messages' },
  permit: { t: 'Permit', d: 'A signed EIP-712 message that approves a spender for your tokens. Someone else puts it on chain.', l: 'signing-messages' },
  'delegation designator': { t: 'Delegation designator', d: 'The 23 bytes 0xef0100 + address stored as the code of a key account that borrows a contract’s code (EIP-7702).', l: 'account-state' },
};
