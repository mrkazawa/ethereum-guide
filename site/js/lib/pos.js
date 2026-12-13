// Proof of stake rules as exact integer math (BigInt, amounts in gwei), following the consensus
// specification (Electra/Fulu constants). Tested in tests/consensus.test.mjs.

export const GWEI = 10n ** 9n;                 // gwei per ETH = EFFECTIVE_BALANCE_INCREMENT
export const eth = (n) => BigInt(n) * GWEI;    // whole ETH -> gwei
export const toEth = (gwei) => Number(gwei) / 1e9; // for display only
export const SLOT_SECONDS = 12;
export const SLOTS_PER_EPOCH = 32;
export const EPOCHS_PER_YEAR = 82125n;         // 365 days x 86,400 s / 384 s
export const SLOTS_PER_YEAR = 2628000n;        // 82,125 x 32
export const MIN_ACTIVATION_BALANCE = eth(32);
export const MAX_EFFECTIVE_BALANCE = eth(2048); // compounding (0x02) credentials, EIP-7251
export const EJECTION_BALANCE = eth(16);
export const BASE_REWARD_FACTOR = 64n;
export const WEIGHT = { source: 14n, target: 26n, head: 14n, sync: 2n, proposer: 8n };
export const WEIGHT_DENOMINATOR = 64n;
export const SYNC_COMMITTEE_SIZE = 512n;
export const EPOCHS_PER_SYNC_COMMITTEE = 256;
export const MIN_EPOCHS_TO_INACTIVITY_PENALTY = 4;
export const INACTIVITY_SCORE_BIAS = 4n;
export const INACTIVITY_SCORE_RECOVERY_RATE = 16n;
export const INACTIVITY_PENALTY_QUOTIENT = 2n ** 24n;
export const MIN_SLASHING_PENALTY_QUOTIENT = 4096n;      // Electra
export const WHISTLEBLOWER_REWARD_QUOTIENT = 4096n;      // Electra
export const PROPORTIONAL_SLASHING_MULTIPLIER = 3n;      // Bellatrix
export const EPOCHS_PER_SLASHINGS_VECTOR = 8192;         // about 36 days; the penalty lands halfway
export const PROPOSER_SCORE_BOOST = 40n;                 // percent of one committee's weight
// Rounded supply figures in ETH (not protocol constants)
export const SUPPLY = { merge: 120500000, dec2026: 122300000 };

// Largest x with x*x <= n (integer_squareroot)
export function isqrt(n) {
  n = BigInt(n);
  if (n < 0n) throw new RangeError('isqrt of a negative number');
  if (n < 2n) return n;
  let x = n, y = (x + 1n) / 2n;
  while (y < x) { x = y; y = (x + n / x) / 2n; }
  return x;
}

/* ---------- rewards ---------- */
// gwei per epoch for each whole ETH of effective balance
export const baseRewardPerIncrement = (total) => (GWEI * BASE_REWARD_FACTOR) / isqrt(total);
// get_base_reward: what a validator earns per epoch if everyone does every duty perfectly
export const baseReward = (effective, total) => (BigInt(effective) / GWEI) * baseRewardPerIncrement(total);
// Reward for one timely attestation flag ('source' | 'target' | 'head'); participating = stake that set the same flag
export function flagReward(effective, total, flag, participating = total) {
  return (baseReward(effective, total) * WEIGHT[flag] * (BigInt(participating) / GWEI)) / ((BigInt(total) / GWEI) * WEIGHT_DENOMINATOR);
}
// Penalty for one missed attestation: source and target are charged, head is not
export function missPenalty(effective, total) {
  const b = baseReward(effective, total);
  return (b * WEIGHT.source) / WEIGHT_DENOMINATOR + (b * WEIGHT.target) / WEIGHT_DENOMINATOR;
}
// What the proposer earns for including one attestation that set all three flags
export const proposerRewardPerAttestation = (attesterBase) =>
  (attesterBase * (WEIGHT.source + WEIGHT.target + WEIGHT.head)) / (((WEIGHT_DENOMINATOR - WEIGHT.proposer) * WEIGHT_DENOMINATOR) / WEIGHT.proposer);
