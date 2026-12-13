// Course map. Order here = order on the site.
export const CHAPTERS = [
  {
    id: 'basics', n: 1, title: 'The Big Picture', blurb: 'How Ethereum works, without any math.',
    lessons: [
      { id: 'what-is-ethereum', title: 'What is Ethereum?', summary: 'One computer that thousands of machines agree on.', min: 3 },
      { id: 'accounts-basics', title: 'Accounts & ether', summary: 'Balances, not coins.', min: 4 },
      { id: 'transactions-basics', title: 'Transactions & gas', summary: 'A signed order, paid for by the step.', min: 4 },
      { id: 'contracts-basics', title: 'Smart contracts', summary: 'Programs that hold money and follow their code.', min: 4 },
      { id: 'blocks-basics', title: 'Blocks & the chain', summary: 'A new page of state every 12 seconds.', min: 4 },
      { id: 'pos-basics', title: 'Proof of stake', summary: 'Validators vote with their deposit at risk.', min: 5 },
    ],
  },
  {
    id: 'crypto', n: 2, title: 'Crypto Toolkit', blurb: 'The building blocks: bytes, Keccak, curves, signatures, RLP.',
    lessons: [
      { id: 'hex', title: 'Bytes, hex & wei', summary: 'How Ethereum writes numbers.', min: 4 },
      { id: 'keccak', title: 'Keccak-256', summary: 'The hash behind every address and id.', min: 4 },
      { id: 'keccak-inside', title: 'Inside Keccak', summary: 'Watch the sponge absorb and squeeze.', min: 6, deep: true },
      { id: 'elliptic-curves', title: 'Elliptic curves', summary: 'Easy one way, impossible back.', min: 6 },
      { id: 'signatures', title: 'Signatures & recovery', summary: 'Sign with a key, recover the signer.', min: 5 },
      { id: 'rlp', title: 'RLP encoding', summary: 'How nested data becomes bytes.', min: 5 },
    ],
  },
  {
    id: 'keys', n: 3, title: 'Accounts & Keys', blurb: 'From a random number to a 0x address.',
    lessons: [
      { id: 'keys-address', title: 'Keys & addresses', summary: 'Private key → public key → last 20 bytes.', min: 5 },
      { id: 'checksum', title: 'Checksum addresses', summary: 'Capital letters that catch typos.', min: 4 },
      { id: 'hd-wallets', title: 'Seed phrases & HD wallets', summary: '12 words → unlimited accounts.', min: 6 },
      { id: 'account-state', title: 'Inside an account', summary: 'Nonce, balance, storage root, code hash.', min: 5 },
      { id: 'signing-messages', title: 'Signing messages', summary: 'Log in and approve without a transaction.', min: 5 },
    ],
  },
  {
    id: 'tx', n: 4, title: 'Transactions & Gas', blurb: 'Every byte of a real transaction, and what it costs.',
    lessons: [
      { id: 'tx-anatomy', title: 'Anatomy of a transaction', summary: 'Decode real bytes from mainnet.', min: 6 },
      { id: 'tx-signing', title: 'Signing a transaction', summary: 'Hash, sign, recover the sender.', min: 6 },
      { id: 'gas', title: 'Gas', summary: 'Every byte and every step has a price.', min: 5 },
      { id: 'fee-market', title: 'The fee market', summary: 'Base fee, tip and burn (EIP-1559).', min: 6 },
      { id: 'tx-types', title: 'Transaction types', summary: 'Legacy, access lists, 1559, blobs, set code.', min: 5 },
      { id: 'mempool-mev', title: 'Mempool, builders & MEV', summary: 'Who orders the block, and why it pays.', min: 6 },
    ],
  },
  {
    id: 'evm', n: 5, title: 'The EVM', blurb: 'The machine that runs every contract.',
    lessons: [
      { id: 'evm', title: 'The EVM', summary: 'Step through bytecode, one opcode at a time.', min: 7 },
      { id: 'storage', title: 'Storage', summary: 'Slots, packing and mappings.', min: 6 },
      { id: 'abi', title: 'ABI & function selectors', summary: 'How calldata picks a function.', min: 6 },
      { id: 'deploy', title: 'Deploying a contract', summary: 'Init code, CREATE and CREATE2.', min: 5 },
      { id: 'calls', title: 'Calls between contracts', summary: 'CALL, STATICCALL, DELEGATECALL, revert.', min: 6 },
      { id: 'events', title: 'Events & logs', summary: 'Topics, data and the bloom filter.', min: 5 },
    ],
  },
  {
    id: 'contracts', n: 6, title: 'Contracts in Practice', blurb: 'Tokens, exchanges, attacks and smart accounts.',
    lessons: [
      { id: 'tokens', title: 'Tokens: ERC-20 & NFTs', summary: 'A balance table inside a contract.', min: 6 },
      { id: 'amm', title: 'How a DEX works', summary: 'x · y = k sets the price.', min: 6 },
      { id: 'reentrancy', title: 'Reentrancy', summary: 'The bug that drained The DAO.', min: 6 },
      { id: 'proxies', title: 'Upgradeable contracts', summary: 'A proxy borrows another contract’s code.', min: 5 },
      { id: 'smart-accounts', title: 'Smart accounts', summary: 'ERC-4337 and EIP-7702.', min: 6 },
    ],
  },
  {
    id: 'blocks', n: 7, title: 'Blocks & State', blurb: 'Headers, tries and proofs.',
    lessons: [
      { id: 'block-header', title: 'The block header', summary: 'The fields that seal a block.', min: 5 },
      { id: 'trie', title: 'Merkle Patricia tries', summary: 'One root hash for every account.', min: 7, deep: true },
      { id: 'state-proofs', title: 'State proofs & light clients', summary: 'Prove a balance with a few nodes.', min: 5 },
    ],
  },
  {
    id: 'consensus', n: 8, title: 'Proof of Stake', blurb: 'Validators, finality, penalties and issuance.',
    lessons: [
      { id: 'validators', title: 'Validators & staking', summary: '32 ETH, a key pair, a duty.', min: 5 },
      { id: 'slots-epochs', title: 'Slots, epochs & committees', summary: 'Who proposes, who attests, when.', min: 5 },
      { id: 'finality', title: 'Finality', summary: 'Two-thirds of the stake, twice.', min: 6 },
      { id: 'fork-choice', title: 'Fork choice & reorgs', summary: 'Follow the heaviest subtree.', min: 5 },
      { id: 'slashing', title: 'Slashing & penalties', summary: 'What breaking the rules costs.', min: 5 },
      { id: 'issuance', title: 'Issuance, burn & supply', summary: 'New ether in, burned ether out.', min: 5 },
    ],
  },
  {
    id: 'scaling', n: 9, title: 'Scaling', blurb: 'Rollups and the blob space they rent.',
    lessons: [
      { id: 'rollups', title: 'Rollups', summary: 'Run elsewhere, settle on Ethereum.', min: 6 },
      { id: 'blobs', title: 'Blobs & data availability', summary: 'Cheap data with its own fee market.', min: 6 },
    ],
  },
];

