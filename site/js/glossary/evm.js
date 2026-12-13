// Extra glossary terms for this chapter (same shape as js/glossary.js). Core terms live in js/glossary.js.
export default {
  'exceptional halt': { t: 'Exceptional halt', d: 'A failed run, such as out of gas or a bad jump: every change is undone and all the gas given is consumed.', l: 'evm' },
  mapping: { t: 'Mapping', d: 'A Solidity key → value table. Each value sits in the storage slot given by a hash of its key.', l: 'storage' },
  'cold access': { t: 'Cold access', d: 'The first touch of a storage slot or account in a transaction. It costs more than later (warm) touches.', l: 'storage' },
  'msg.sender': { t: 'msg.sender', d: 'The address that made the current call: an account or another contract.', l: 'calls' },
  salt: { t: 'Salt', d: 'A 32-byte number picked by the creator that goes into a CREATE2 address.', l: 'deploy' },
  indexed: { t: 'Indexed parameter', d: 'An event parameter stored as a topic, so apps can search for it.', l: 'events' },
};