// What one sync committee member earns per slot (and loses per missed slot)
export const syncRewardPerSlot = (total) =>
  ((baseRewardPerIncrement(total) * (BigInt(total) / GWEI) * WEIGHT.sync) / WEIGHT_DENOMINATOR / BigInt(SLOTS_PER_EPOCH)) / SYNC_COMMITTEE_SIZE;

// Most new ether per year: every validator earning its full base reward in all 82,125 epochs
export const yearlyIssuance = (total) => (BigInt(total) / GWEI) * baseRewardPerIncrement(total) * EPOCHS_PER_YEAR;
// Expected consensus reward per year for one validator (gwei, can be negative). uptimeBps = share of its own
// duties done, in 1/10,000. The rest of the network is assumed fully online.
// Per epoch: uptime x 64/64 of the base reward, minus downtime x (14 + 26 + 2)/64 in penalties.
export function yearlyReward({ effective, total, uptimeBps = 10000 }) {
  const u = BigInt(uptimeBps), D = 10000n;
  const lost = WEIGHT.source + WEIGHT.target + WEIGHT.sync;
  return (baseReward(effective, total) * EPOCHS_PER_YEAR * (WEIGHT_DENOMINATOR * u - lost * (D - u))) / (WEIGHT_DENOMINATOR * D);
}
// Uptime at which rewards and penalties cancel: 42/106, in 1/10,000 (rounded up)
export const BREAK_EVEN_UPTIME_BPS = 3963;

/* ---------- burn (execution layer) ---------- */
// Ether burned per year in wei: base fee (wei per gas) x gas used per block x 2,628,000 slots
export const yearlyBurn = (baseFeeWei, gasPerBlock) => BigInt(baseFeeWei) * BigInt(gasPerBlock) * SLOTS_PER_YEAR;
// Base fee in wei per gas at which burn equals issuance
export const breakEvenBaseFee = (total, gasPerBlock) => (yearlyIssuance(total) * GWEI) / (BigInt(gasPerBlock) * SLOTS_PER_YEAR);

/* ---------- slashing ---------- */
export const initialSlashingPenalty = (effective) => BigInt(effective) / MIN_SLASHING_PENALTY_QUOTIENT;
export function whistleblowerReward(effective) {
  const total = BigInt(effective) / WHISTLEBLOWER_REWARD_QUOTIENT;
  const proposer = (total * WEIGHT.proposer) / WEIGHT_DENOMINATOR;
  return { total, proposer, whistleblower: total - proposer };
}
// process_slashings: slashed = all stake slashed in the surrounding 8,192 epochs, total = all active stake
export function correlationPenalty(effective, slashed, total) {
  total = BigInt(total);
  const adjusted = BigInt(slashed) * PROPORTIONAL_SLASHING_MULTIPLIER < total ? BigInt(slashed) * PROPORTIONAL_SLASHING_MULTIPLIER : total;
  return (adjusted / (total / GWEI)) * (BigInt(effective) / GWEI);
}
export function slashingLoss({ effective, slashed, total }) {
  const initial = initialSlashingPenalty(effective), correlation = correlationPenalty(effective, slashed, total);
  const sum = initial + correlation;
  return { initial, correlation, total: sum > BigInt(effective) ? BigInt(effective) : sum };
}
// Two attestations by one validator: { source, target } epochs and `block`, any id for what was voted for.
// Returns 'double', 'surround' or null (is_slashable_attestation_data, checked in both orders).
export function isSlashable(a, b) {
  const same = a.source === b.source && a.target === b.target && a.block === b.block;
  if (!same && a.target === b.target) return 'double';
  if ((a.source < b.source && b.target < a.target) || (b.source < a.source && a.target < b.target)) return 'surround';
  return null;
}

