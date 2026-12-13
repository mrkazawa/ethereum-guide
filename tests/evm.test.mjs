// Chapter 5 (The EVM): bloom filter, storage layout, call scenarios. Run with node.
import { bytesToHex as hx, hexToBytes, bigToBytes } from '../site/js/lib/bytes.js';
import { keccak256 } from '../site/js/lib/keccak.js';
import * as A from '../site/js/lib/abi.js';
import { execute, account } from '../site/js/lib/evm.js';
import { BLOCK, TX_ERC20 } from '../site/js/lib/data.js';
import { bloomBits, bloomHas, bloomAdd, emptyBloom, logsBloom, getBit, countBits } from '../site/js/lib/bloom.js';
import { layout, mappingSlot, arraySlot, slotCount } from '../site/js/lib/layout.js';
import * as C from '../site/js/lib/callsim.js';

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  if (String(got).toLowerCase() === String(want).toLowerCase()) pass++;
  else { fail++; console.log(`FAIL ${name}\n  got  ${got}\n  want ${want}`); }
};

/* ---- bloom filter, against the real block 26,620,797 (it contains the USDT transfer TX_ERC20) ---- */
const USDT = '0xdac17f958d2ee523a2206206994597c13d831ec7';
const TRANSFER = A.eventTopic('Transfer(address,address,uint256)');
eq('Transfer topic', hx(TRANSFER), 'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef');
const th = keccak256(TRANSFER); // the item is hashed again; its first three byte pairs pick the bits
eq('bits of the Transfer topic', bloomBits(TRANSFER).join(), [0, 2, 4].map((i) => (th[i] * 256 + th[i + 1]) % 2048).join());
eq('bits of the Transfer topic (fixed)', bloomBits(TRANSFER).join(), '1443,481,1060');
eq('real bloom: USDT address maybe present', bloomHas(BLOCK.logsBloom, USDT), true);
eq('real bloom: Transfer topic maybe present', bloomHas(BLOCK.logsBloom, TRANSFER), true);
const topicOf = (addr) => bigToBytes(BigInt(addr));
eq('real bloom: sender topic', bloomHas(BLOCK.logsBloom, topicOf(TX_ERC20.from)), true);
eq('real bloom: recipient topic', bloomHas(BLOCK.logsBloom, topicOf('0x' + TX_ERC20.input.slice(34, 74))), true);
// the log this transfer emitted, rebuilt: its bloom must be a subset of the block's bloom
const [to, amount] = A.decodeCall('transfer(address,uint256)', TX_ERC20.input);
const log = { address: USDT, topics: [TRANSFER, topicOf(TX_ERC20.from), topicOf(to)], data: A.encode(['uint256'], [amount]) };
const lb = logsBloom([log]), bb = hexToBytes(BLOCK.logsBloom);
eq('log bloom is inside the block bloom', lb.every((x, i) => (x & bb[i]) === x), true);
eq('one log sets at most 12 bits', countBits(lb) <= 12 && countBits(lb) >= 3, true);
eq('absent item', bloomHas(BLOCK.logsBloom, '0x00000000219ab540356cbb839cbe05303d7705fa'), false);
// Yellow Paper orientation: bit 0 is the lowest bit of the last byte
const one = emptyBloom(); one[255] = 1; eq('bit 0', getBit(one, 0), 1);
const e = bloomAdd(emptyBloom(), USDT); eq('add then has', `${bloomHas(e, USDT)} ${countBits(e) <= 3}`, 'true true');
eq('empty bloom has nothing', bloomHas(emptyBloom(), USDT), false);

/* ---- storage layout, against solc 0.8.28 --storage-layout ----
contract L { uint128 a; uint64 b; bool c; address d; uint256 e; bool f; mapping(address => uint256) g;
  uint64 h; uint256[] i; bool j; address k; uint64 l; uint64 m;
  function set() external { g[0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf] = 5; i.push(7); i.push(8); } } */
