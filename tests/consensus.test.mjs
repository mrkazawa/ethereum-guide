// Proof-of-stake rules (site/js/lib/pos.js). Every expected value is derived by hand in the comment above it.
import * as P from '../site/js/lib/pos.js';
let fail = 0, n = 0;
const eq = (name, a, b) => { n++; const x = JSON.stringify(a, (k, v) => (typeof v === 'bigint' ? v + 'n' : v)), y = JSON.stringify(b, (k, v) => (typeof v === 'bigint' ? v + 'n' : v)); if (x !== y) { fail++; console.log('FAIL', name, x, '!=', y); } };
const E = P.eth, M40 = E(40_000_000), M10 = E(10_000_000);

// integer square root
eq('isqrt small', [0, 1, 2, 3, 4, 15, 16, 17].map((x) => P.isqrt(x)), [0n, 1n, 1n, 1n, 2n, 3n, 4n, 4n]);
eq('isqrt 4e16', P.isqrt(M40), 200_000_000n);            // 40M ETH = 4e16 gwei, sqrt = 2e8
eq('isqrt 1e16', P.isqrt(M10), 100_000_000n);
const r = P.isqrt(E(32_000_000));                         // not a perfect square: check the definition
eq('isqrt floor', r * r <= E(32_000_000) && (r + 1n) * (r + 1n) > E(32_000_000), true);
eq('isqrt 3.2e16', r, 178_885_438n);

// base reward: 1e9 * 64 / 2e8 = 320 gwei per ETH per epoch; 32 ETH -> 10,240; 2,048 ETH -> 655,360
eq('per increment 40M', P.baseRewardPerIncrement(M40), 320n);
eq('per increment 10M', P.baseRewardPerIncrement(M10), 640n); // a quarter of the stake -> double the reward
eq('base 32', P.baseReward(E(32), M40), 10_240n);
eq('base 2048', P.baseReward(E(2048), M40), 655_360n);
// weights: 10,240 * 14/64 = 2,240; * 26/64 = 4,160; the five weights add up to 64
eq('source', P.flagReward(E(32), M40, 'source'), 2_240n);
eq('target', P.flagReward(E(32), M40, 'target'), 4_160n);
eq('head', P.flagReward(E(32), M40, 'head'), 2_240n);
eq('weights sum', Object.values(P.WEIGHT).reduce((a, b) => a + b), 64n);
// only 30M of 40M ETH voted for the target: 4,160 * 3/4 = 3,120
eq('target at 75%', P.flagReward(E(32), M40, 'target', E(30_000_000)), 3_120n);
// missed attestation: source 2,240 + target 4,160 = 6,400 (no head penalty)
eq('miss', P.missPenalty(E(32), M40), 6_400n);
// proposer: 10,240 * 54 / 448 = 552,960 / 448 = 1,234.28 -> 1,234
eq('proposer per attestation', P.proposerRewardPerAttestation(10_240n), 1_234n);
// sync: 320 * 4e7 = 1.28e10; * 2/64 = 4e8; / 32 slots = 1.25e7; / 512 = 24,414.06 -> 24,414
eq('sync per slot', P.syncRewardPerSlot(M40), 24_414n);

// year = 365 days = 31,536,000 s = 82,125 epochs = 2,628,000 slots
eq('epochs per year', P.EPOCHS_PER_YEAR, BigInt((365 * 86400) / (12 * 32)));
eq('slots per year', P.SLOTS_PER_YEAR, P.EPOCHS_PER_YEAR * 32n);
// issuance: 4e7 ETH * 320 gwei * 82,125 = 1.0512e15 gwei = 1,051,200 ETH (166 * sqrt(4e7) = 1,049,876)
eq('issuance 40M', P.yearlyIssuance(M40), E(1_051_200));
eq('issuance 10M', P.yearlyIssuance(M10), E(525_600));   // a quarter of the stake -> half the issuance
// one validator: 10,240 * 82,125 = 840,960,000 gwei = 0.84096 ETH = 2.628% of 32 ETH
eq('yearly 100%', P.yearlyReward({ effective: E(32), total: M40 }), 840_960_000n);
// uptime 50%: 840,960,000 * (64*5000 - 42*5000) / 640,000 = 840,960,000 * 11/64 = 144,540,000
eq('yearly 50%', P.yearlyReward({ effective: E(32), total: M40, uptimeBps: 5000 }), 144_540_000n);
// uptime 0: -840,960,000 * 42/64 = -551,880,000
eq('yearly 0%', P.yearlyReward({ effective: E(32), total: M40, uptimeBps: 0 }), -551_880_000n);
// break-even 42/106 = 39.62%: 3,963 is the first positive step
eq('break-even', [P.yearlyReward({ effective: E(32), total: M40, uptimeBps: P.BREAK_EVEN_UPTIME_BPS }) > 0n, P.yearlyReward({ effective: E(32), total: M40, uptimeBps: P.BREAK_EVEN_UPTIME_BPS - 1 }) < 0n], [true, true]);

