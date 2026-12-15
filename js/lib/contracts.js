// Chapter 6, "Contracts in Practice": the rules and the small demo contracts its widgets run.
// The bank, attacker, proxy and implementations are real bytecode for lib/evm.js (see tests/contracts.test.mjs).
import { assemble, EVM, account } from './evm.js?v=99d03820';
import { keccak256 } from './keccak.js?v=99d03820';
import { utf8, bytesToBig, hexToBytes, concat } from './bytes.js?v=99d03820';
import * as rlp from './rlp.js?v=99d03820';
import { recoverAddress } from './eth.js?v=99d03820';
import { selector } from './abi.js?v=99d03820';

/* ---------- ERC-20: the balance table and its rules ---------- */
export const MAX_UINT = (1n << 256n) - 1n;
// A failed call throws and leaves the tables untouched, like a revert.
export class Token {
  constructor(balances = []) { this.bal = new Map(balances); this.allow = new Map(); this.logs = []; }
  balanceOf(a) { return this.bal.get(a) || 0n; }
  allowance(owner, spender) { return this.allow.get(owner + '>' + spender) || 0n; }
  move(from, to, amount) {
    if (this.balanceOf(from) < amount) throw new Error('balance too low');
    this.bal.set(from, this.balanceOf(from) - amount);
    this.bal.set(to, this.balanceOf(to) + amount);
    this.logs.push({ event: 'Transfer', args: [from, to, amount] });
  }
  transfer(caller, to, amount) { this.move(caller, to, BigInt(amount)); }
  approve(caller, spender, amount) {
    this.allow.set(caller + '>' + spender, BigInt(amount));
    this.logs.push({ event: 'Approval', args: [caller, spender, BigInt(amount)] });
  }
  transferFrom(caller, from, to, amount) {
    amount = BigInt(amount);
    const a = this.allowance(from, caller);
    if (a < amount) throw new Error('allowance too low');
    this.move(from, to, amount);
    if (a !== MAX_UINT) this.allow.set(from + '>' + caller, a - amount); // an unlimited approval never runs down
  }
}

/* ---------- reentrancy: a bank and an attacker ---------- */
const pad = (x) => '0x' + x.padStart(40, '0');
export const BANK = pad('ba'), ATTACKER = pad('a7'), OWNER = pad('e0');

// The bank keeps each deposit in the storage slot numbered by the depositor's address.
// A call with ether deposits; a call without ether withdraws the caller's whole record.
export const BANK_SRC = {
  // 1 check, 2 send, 3 update: the record is still full while the receiver runs
  vulnerable: `CALLVALUE @deposit JUMPI
CALLER SLOAD DUP1 ISZERO @fail JUMPI
PUSH0 PUSH0 PUSH0 PUSH0 DUP5 CALLER GAS CALL ISZERO @fail JUMPI
PUSH0 CALLER SSTORE STOP
:deposit CALLER SLOAD CALLVALUE ADD CALLER SSTORE STOP
:fail PUSH0 PUSH0 REVERT`,
  // 1 check, 2 update, 3 send (checks, effects, interactions)
  effects: `CALLVALUE @deposit JUMPI
CALLER SLOAD DUP1 ISZERO @fail JUMPI
PUSH0 CALLER SSTORE
PUSH0 PUSH0 PUSH0 PUSH0 DUP5 CALLER GAS CALL ISZERO @fail JUMPI
STOP
:deposit CALLER SLOAD CALLVALUE ADD CALLER SSTORE STOP
:fail PUSH0 PUSH0 REVERT`,
  // the vulnerable order, behind a lock kept in transient storage
  lock: `CALLVALUE @deposit JUMPI
PUSH0 TLOAD @fail JUMPI PUSH1 1 PUSH0 TSTORE
CALLER SLOAD DUP1 ISZERO @fail JUMPI
PUSH0 PUSH0 PUSH0 PUSH0 DUP5 CALLER GAS CALL ISZERO @fail JUMPI
PUSH0 CALLER SSTORE PUSH0 PUSH0 TSTORE STOP
:deposit CALLER SLOAD CALLVALUE ADD CALLER SSTORE STOP
:fail PUSH0 PUSH0 REVERT`,
};
// Called by its owner with ether: deposit it, then withdraw. Called by the bank (receiving ether):
// withdraw again while the bank still holds at least that much.
export const ATTACKER_SRC = `CALLER PUSH20 ${BANK} EQ @receive JUMPI
PUSH0 PUSH0 PUSH0 PUSH0 CALLVALUE PUSH20 ${BANK} GAS CALL POP
PUSH0 PUSH0 PUSH0 PUSH0 PUSH0 PUSH20 ${BANK} GAS CALL POP STOP
:receive CALLVALUE PUSH20 ${BANK} BALANCE LT @done JUMPI
PUSH0 PUSH0 PUSH0 PUSH0 PUSH0 PUSH20 ${BANK} GAS CALL POP
:done STOP`;