const vars = 'uint128 uint64 bool address uint256 bool mapping(address=>uint256) uint64 uint256[] bool address uint64 uint64'.split(' ').map((type, i) => ({ name: 'abcdefghijklm'[i], type }));
eq('layout = solc', layout(vars).map((v) => `${v.name}:${v.slot}/${v.offset}`).join(' '), 'a:0/0 b:0/16 c:0/24 d:1/0 e:2/0 f:3/0 g:4/0 h:5/0 i:6/0 j:7/0 k:7/1 l:7/21 m:8/0');
eq('slot count', slotCount(vars), 9);
// the same contract's runtime code (solc 0.8.28 --optimize), run on the library EVM: set() writes g[key], i[0], i[1]
const RUNTIME = '6080604052348015600e575f5ffd5b50600436106026575f3560e01c8063b8e010de14602a575b5f5ffd5b609a600460205260057f7a4301d05c4be93453be4539bf42c2b5d7a047877ca30860b5bdd985b5e44eba5560068054600181810183555f83905260077ff652222313e28459528d920b65115c16c04f3efc82aaedc97be59f3f377c0d3f9283015582549081019092556008910155565b00fea2646970667358221220236e305d927861962952facf325657e7918748995f8255bb6e1e19d2b03c2edf64736f6c634300081c0033';
const KEY = '0x7e5f4552091a69125d5dfcb7b8c2659029395bdf';
const r0 = execute({ code: RUNTIME, calldata: A.selector('set()') });
const st = [...r0.world.values()].find((a) => a.code.length).storage;
eq('solc run ok', r0.success, true);
eq('mapping slot = solc constant', mappingSlot(KEY, 4).slot.toString(16), '7a4301d05c4be93453be4539bf42c2b5d7a047877ca30860b5bdd985b5e44eba');
eq('array base = solc constant', arraySlot(6, 0).base.toString(16), 'f652222313e28459528d920b65115c16c04f3efc82aaedc97be59f3f377c0d3f');
eq('g[key] = 5', st.get(mappingSlot(KEY, 4).slot), 5n);
eq('i.length = 2', st.get(6n), 2n);
eq('i[0], i[1]', `${st.get(arraySlot(6, 0).slot)} ${st.get(arraySlot(6, 1).slot)}`, '7 8');
eq('mapping preimage', hx(mappingSlot(KEY, 4).preimage), KEY.slice(2).padStart(64, '0') + '4'.padStart(64, '0'));

/* ---- calls: the programs the call-sim widget shows ---- */
const big = (k, v) => (typeof v === 'bigint' ? v.toString(16) : v);
const sum = (x) => `result=${x.result} sender=${x.sender.slice(-2)} on=${x.storageOf.slice(-2)} A=${JSON.stringify(x.A, big)} B=${JSON.stringify(x.B, big)} err=${x.calleeError}`.replace(/"/g, '');
eq('CALL', sum(C.runCall('CALL')), 'result=1 sender=a1 on=b2 A={2:1,3:1} B={0:a1,1:2a} err=null');
eq('CALL, callee reverts', sum(C.runCall('CALL', true)), 'result=0 sender=a1 on=b2 A={2:1} B={} err=revert');
eq('STATICCALL', sum(C.runCall('STATICCALL')), 'result=0 sender=a1 on=b2 A={2:1} B={} err=SSTORE inside a static call');
eq('DELEGATECALL', sum(C.runCall('DELEGATECALL')), 'result=1 sender=aa on=a1 A={0:aa,1:2a,2:1,3:1} B={} err=null');
eq('DELEGATECALL, callee reverts', sum(C.runCall('DELEGATECALL', true)), 'result=0 sender=aa on=a1 A={2:1} B={} err=revert');
eq('gas', [C.runCall('CALL').gasUsed, C.runCall('CALL', true).gasUsed, C.runCall('STATICCALL').gasUsed, C.runCall('DELEGATECALL').gasUsed].join(), '91038,71138,199465,91036');
eq('63/64 rule', C.runCall('STATICCALL').given, 172543); // 175,281 left after the 2,600 cold-account charge; 1/64 of it (2,738) stays behind
eq('outer call always succeeds', C.KINDS.every((k) => C.runCall(k, true).success), true);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