// burn: 1 gwei * 30,000,000 gas * 2,628,000 blocks = 7.884e22 wei = 78,840 ETH
eq('burn', P.yearlyBurn(10n ** 9n, 30_000_000), 78_840n * 10n ** 18n);
// break-even: 1,051,200 ETH / 78,840 ETH per gwei = 13.333 gwei
eq('break-even base fee', P.breakEvenBaseFee(M40, 30_000_000), 13_333_333_333n);

// slashing: 32e9 / 4,096 = 7,812,500 gwei; 2,048 ETH -> 0.5 ETH
eq('initial 32', P.initialSlashingPenalty(E(32)), 7_812_500n);
eq('initial 2048', P.initialSlashingPenalty(E(2048)), 500_000_000n);
// whistleblower: 7,812,500 in all; proposer part 7,812,500 * 8/64 = 976,562.5 -> 976,562
eq('whistleblower', P.whistleblowerReward(E(32)), { total: 7_812_500n, proposer: 976_562n, whistleblower: 6_835_938n });
// alone: 3 * 32e9 = 96e9; / 4e7 increments = 2,400 gwei per ETH; * 32 = 76,800 gwei
eq('correlation alone', P.correlationPenalty(E(32), E(32), M40), 76_800n);
// 1M of 40M slashed: 3e15 / 4e7 = 75,000,000 per ETH; * 32 = 2.4 ETH (7.5%)
eq('correlation 2.5%', P.correlationPenalty(E(32), E(1_000_000), M40), 2_400_000_000n);
// a third or more: 3 * slashed >= total, so the whole effective balance
eq('correlation third', P.correlationPenalty(E(32), E(13_333_334), M40), E(32));
eq('correlation half', P.correlationPenalty(E(2048), E(20_000_000), M40), E(2048));
eq('loss alone', P.slashingLoss({ effective: E(32), slashed: E(32), total: M40 }), { initial: 7_812_500n, correlation: 76_800n, total: 7_889_300n });
eq('loss capped', P.slashingLoss({ effective: E(32), slashed: E(20_000_000), total: M40 }).total, E(32));

// slashable votes
const v = (source, target, block = 'a') => ({ source, target, block });
eq('same vote twice', P.isSlashable(v(3, 4), v(3, 4)), null);
eq('double: other block', P.isSlashable(v(3, 4, 'a'), v(3, 4, 'b')), 'double');
eq('double: other source', P.isSlashable(v(2, 4), v(3, 4)), 'double');
eq('surround', P.isSlashable(v(2, 6), v(3, 5)), 'surround');     // 2 < 3 and 5 < 6
eq('surrounded', P.isSlashable(v(3, 5), v(2, 6)), 'surround');   // either order
eq('honest chain', P.isSlashable(v(3, 4), v(4, 5)), null);
eq('overlap is fine', P.isSlashable(v(2, 5), v(3, 6)), null);     // neither span lies inside the other
eq('same source', P.isSlashable(v(2, 5), v(2, 6)), null);         // 2 < 2 is false

// two thirds: 2/3 exactly passes, one gwei less fails
eq('supermajority', [P.isSupermajority(2, 3), P.isSupermajority(66, 100), P.isSupermajority(67, 100), P.isSupermajority(E(20) - 1n, E(30))], [true, false, true, false]);

// finality, all online: epoch 3 justifies 3 and finalizes 2 (the 1st and 2nd newest are justified)
let st = { bits: [true, true, true, true], prevJustified: 1, curJustified: 2, finalized: 1 };
st = P.justifyFinalize(st, { epoch: 3, prevVotes: 100, curVotes: 100, total: 100 });
eq('steady', [st.prevJustified, st.curJustified, st.finalized], [2, 3, 2]);
// 60% online for epochs 4..9: nothing new is justified, finalized stays 2
for (let e = 4; e <= 9; e++) st = P.justifyFinalize(st, { epoch: e, prevVotes: 60, curVotes: 60, total: 100 });
eq('stalled', [st.curJustified, st.finalized, st.bits], [3, 2, [false, false, false, false]]);
eq('leaking', [P.isLeaking(6, 2), P.isLeaking(7, 2), P.isLeaking(8, 2)], [false, false, true]); // delay = epoch-1-finalized: 3, 4, 5
// back above two thirds at epoch 10: 10 justified; epoch 11: 11 justified, 10 finalized
st = P.justifyFinalize(st, { epoch: 10, prevVotes: 60, curVotes: 70, total: 100 });
eq('recover 1', [st.curJustified, st.finalized], [10, 2]);
st = P.justifyFinalize(st, { epoch: 11, prevVotes: 70, curVotes: 70, total: 100 });
eq('recover 2', [st.curJustified, st.finalized], [11, 10]);
// votes that only arrive one epoch late: 5: justify 4. 6: justify 5. 7: justify 6, bits 2-4 set and 4 + 3 = 7 -> finalize 4
let late = { bits: [false, false, false, false], prevJustified: 0, curJustified: 0, finalized: 0 };
late = P.justifyFinalize(late, { epoch: 5, prevVotes: 100, curVotes: 0, total: 100 });
eq('late 5', [late.prevJustified, late.curJustified, late.finalized], [0, 4, 0]);
late = P.justifyFinalize(late, { epoch: 6, prevVotes: 100, curVotes: 0, total: 100 });
eq('late 6', [late.prevJustified, late.curJustified, late.finalized], [4, 5, 0]);
late = P.justifyFinalize(late, { epoch: 7, prevVotes: 100, curVotes: 0, total: 100 });
eq('late 7', [late.prevJustified, late.curJustified, late.finalized], [5, 6, 4]);

