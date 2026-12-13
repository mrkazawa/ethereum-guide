// Library vectors. Run: docker run --rm -v "$PWD":/w -w /w node:24-alpine node tests/lib.test.mjs
import { readFileSync } from 'node:fs';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { bytesToHex as hx, hexToBytes, utf8 } from '../site/js/lib/bytes.js';
import { sha256, sha512, ripemd160, hmacSha512 } from '../site/js/lib/hash.js';
import { keccak256, RC, ROT } from '../site/js/lib/keccak.js';
import * as ec from '../site/js/lib/secp256k1.js';
import * as rlp from '../site/js/lib/rlp.js';
import * as E from '../site/js/lib/eth.js';
import * as A from '../site/js/lib/abi.js';
import * as T from '../site/js/lib/trie.js';
import * as F from '../site/js/lib/fees.js';
import { EVM, assemble, disassemble, account, execute } from '../site/js/lib/evm.js';
import * as D from '../site/js/lib/data.js';

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  if (String(got).toLowerCase() === String(want).toLowerCase()) pass++;
  else { fail++; console.log(`FAIL ${name}\n  got  ${got}\n  want ${want}`); }
};
const throws = (name, fn) => { try { fn(); fail++; console.log(`FAIL ${name}: did not throw`); } catch { pass++; } };

/* hashes kept from the Bitcoin library (HD wallets, precompiles) */
for (const len of [0, 1, 55, 56, 64, 111, 112, 128, 300]) {
  const m = randomBytes(len);
  eq(`sha256 ${len}`, hx(sha256(m)), createHash('sha256').update(m).digest('hex'));
  eq(`sha512 ${len}`, hx(sha512(m)), createHash('sha512').update(m).digest('hex'));
  eq(`ripemd ${len}`, hx(ripemd160(m)), createHash('ripemd160').update(m).digest('hex'));
  eq(`hmac512 ${len}`, hx(hmacSha512(m, m)), createHmac('sha512', m).update(m).digest('hex'));
}

