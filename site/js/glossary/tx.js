// Extra glossary terms for this chapter (same shape as js/glossary.js). Core terms live in js/glossary.js.
export default {
  'transaction hash': { t: 'Transaction hash', d: 'Keccak-256 of the signed transaction’s bytes. It is the transaction’s id.', l: 'tx-anatomy' },
  'eip-155': { t: 'EIP-155', d: 'The 2016 rule that put the chain ID inside the signed bytes, so a signature works on one chain only.', l: 'tx-signing' },
  'eip-2718': { t: 'EIP-2718', d: 'The rule that a transaction may start with a type byte, so new formats can be added.', l: 'tx-types' },
  'calldata floor': { t: 'Calldata floor (EIP-7623)', d: 'A transaction pays at least 21,000 gas plus 10 per data token: a zero byte is 1 token, any other byte 4.', l: 'gas' },
  searcher: { t: 'Searcher', d: 'Someone who watches pending transactions and sends builders ordered bundles that earn MEV.', l: 'mempool-mev' },
  relay: { t: 'Relay', d: 'A go-between that shows the proposer each builder’s header and bid, and releases the block after it is signed.', l: 'mempool-mev' },
  'mev-boost': { t: 'MEV-Boost', d: 'The market, outside the protocol, in which builders bid for the right to fill a proposer’s block.', l: 'mempool-mev' },
  liquidation: { t: 'Liquidation', d: 'Closing a loan whose collateral fell too low. Whoever does it first earns a bonus.', l: 'mempool-mev' },
};