// inactivity: score +4 per missed epoch; penalty = 32e9 * 4 / (4 * 2^24) = 1,907.3 -> 1,907; then 3,814.7 -> 3,814
eq('leak 1', P.inactivityStep({ effective: E(32), score: 0n }, { participated: false, leaking: true }), { score: 4n, penalty: 1_907n });
eq('leak 2', P.inactivityStep({ effective: E(32), score: 4n }, { participated: false, leaking: true }), { score: 8n, penalty: 3_814n });
// no leak: +4 then -min(16, 4) = 0, no penalty
eq('no leak', P.inactivityStep({ effective: E(32), score: 0n }, { participated: false, leaking: false }), { score: 0n, penalty: 0n });
// online again: -1 during a leak; -1 then -16 after it
eq('back, leaking', P.inactivityStep({ effective: E(32), score: 8n }, { participated: true, leaking: true }), { score: 7n, penalty: 0n });
eq('back, final', P.inactivityStep({ effective: E(32), score: 20n }, { participated: true, leaking: false }), { score: 3n, penalty: 0n });
// still offline after the leak: 100 + 4 - 16 = 88; 32e9 * 88 / 2^26 = 41,961.6 -> 41,961
eq('offline after leak', P.inactivityStep({ effective: E(32), score: 100n }, { participated: false, leaking: false }), { score: 88n, penalty: 41_961n });
// effective balance hysteresis: drops below 31.75, rises above 33.25
eq('eff keep', P.effectiveBalance(31_760_000_000n, E(32)), E(32));
eq('eff drop', P.effectiveBalance(31_740_000_000n, E(32)), E(31));
eq('eff no rise', P.effectiveBalance(33_200_000_000n, E(32), P.MAX_EFFECTIVE_BALANCE), E(32));
eq('eff rise', P.effectiveBalance(33_300_000_000n, E(32), P.MAX_EFFECTIVE_BALANCE), E(33));
eq('eff capped', P.effectiveBalance(40_000_000_000n, E(32)), E(32));

// LMD-GHOST. J <- A, A <- B, A <- C, C <- D. Votes of 32 each: B, B, D, C, A
const blocks = { J: null, A: 'J', B: 'A', C: 'A', D: 'C' };
const votes = ['B', 'B', 'D', 'C', 'A'].map((block) => ({ block, weight: 32n }));
// B = 64; D = 32; C = 32 + 32 = 64; A = 32 + 64 + 64 = 160; J = 160
eq('weights', P.subtreeWeights(blocks, votes), { J: 160n, A: 160n, B: 64n, C: 64n, D: 32n });
eq('tie -> higher id', P.ghostHead(blocks, votes, 'J'), ['J', 'A', 'C', 'D']);
votes[4].block = 'B';                                     // the fifth validator moves its vote: B = 96 > C = 64
eq('moved vote', P.ghostHead(blocks, votes, 'J'), ['J', 'A', 'B']);
// boost: committee of 8 * 32 ETH = 256 ETH; 40% = 102.4 ETH. D boosted: C = 64 + 102.4 > B = 96
eq('committee weight', P.committeeWeight(E(8192)), E(256));
eq('boost', P.proposerBoost(E(256)), 102_400_000_000n);
const gv = votes.map((x) => ({ block: x.block, weight: E(32) }));
eq('boosted head', P.ghostHead(blocks, gv, 'J', { block: 'D', weight: P.proposerBoost(E(256)) }), ['J', 'A', 'C', 'D']);
eq('boost in weights', P.subtreeWeights(blocks, gv, { block: 'D', weight: P.proposerBoost(E(256)) }).C, E(64) + 102_400_000_000n);
eq('start below a fork', P.ghostHead(blocks, gv, 'C'), ['C', 'D']);

// duties: every validator in exactly one committee, 32 committees, proposers in range, same seed -> same result
const d = P.assignDuties(64, 7);
eq('committees', [d.committees.length, d.committees.every((c) => c.length === 2), d.committees.flat().sort((a, b) => a - b).join() === Array.from({ length: 64 }, (_, i) => i).join()], [32, true, true]);
eq('proposers', [d.proposers.length, d.proposers.every((p) => p >= 0 && p < 64)], [32, true]);
eq('deterministic', JSON.stringify(P.assignDuties(64, 7)), JSON.stringify(d));
eq('seed matters', JSON.stringify(P.assignDuties(64, 8)) !== JSON.stringify(d), true);

console.log(`consensus: ${n} checks, ${fail} failed`);
process.exit(fail ? 1 : 0);
