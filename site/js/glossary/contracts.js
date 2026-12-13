// Extra glossary terms for this chapter (same shape as js/glossary.js). Core terms live in js/glossary.js.
export default {
  'erc-721': { t: 'ERC-721', d: 'The standard interface for NFTs: the contract’s table maps each token id to its owner.', l: 'tokens' },
  decimals: { t: 'Decimals', d: 'How many digits of a token’s stored integer amount are shown after the decimal point.', l: 'tokens' },
  'price impact': { t: 'Price impact', d: 'How much worse than the pool’s current price a trade gets, because the trade itself moves the price.', l: 'amm' },
  arbitrage: { t: 'Arbitrage', d: 'Buying where an asset is cheap and selling where it is expensive, which pulls the two prices together.', l: 'amm' },
  'transient storage': { t: 'Transient storage', d: 'Contract storage that is erased at the end of every transaction, cheap to use for locks (2024).', l: 'reentrancy' },
  implementation: { t: 'Implementation', d: 'The contract that holds the logic a proxy runs with DELEGATECALL.', l: 'proxies' },
  bundler: { t: 'Bundler', d: 'A service that packs UserOperations into one transaction to the EntryPoint contract and is repaid for the gas.', l: 'smart-accounts' },
  paymaster: { t: 'Paymaster', d: 'An ERC-4337 contract that agrees to pay the gas for a user’s operation.', l: 'smart-accounts' },
};