export const LESSONS = CHAPTERS.flatMap((c) => c.lessons.map((l) => ({ ...l, chapter: c })));
export const lessonById = (id) => LESSONS.find((l) => l.id === id);
export const lessonIndex = (id) => LESSONS.findIndex((l) => l.id === id);

// Standalone tools (each is a widget that can also run full-page)
export const TOOLS = [
  { id: 'explorer', href: '#/block', title: 'Block explorer', desc: 'Open a real block: header bytes, hash, transactions.', group: 'Live network' },
  { id: 'hash', widget: 'hash-playground', title: 'Keccak-256 hasher', desc: 'Hash text or hex. See the avalanche effect.', group: 'Crypto' },
  { id: 'keccak-steps', widget: 'keccak-stepper', title: 'Keccak step-through', desc: 'Every round of the sponge.', group: 'Crypto' },
  { id: 'hex', widget: 'hex-converter', title: 'Number converter', desc: 'Decimal, hex, binary, 32-byte words.', group: 'Crypto' },
  { id: 'units', widget: 'units', title: 'Unit converter', desc: 'Wei, gwei, ether.', group: 'Crypto' },
  { id: 'curve', widget: 'curve-finite', title: 'Elliptic curve explorer', desc: 'Point addition on a small curve.', group: 'Crypto' },
  { id: 'ecdsa', widget: 'ecdsa-lab', title: 'Sign & recover', desc: 'Real secp256k1 signatures with ecrecover.', group: 'Crypto' },
  { id: 'rlp', widget: 'rlp-lab', title: 'RLP encoder', desc: 'Encode and decode nested data.', group: 'Crypto' },
  { id: 'address', widget: 'address-pipeline', title: 'Address builder', desc: 'Private key → public key → address.', group: 'Keys' },
  { id: 'checksum', widget: 'checksum-lab', title: 'Checksum checker', desc: 'EIP-55 capital letters, letter by letter.', group: 'Keys' },
  { id: 'hd', widget: 'hd-tree', title: 'HD wallet explorer', desc: 'Derive accounts from a seed.', group: 'Keys' },
  { id: 'message', widget: 'message-signer', title: 'Message signer', desc: 'personal_sign and typed data.', group: 'Keys' },
  { id: 'tx', widget: 'tx-decoder', title: 'Transaction decoder', desc: 'Paste raw hex, see every field.', group: 'Transactions' },
  { id: 'tx-sign', widget: 'tx-signer', title: 'Transaction signer', desc: 'Build, sign and recover the sender.', group: 'Transactions' },
  { id: 'gas', widget: 'gas-calc', title: 'Intrinsic gas calculator', desc: 'What a transaction costs before it runs.', group: 'Transactions' },
  { id: 'basefee', widget: 'basefee-sim', title: 'Base fee simulator', desc: 'Fill blocks, watch the fee move.', group: 'Transactions' },
  { id: 'evm', widget: 'evm-debugger', title: 'EVM debugger', desc: 'Step through bytecode with real gas.', group: 'EVM' },
  { id: 'storage', widget: 'storage-layout', title: 'Storage layout', desc: 'Which slot holds which variable.', group: 'EVM' },
  { id: 'abi', widget: 'abi-lab', title: 'ABI encoder', desc: 'Selectors and 32-byte words.', group: 'EVM' },
  { id: 'create', widget: 'create-lab', title: 'Contract address', desc: 'CREATE and CREATE2 addresses.', group: 'EVM' },
  { id: 'logs', widget: 'log-lab', title: 'Logs & bloom filter', desc: 'Topics, data and the 2,048 bits.', group: 'EVM' },
  { id: 'amm', widget: 'amm-sim', title: 'Swap simulator', desc: 'Trade against a constant-product pool.', group: 'Contracts' },
  { id: 'header', widget: 'header-lab', title: 'Block header', desc: 'Hash a real header yourself.', group: 'Blocks' },
  { id: 'trie', widget: 'trie-lab', title: 'Trie builder', desc: 'Insert keys, watch the root change.', group: 'Blocks' },
  { id: 'staking', widget: 'staking-calc', title: 'Staking calculator', desc: 'Rewards for a validator.', group: 'Proof of stake' },
  { id: 'blobfee', widget: 'blob-fee-sim', title: 'Blob fee simulator', desc: 'The second fee market.', group: 'Scaling' },
];