/* Keccak-256 */
eq('keccak ""', hx(keccak256('')), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
eq('keccak abc', hx(keccak256('abc')), '4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
eq('keccak RC[0]', RC[0], 1n); eq('keccak RC[23]', RC[23].toString(16), '8000000080008008'); eq('keccak RC[2]', RC[2].toString(16), '800000000000808a');
eq('keccak ROT', ROT.join(','), '0,1,62,28,27,36,44,6,55,20,3,10,43,25,39,41,45,15,21,8,18,2,61,56,14');
// multi-block input: the Transfer event signature and a long string
eq('keccak event', hx(keccak256('Transfer(address,address,uint256)')), 'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef');

/* RLP (vectors from the Ethereum wiki) */
const R = (x) => hx(rlp.encode(x));
eq('rlp dog', R(utf8('dog')), '83646f67');
eq('rlp [cat,dog]', R([utf8('cat'), utf8('dog')]), 'c88363617483646f67');
eq('rlp empty string', R(new Uint8Array(0)), '80');
eq('rlp empty list', R([]), 'c0');
eq('rlp 0', R(0n), '80'); eq('rlp 15', R(15n), '0f'); eq('rlp 1024', R(1024n), '820400'); eq('rlp 0x7f', R(127n), '7f'); eq('rlp 0x80', R(128n), '8180');
eq('rlp set of three', R([[], [[]], [[], [[]]]]), 'c7c0c1c0c3c0c1c0');
const lorem = utf8('Lorem ipsum dolor sit amet, consectetur adipisicing elit');
eq('rlp 56 bytes', R(lorem), 'b838' + hx(lorem));
eq('rlp decode', hx(rlp.decode('c88363617483646f67')[1]), '646f67');
eq('rlp roundtrip', R(rlp.decode(rlp.encode([lorem, [lorem, 7n], []]))), R([lorem, [lorem, 7n], []]));
throws('rlp non-canonical single byte', () => rlp.decode('8105'));
throws('rlp trailing bytes', () => rlp.decode('c000'));
throws('rlp short', () => rlp.decode('83646f'));
throws('rlp long form for short item', () => rlp.decode('b801aa'));

/* keys and addresses */
eq('address of key 1', E.toChecksum(E.addressFromPriv(1n)), '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf');
for (const a of ['0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359', '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB', '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb']) {
  eq('EIP-55 ' + a.slice(0, 8), E.toChecksum(a.toLowerCase()), a);
  eq('EIP-55 ok', E.checksumState(a), 'ok');
}
eq('EIP-55 typo', E.checksumState('0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeD'), 'bad');
eq('EIP-55 none', E.checksumState('0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed'), 'none');
eq('units parse', E.parseUnits('1.5'), 1500000000000000000n); eq('units gwei', E.parseUnits('0.22', 9), 220000000n);
eq('units format', E.formatUnits(1234500000000000000n), '1.2345'); eq('units format 0', E.formatUnits(0n), '0');

/* EIP-155 example transaction */
const k155 = 0x4646464646464646464646464646464646464646464646464646464646464646n;
const tx155 = { type: 0, chainId: 1n, nonce: 9n, gasPrice: 20n * E.GWEI, gasLimit: 21000n, to: '0x3535353535353535353535353535353535353535', value: E.ETHER, data: '0x' };
eq('EIP-155 signing bytes', hx(E.encodeTx(tx155, { forSigning: true })), 'ec098504a817c800825208943535353535353535353535353535353535353535880de0b6b3a764000080018080');
eq('EIP-155 signing hash', hx(E.signingHash(tx155)), 'daf5a779ae972f972197303d7b574746c7ef83eadac0f2791ad23db92e4c8e53');
const s155 = E.signTx(tx155, k155);
eq('EIP-155 v', s155.v, 37n);
eq('EIP-155 r', s155.r, 18515461264373351373200002665853028612451056578545711640558177340181847433846n);
eq('EIP-155 s', s155.s, 46948507304638947509940763649030358759909902576025900602547168820602576006531n);
eq('EIP-155 raw', hx(E.encodeTx(s155)), 'f86c098504a817c800825208943535353535353535353535353535353535353535880de0b6b3a76400008025a028ef61340bd939bc2195fe537567866003e1a15d3c71ff63e1590620aa636276a067cbe9d8997f761aecb703304b3800ccf555c9f3dc64214b297fb1966a3b6d83');
eq('EIP-155 sender', E.txSender(s155), E.addressFromPriv(k155));
eq('EIP-155 sender value', E.toChecksum(E.txSender(s155)), '0x9d8A62f656a8d1615C1294fd71e9CFb3E4855A4F');

/* real transactions: re-encode from RPC fields, hash and sender must match the chain */
for (const k of ['FIRST_TX', 'TX_TRANSFER', 'TX_ERC20', 'TX_LEGACY', 'TX_BLOB', 'TX_SETCODE']) {
  const j = D[k], tx = E.txFromRpc(j), raw = E.encodeTx(tx);
  eq(`${k} hash`, E.txHash(raw), j.hash);
  eq(`${k} sender`, E.txSender(tx), j.from);
  eq(`${k} decode roundtrip`, hx(E.encodeTx(E.decodeTx(raw))), hx(raw));
  eq(`${k} spans cover bytes`, E.txSpans(raw).at(-1).end, raw.length);
}
eq('first tx is pre-EIP-155', E.txFromRpc(D.FIRST_TX).chainId, null);
const fixed = E.signTx({ type: 2, chainId: 1n, nonce: 0n, maxPriorityFeePerGas: 1n, maxFeePerGas: 2n, gasLimit: 21000n, to: tx155.to, value: 1n, data: '0x', accessList: [] }, 1n);
eq('type 2 sign/recover', E.txSender(fixed), E.addressFromPriv(1n));

/* real block: header hash and transaction root */
const blk = JSON.parse(readFileSync(new URL('fixtures/block.json', import.meta.url)));
eq('genesis hash', E.blockHash(D.GENESIS), 'd4e56740f876aef8c010b86a40d5f56745a118d0906a34e69aec8c0db1cb8fa3'.replace(/^/, '0x'));
eq('block hash', E.blockHash(D.BLOCK), D.BLOCK.hash);
eq('block hash (fixture)', E.blockHash(blk), blk.hash);
const raws = blk.transactions.map((j) => E.encodeTx(E.txFromRpc(j)));
eq('transactionsRoot', hx(T.listRoot(raws)), blk.transactionsRoot.slice(2));
blk.transactions.forEach((j, i) => { if (E.txHash(raws[i]) !== j.hash) eq('tx ' + i, E.txHash(raws[i]), j.hash); });
eq('tx count', D.BLOCK_TX_COUNT, blk.transactions.length);

/* personal_sign */
eq('personal hash', hx(E.personalHash('hello')), '50b2c43fd39106bafbba0da34fc430e1f91e3c96ea2acee2bc34119f92b37750');
const ps = E.signHash(E.personalHash('hello'), 1n);
eq('personal recover', E.recoverAddress(E.personalHash('hello'), ps), E.addressFromPriv(1n));
eq('sig bytes roundtrip', E.sigFromBytes(E.sigToBytes(ps)).s, ps.s);
// recovery works for both parities and many keys
for (let i = 2n; i < 12n; i++) { const h = keccak256(utf8('m' + i)); eq('recover ' + i, E.recoverAddress(h, E.signHash(h, i * 7919n)), E.addressFromPriv(i * 7919n)); }

/* contract addresses */
eq('CREATE', E.createAddress('0x6ac7ea33f8831ea9dcc53393aaa88b25a785dbf0', 0), '0xcd234a471b72ba2f1ccf0a70fcaba648a5eecd8d');
eq('CREATE nonce 1', E.createAddress('0x6ac7ea33f8831ea9dcc53393aaa88b25a785dbf0', 1), '0x343c43a37d37dff08ae8c4a11544c718abb4fcf8');
eq('CREATE2 (EIP-1014 #1)', E.toChecksum(E.create2Address('0x0000000000000000000000000000000000000000', 0n, '0x00')), '0x4D1A2e2bB4F88F0250f26Ffff098B0b30B26BF38');
eq('CREATE2 (EIP-1014 #2)', E.toChecksum(E.create2Address('0xdeadbeef00000000000000000000000000000000', 0n, '0x00')), '0xB928f69Bb1D91Cd65274e3c79d8986362984fDA3');

/* ABI */
eq('selector transfer', hx(A.selector('transfer(address,uint256)')), 'a9059cbb');
eq('selector with names', hx(A.selector('function transfer(address to, uint amount) external')), 'a9059cbb');
eq('selector balanceOf', hx(A.selector('balanceOf(address)')), '70a08231');
eq('topic Transfer', hx(A.eventTopic('Transfer(address,address,uint256)')), 'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef');
eq('real USDT calldata', hx(A.encodeCall('transfer(address,uint256)', A.decodeCall('transfer(address,uint256)', D.TX_ERC20.input))), D.TX_ERC20.input.slice(2));
// Solidity docs examples
eq('abi baz', hx(A.encodeCall('baz(uint32,bool)', [69, true])), 'cdcd77c0' + '45'.padStart(64, '0') + '1'.padStart(64, '0'));
eq('abi sam', hx(A.encodeCall('sam(bytes,bool,uint256[])', ['0x' + hx(utf8('dave')), true, [1, 2, 3]])),
  'a5643bf2' + ['60', '1', 'a0', '4', '6461766500000000000000000000000000000000000000000000000000000000', '3', '1', '2', '3'].map((w) => (w.length === 64 ? w : w.padStart(64, '0'))).join(''));
eq('abi f', hx(A.encodeCall('f(uint256,uint32[],bytes10,bytes)', [0x123, [0x456, 0x789], '0x' + hx(utf8('1234567890')), '0x' + hx(utf8('Hello, world!'))])),
  '8be65246' + ['123', '80', '3132333435363738393000000000000000000000000000000000000000000000', 'e0', '2', '456', '789', 'd', '48656c6c6f2c20776f726c642100000000000000000000000000000000000000'].map((w) => (w.length === 64 ? w : w.padStart(64, '0'))).join(''));
const back = A.decode('uint256,uint32[],bytes10,string,(int8,address)[]', A.encode('uint256,uint32[],bytes10,string,(int8,address)[]', [5n, [1, 2], '0x00112233445566778899', 'héllo', [[-3, '0x' + '11'.repeat(20)]]]));
eq('abi roundtrip', JSON.stringify(back, (k, v) => (typeof v === 'bigint' ? v.toString() : v)), '["5",["1","2"],"0x00112233445566778899","héllo",[["-3","0x1111111111111111111111111111111111111111"]]]');
throws('abi overflow', () => A.encode('uint8', [256]));

/* Merkle Patricia trie */
eq('empty root', hx(T.EMPTY_ROOT), '56e81f171bcc55a6ff8345e692c0f86e5b48e01b996cadc001622fb5e363b421');
eq('empty code hash', hx(T.EMPTY_CODE_HASH), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
const tr = new T.Trie();
for (const [k, v] of [['do', 'verb'], ['dog', 'puppy'], ['doge', 'coin'], ['horse', 'stallion']]) tr.put(utf8(k), utf8(v));
eq('trie root (wiki example)', hx(tr.rootHash), '5991bb8c6514148a29db676a14ac506cd2cd5775ace63c30a4fe457715e9ac84');
eq('trie proof', hx(T.verifyProof(tr.rootHash, utf8('doge'), tr.prove(utf8('doge')))), hx(utf8('coin')));
eq('trie absence proof', T.verifyProof(tr.rootHash, utf8('dot'), tr.prove(utf8('dot'))), null);
throws('trie forged proof', () => { const p = tr.prove(utf8('dog')); p[p.length - 1] = rlp.encode([p[0], utf8('kitten')]); T.verifyProof(tr.rootHash, utf8('dog'), p); });
tr.del(utf8('doge')); tr.put(utf8('doge'), utf8('coin'));
eq('trie delete + re-insert', hx(tr.rootHash), '5991bb8c6514148a29db676a14ac506cd2cd5775ace63c30a4fe457715e9ac84');
const st = new T.Trie({ secure: true }); st.put('0x' + '00'.repeat(19) + '01', T.encodeAccount({ balance: 1n }));
eq('secure trie proof', hx(T.verifyProof(st.rootHash, '0x' + '00'.repeat(19) + '01', st.prove('0x' + '00'.repeat(19) + '01'), { secure: true })), hx(T.encodeAccount({ balance: 1n })));
eq('hex-prefix odd leaf', hx(T.hexPrefix([1, 2, 3, 4, 5], false)), '112345'); eq('hex-prefix even', hx(T.hexPrefix([0, 1, 2, 3, 4, 5], false)), '00012345');
eq('hex-prefix leaf', hx(T.hexPrefix([0, 15, 1, 12, 11, 8], true)), '200f1cb8'); eq('hex-prefix odd leaf 2', hx(T.hexPrefix([15, 1, 12, 11, 8], true)), '3f1cb8');

/* fees (values checked against mainnet blocks 26,620,7xx) */
eq('base fee up', F.nextBaseFee({ baseFee: 1000000000n, gasUsed: 30000000n, gasLimit: 30000000n }), 1125000000n);
eq('base fee down', F.nextBaseFee({ baseFee: 1000000000n, gasUsed: 0n, gasLimit: 30000000n }), 875000000n);
eq('base fee same', F.nextBaseFee({ baseFee: 1000000000n, gasUsed: 15000000n, gasLimit: 30000000n }), 1000000000n);
eq('base fee min step', F.nextBaseFee({ baseFee: 7n, gasUsed: 15000001n, gasLimit: 30000000n }), 8n);
eq('effective fee', JSON.stringify(Object.values(F.effectiveFee({ maxFeePerGas: 30n, maxPriorityFeePerGas: 2n, baseFee: 29n })).map(String)), '["30","29","1"]');
eq('too cheap', F.effectiveFee({ maxFeePerGas: 28n, maxPriorityFeePerGas: 2n, baseFee: 29n }), null);
eq('intrinsic transfer', F.intrinsicGas({}).total, 21000n);
const ig = F.intrinsicGas({ data: D.TX_ERC20.input, to: D.TX_ERC20.to });
eq('intrinsic erc20', ig.total, 21000n + ig.zero * 4n + ig.nonZero * 16n); eq('erc20 bytes', ig.zero + ig.nonZero, 68n);
eq('intrinsic create', F.intrinsicGas({ data: '0x' + '60'.repeat(33), to: null }).total, 21000n + 33n * 16n + 32000n + 4n);
eq('floor', F.intrinsicGas({ data: '0x' + 'ff'.repeat(100) }).floor, 21000n + 4000n);
eq('fake exp 0', F.fakeExponential(1n, 0n, 5007716n), 1n); eq('fake exp e', F.fakeExponential(1000000n, 5007716n, 5007716n), 2718281n);
eq('blob fee (live)', F.blobBaseFee(177817431n), 4065345n);
eq('excess below target', F.nextExcessBlobGas({ excessBlobGas: 0n, blobGasUsed: 131072n }), 0n);
eq('excess normal', F.nextExcessBlobGas({ excessBlobGas: 5000000n, blobGasUsed: 21n * 131072n }), 5000000n + 7n * 131072n);
eq('excess EIP-7918', F.nextExcessBlobGas({ excessBlobGas: 5000000n, blobGasUsed: 21n * 131072n, baseFee: 10n ** 9n }), 5000000n + 7n * 131072n);

/* EVM (gas numbers cross-checked with @ethereumjs/evm, see tools/evm-diff.mjs) */
const runAsm = (src, o = {}) => execute({ code: assemble(src), ...o });
let r = runAsm('PUSH1 2 PUSH1 3 ADD PUSH0 MSTORE PUSH1 32 PUSH0 RETURN');
eq('evm add', hx(r.returnData), '5'.padStart(64, '0')); eq('evm add gas', r.gasUsed, 22);
r = runAsm('PUSH1 1 PUSH0 SSTORE PUSH1 2 PUSH0 SSTORE PUSH0 PUSH0 SSTORE PUSH1 5 PUSH1 1 SSTORE PUSH1 6 PUSH1 1 SSTORE PUSH0 PUSH1 1 SSTORE PUSH1 1 SLOAD PUSH1 7 SLOAD POP POP PUSH1 9 PUSH1 2 SSTORE PUSH1 9 PUSH1 2 SSTORE STOP', { world: new Map([['0x' + 'c0'.padStart(40, '0'), account({ storage: [[2n, 9n]] })]]), to: '0x' + 'c0'.padStart(40, '0') });
eq('evm sstore gas', r.gasUsed, 49153);
r = runAsm('PUSH1 10 :top PUSH1 1 SWAP1 SUB DUP1 @top JUMPI PUSH0 SLOAD PUSH1 1 ADD PUSH0 SSTORE STOP');
eq('evm loop gas', r.gasUsed, 22373); eq('evm loop storage', r.world.get('0x' + 'c0'.padStart(40, '0')).storage.get(0n), 1n);
r = runAsm('PUSH5 0x68656c6c6f PUSH0 MSTORE PUSH1 5 PUSH1 27 KECCAK256 PUSH0 MSTORE PUSH1 32 PUSH0 RETURN');
eq('evm keccak', hx(r.returnData), hx(keccak256('hello')));
r = runAsm('PUSH1 1 PUSH0 SSTORE PUSH1 0xee PUSH0 MSTORE PUSH1 1 PUSH1 31 REVERT');
eq('evm revert', `${r.success} ${hx(r.returnData)} ${r.gasUsed} ${r.world.get('0x' + 'c0'.padStart(40, '0')).storage.size}`, 'false ee 22122 0');
r = runAsm('PUSH1 3 JUMP', { gas: 5000 }); eq('evm bad jump burns all gas', `${r.success} ${r.gasUsed}`, 'false 5000');
r = runAsm('PUSH1 1 PUSH0 SSTORE STOP', { gas: 20000 }); eq('evm out of gas', `${r.success} ${r.error}`, 'false out of gas');
r = runAsm('PUSH1 0xab PUSH0 MSTORE PUSH1 3 PUSH1 2 PUSH1 1 PUSH1 32 PUSH0 LOG3 STOP'); eq('evm log', `${r.logs.length} ${r.logs[0].topics.join()} ${r.gasUsed}`, '1 1,2,3 1781');
// calls: B stores its calldata word and returns 42
const Bc = assemble('PUSH0 CALLDATALOAD PUSH0 SSTORE CALLER PUSH1 1 SSTORE PUSH1 0x2a PUSH0 MSTORE PUSH1 32 PUSH0 RETURN');
const pad = (s) => '0x' + s.padStart(40, '0');
const mk = () => new Map([[pad('aa'), account({ balance: 10n ** 18n })], [pad('c0'), account({ balance: 50n })], [pad('bb'), account({ code: Bc })]]);
r = execute({ world: mk(), to: pad('c0'), caller: pad('aa'), code: assemble('PUSH1 0x99 PUSH0 MSTORE PUSH1 32 PUSH1 64 PUSH1 32 PUSH0 PUSH1 5 PUSH1 0xbb GAS CALL PUSH1 64 MLOAD ADD PUSH0 MSTORE PUSH1 32 PUSH0 RETURN') });
eq('evm call result', hx(r.returnData), (0x2b).toString(16).padStart(64, '0'));
eq('evm call state', `${r.world.get(pad('bb')).storage.get(0n)} ${r.world.get(pad('bb')).storage.get(1n) === BigInt(pad('c0'))} ${r.world.get(pad('bb')).balance}`, `${0x99} true 5`);
r = execute({ world: mk(), to: pad('c0'), caller: pad('aa'), code: assemble('PUSH1 0x99 PUSH0 MSTORE PUSH0 PUSH0 PUSH1 32 PUSH0 PUSH1 0xbb GAS DELEGATECALL STOP') });
eq('evm delegatecall writes the caller’s storage', `${r.world.get(pad('c0')).storage.get(0n)} ${r.world.get(pad('c0')).storage.get(1n) === BigInt(pad('aa'))} ${r.world.get(pad('bb')).storage.size}`, `${0x99} true 0`);
r = execute({ world: mk(), to: pad('c0'), caller: pad('aa'), code: assemble('PUSH0 PUSH0 PUSH1 32 PUSH0 PUSH1 0xbb GAS STATICCALL PUSH0 MSTORE PUSH1 32 PUSH0 RETURN') });
eq('evm staticcall cannot write', `${hx(r.returnData).slice(-1)} ${r.world.get(pad('bb')).storage.size}`, '0 0');
eq('disassemble', disassemble(assemble('PUSH2 0x0102 :x @x JUMP')).map((i) => i.name + (i.arg || '')).join(' '), 'PUSH20x0102 JUMPDEST PUSH20x0003 JUMP');
const vm = new EVM({ code: assemble('PUSH1 1 PUSH1 2 ADD STOP') }); const names = []; for (let s; (s = vm.step());) names.push(`${s.name}:${s.gas}`);
eq('evm stepping', names.join(' '), 'PUSH1:3 PUSH1:3 ADD:3 STOP:0');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
