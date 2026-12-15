// Extra glossary terms for this chapter (same shape as js/glossary.js). Core terms live in js/glossary.js.
export default {
  'deposit contract': { t: 'Deposit contract', d: 'The contract that receives staking deposits and records them for the consensus layer.', l: 'validators' },
  'withdrawal credentials': { t: 'Withdrawal credentials', d: 'The part of a deposit that names the address a validator’s ether is paid out to.', l: 'validators' },
  bls: { t: 'BLS signature', d: 'The signature scheme of validators, in which many signatures on one message merge into a single one.', l: 'slots-epochs' },
  randao: { t: 'RANDAO', d: 'A random number the chain builds from a value every proposer reveals, used to pick proposers and committees.', l: 'slots-epochs' },
  'proposer boost': { t: 'Proposer boost', d: 'Extra fork-choice weight, 40% of one committee, given to a block that arrives on time in its slot.', l: 'fork-choice' },
  'surround vote': { t: 'Surround vote', d: 'An attestation whose source-to-target span lies around or inside another one by the same validator.', l: 'slashing' },
  'correlation penalty': { t: 'Correlation penalty', d: 'The second slashing penalty, which grows with the total stake slashed in the same 36 days.', l: 'slashing' },
};