/* ---------- finality ---------- */
export const isSupermajority = (votes, total) => BigInt(votes) * 3n >= BigInt(total) * 2n;
// weigh_justification_and_finalization, run at the end of `epoch`.
// st = { bits: [4 booleans, newest first], prevJustified, curJustified, finalized } (epoch numbers)
export function justifyFinalize(st, { epoch, prevVotes, curVotes, total }) {
  const oldPrev = st.prevJustified, oldCur = st.curJustified;
  const bits = [false, st.bits[0], st.bits[1], st.bits[2]];
  let cur = oldCur, fin = st.finalized;
  if (isSupermajority(prevVotes, total)) { cur = epoch - 1; bits[1] = true; }
  if (isSupermajority(curVotes, total)) { cur = epoch; bits[0] = true; }
  if (bits[1] && bits[2] && bits[3] && oldPrev + 3 === epoch) fin = oldPrev;
  if (bits[1] && bits[2] && oldPrev + 2 === epoch) fin = oldPrev;
  if (bits[0] && bits[1] && bits[2] && oldCur + 2 === epoch) fin = oldCur;
  if (bits[0] && bits[1] && oldCur + 1 === epoch) fin = oldCur;
  return { bits, prevJustified: oldCur, curJustified: cur, finalized: fin };
}
// The leak runs while the previous epoch is more than 4 epochs past the last finalized one
export const isLeaking = (epoch, finalized) => epoch - 1 - finalized > MIN_EPOCHS_TO_INACTIVITY_PENALTY;
// One epoch of inactivity accounting for one validator: new score and the penalty in gwei
export function inactivityStep({ effective, score }, { participated, leaking }) {
  score = BigInt(score);
  if (participated) score -= score < 1n ? score : 1n; else score += INACTIVITY_SCORE_BIAS;
  if (!leaking) score -= score < INACTIVITY_SCORE_RECOVERY_RATE ? score : INACTIVITY_SCORE_RECOVERY_RATE;
  const penalty = participated ? 0n : (BigInt(effective) * score) / (INACTIVITY_SCORE_BIAS * INACTIVITY_PENALTY_QUOTIENT);
  return { score, penalty };
}
// Effective balance follows the balance in whole ETH with hysteresis: it drops when the balance is more
// than 0.25 ETH below it and rises when the balance is more than 1.25 ETH above it.
export function effectiveBalance(balance, effective, max = MIN_ACTIVATION_BALANCE) {
  balance = BigInt(balance); effective = BigInt(effective);
  const q = GWEI / 4n;
  if (balance + q < effective || effective + 5n * q < balance) { const e = balance - (balance % GWEI); return e < max ? e : max; }
  return effective;
}

/* ---------- fork choice (LMD-GHOST) ---------- */
export const committeeWeight = (total) => BigInt(total) / BigInt(SLOTS_PER_EPOCH);
export const proposerBoost = (committee) => (BigInt(committee) * PROPOSER_SCORE_BOOST) / 100n;
// blocks: { id: parentId | null }, votes: [{ block, weight }] holding only each validator's latest vote,
// boost: { block, weight } or null. Weight of a block = votes for it or any descendant (+ boost).
export function subtreeWeights(blocks, votes, boost = null) {
  const w = {};
  for (const id of Object.keys(blocks)) w[id] = 0n;
  const add = (id, x) => { for (let b = id; b != null && b in w; b = blocks[b]) w[b] += BigInt(x); };
  for (const v of votes) if (v.block != null) add(v.block, v.weight);
  if (boost) add(boost.block, boost.weight);
  return w;
}
// From `root`, keep stepping to the heaviest child until a leaf. A tie goes to the higher id
// (the specification breaks ties by the higher block root). Returns the path, root first; the head is last.
export function ghostHead(blocks, votes, root, boost = null) {
  const w = subtreeWeights(blocks, votes, boost);
  const path = [root];
  for (;;) {
    const kids = Object.keys(blocks).filter((id) => blocks[id] === path[path.length - 1]);
    if (!kids.length) return path;
    path.push(kids.reduce((best, k) => (w[k] > w[best] || (w[k] === w[best] && k > best) ? k : best)));
  }
}

/* ---------- duties (toy shuffle) ---------- */
// Splits validators 0..n-1 into 32 committees and picks a proposer per slot from a seed.
// A seeded Fisher-Yates shuffle stands in for RANDAO and the real swap-or-not shuffle; the
// property that matters is kept: every validator sits in exactly one committee per epoch.
export function assignDuties(n, seed) {
  let x = (seed >>> 0) || 1;
  const rnd = (k) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % k; };
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = rnd(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const committees = Array.from({ length: SLOTS_PER_EPOCH }, (_, s) => order.slice(Math.floor((s * n) / SLOTS_PER_EPOCH), Math.floor(((s + 1) * n) / SLOTS_PER_EPOCH)));
  const proposers = Array.from({ length: SLOTS_PER_EPOCH }, () => rnd(n));
  return { committees, proposers };
}