// Run a call one opcode at a time and record what happens between contracts.
// Events: { type: 'call' | 'return' | 'revert' | 'store', depth, from, to, value, slot, state } with state = snap(vm).
export function callTrace(opts, snap = () => null) {
  const vm = new EVM(opts), events = [];
  const add = (e) => events.push({ ...e, state: snap(vm) });
  add({ type: 'call', depth: 0, from: vm.frame.caller, to: vm.frame.address, value: vm.frame.value });
  for (let n = 0; !vm.done && n < 200000; n++) {
    const before = vm.frames.length, f = vm.frame, info = vm.step();
    if (info.name === 'SSTORE' && !info.error) add({ type: 'store', depth: f.depth, to: f.address });
    if (vm.frames.length > before) add({ type: 'call', depth: vm.frame.depth, from: f.address, to: vm.frame.address, value: vm.frame.value, code: vm.frame.codeAddress, delegate: info.name === 'DELEGATECALL' });
    else if (vm.frames.length < before) add({ type: (vm.done ? vm.result.success : vm.frame.lastCall.ok) ? 'return' : 'revert', depth: f.depth, to: f.address });
    else if (info.call) add({ type: 'call', depth: f.depth + 1, from: f.address, to: info.call.to, value: info.call.value, plain: true });
  }
  return { events, result: vm.result, world: vm.world };
}

// The bank already holds `others` wei from honest users; the attacker's owner sends `stake` wei.
export function reentrancyAttack(kind = 'vulnerable', { others = [2n * 10n ** 18n, 10n ** 18n], stake = 10n ** 18n } = {}) {
  const users = others.map((v, i) => [BigInt(pad((0x11 * (i + 1)).toString(16))), v]);
  const world = new Map([
    [BANK, account({ code: assemble(BANK_SRC[kind]), balance: others.reduce((a, b) => a + b, 0n), storage: users })],
    [ATTACKER, account({ code: assemble(ATTACKER_SRC) })],
    [OWNER, account({ balance: stake })],
  ]);
  const snap = (vm) => ({ bank: vm.acct(BANK).balance, attacker: vm.acct(ATTACKER).balance, record: vm.acct(BANK).storage.get(BigInt(ATTACKER)) || 0n });
  return callTrace({ world, to: ATTACKER, caller: OWNER, value: stake, calldata: '0x01', gas: 5000000 }, snap);
}

/* ---------- proxies ---------- */
// EIP-1967: the implementation address lives at keccak256("eip1967.proxy.implementation") − 1.
export const IMPL_SLOT = bytesToBig(keccak256(utf8('eip1967.proxy.implementation'))) - 1n;
export const PROXY = pad('c0de'), ADMIN = pad('ad'), USER = pad('e0');
export const IMPL = { v1: pad('1001'), v2: pad('1002'), bad: pad('1bad') };
export const ADD_SIG = 'add(uint256)';
const sel = '0x' + [...selector(ADD_SIG)].map((b) => b.toString(16).padStart(2, '0')).join('');
const dispatch = `PUSH0 CALLDATALOAD PUSH1 0xe0 SHR PUSH4 ${sel} EQ @add JUMPI PUSH0 PUSH0 REVERT :add `;
export const IMPL_SRC = {
  // slot 0: owner, slot 1: total
  v1: dispatch + 'PUSH1 4 CALLDATALOAD PUSH1 1 SLOAD ADD PUSH1 1 SSTORE STOP',
  // slot 0: owner, slot 1: total, slot 2: calls (new variable appended at the end)
  v2: dispatch + 'PUSH1 4 CALLDATALOAD PUSH1 1 SLOAD ADD PUSH1 1 SSTORE PUSH1 2 SLOAD PUSH1 1 ADD PUSH1 2 SSTORE STOP',
  // slot 0: total, slot 1: owner (the two variables swapped places)
  bad: dispatch + 'PUSH1 4 CALLDATALOAD PUSH0 SLOAD ADD PUSH0 SSTORE STOP',
};
// The admin's call sets a new implementation (calldata = its address as one word); every other call is forwarded.
export const PROXY_SRC = `CALLER PUSH20 ${ADMIN} EQ @upgrade JUMPI
CALLDATASIZE PUSH0 PUSH0 CALLDATACOPY
PUSH0 PUSH0 CALLDATASIZE PUSH0 PUSH32 0x${IMPL_SLOT.toString(16)} SLOAD GAS DELEGATECALL
RETURNDATASIZE PUSH0 PUSH0 RETURNDATACOPY
@ok JUMPI RETURNDATASIZE PUSH0 REVERT
:ok RETURNDATASIZE PUSH0 RETURN
:upgrade PUSH0 CALLDATALOAD PUSH32 0x${IMPL_SLOT.toString(16)} SSTORE STOP`;

export function proxyWorld(owner) {
  return new Map([
    [PROXY, account({ code: assemble(PROXY_SRC), storage: [[0n, BigInt(owner)], [IMPL_SLOT, BigInt(IMPL.v1)]] })],
    ...Object.keys(IMPL).map((k) => [IMPL[k], account({ code: assemble(IMPL_SRC[k]) })]),
  ]);
}

/* ---------- EIP-7702 authorizations ---------- */
// The account signs keccak256(0x05 ‖ rlp([chain_id, address, nonce])).
export const authHash = (a) => keccak256(concat(Uint8Array.of(5), rlp.encode([BigInt(a.chainId), hexToBytes(a.address), BigInt(a.nonce)])));
export const authSigner = (a) => recoverAddress(authHash(a), { r: BigInt(a.r), s: BigInt(a.s), yParity: BigInt(a.yParity) });
// What the account's code becomes: a 23-byte pointer to the delegate.
export const delegation = (address) => '0xef0100' + address.replace(/^0x/, '').toLowerCase();
