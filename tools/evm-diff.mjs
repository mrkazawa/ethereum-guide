// differential test vs @ethereumjs/evm (dev only; not shipped)
import { createEVM } from '@ethereumjs/evm';
import { Common, Mainnet, Hardfork } from '@ethereumjs/common';
import { createAddressFromString, hexToBytes as hb, bytesToHex as bh, Account, createAccount } from '@ethereumjs/util';
import { EVM, assemble, account } from '/w/site/js/lib/evm.js';
import { bytesToHex as hx } from '/w/site/js/lib/bytes.js';
const P = {
  add: 'PUSH1 2 PUSH1 3 ADD PUSH0 MSTORE PUSH1 32 PUSH0 RETURN',
  arith: 'PUSH32 0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff PUSH1 7 SDIV PUSH1 3 PUSH1 10 EXP MUL PUSH2 0x1234 SWAP1 SMOD PUSH1 5 SIGNEXTEND PUSH1 3 SAR PUSH1 9 SHL PUSH1 2 SHR NOT PUSH1 31 BYTE PUSH1 200 MSTORE PUSH1 64 PUSH1 180 RETURN',
  exp: 'PUSH3 0x010001 PUSH1 3 EXP PUSH0 MSTORE PUSH1 7 PUSH1 5 PUSH1 9 ADDMOD PUSH1 11 PUSH1 6 PUSH32 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff0 MULMOD ADD PUSH1 32 MSTORE PUSH1 64 PUSH0 RETURN',
  keccak: 'PUSH5 0x68656c6c6f PUSH0 MSTORE PUSH1 5 PUSH1 27 KECCAK256 PUSH2 0x0400 MSTORE MSIZE PUSH0 MSTORE PUSH1 32 PUSH0 RETURN',
  sstore: 'PUSH1 1 PUSH0 SSTORE PUSH1 2 PUSH0 SSTORE PUSH0 PUSH0 SSTORE PUSH1 5 PUSH1 1 SSTORE PUSH1 6 PUSH1 1 SSTORE PUSH0 PUSH1 1 SSTORE PUSH1 1 SLOAD PUSH1 7 SLOAD POP POP PUSH1 9 PUSH1 2 SSTORE PUSH1 9 PUSH1 2 SSTORE STOP',
  sclear: 'PUSH0 PUSH1 1 SSTORE PUSH1 3 PUSH1 2 SSTORE PUSH1 1 SLOAD STOP',
  loop: 'PUSH1 10 :top PUSH1 1 SWAP1 SUB DUP1 @top JUMPI PUSH0 SLOAD PUSH1 1 ADD PUSH0 SSTORE STOP',
  calldata: 'PUSH0 CALLDATALOAD PUSH1 0xe0 SHR PUSH0 MSTORE CALLDATASIZE PUSH1 4 PUSH1 32 CALLDATACOPY CALLER PUSH1 100 MSTORE CALLVALUE PUSH1 132 MSTORE ADDRESS PUSH1 164 MSTORE CODESIZE PUSH1 196 MSTORE PUSH1 10 PUSH0 PUSH2 0x0100 CODECOPY PUSH2 0x0120 PUSH0 RETURN',
  log: 'PUSH1 0xab PUSH0 MSTORE PUSH1 3 PUSH1 2 PUSH1 1 PUSH1 32 PUSH0 LOG3 PUSH1 9 PUSH1 4 PUSH0 LOG1 STOP',
  revert: 'PUSH1 1 PUSH0 SSTORE PUSH1 0xee PUSH0 MSTORE PUSH1 1 PUSH1 31 REVERT',
  badjump: 'PUSH1 1 PUSH0 SSTORE PUSH1 3 JUMP',
  oog: 'PUSH1 1 PUSH0 SSTORE PUSH1 1 PUSH1 1 SSTORE PUSH1 1 PUSH1 2 SSTORE PUSH1 1 PUSH1 3 SSTORE PUSH1 1 PUSH1 4 SSTORE PUSH1 1 PUSH1 5 SSTORE STOP',
  mcopy: 'PUSH1 0x11 PUSH0 MSTORE PUSH1 32 PUSH0 PUSH1 100 MCOPY PUSH1 0x22 PUSH1 5 MSTORE8 PUSH1 5 TLOAD PUSH1 7 PUSH1 5 TSTORE PUSH1 5 TLOAD ADD PUSH1 200 MSTORE PUSH2 0x0100 PUSH0 RETURN',
  env: 'CHAINID PUSH0 MSTORE GAS PUSH1 32 MSTORE SELFBALANCE PUSH1 64 MSTORE ORIGIN BALANCE PUSH1 96 MSTORE PC PUSH1 128 MSTORE PUSH1 0xbb EXTCODESIZE PUSH1 160 MSTORE PUSH1 0xbb BALANCE PUSH1 192 MSTORE PUSH1 224 PUSH0 RETURN',
  // CALL into B (stores calldata word at slot 0, returns 0x2a), then DELEGATECALL, STATICCALL (fails on SSTORE)
  call: 'PUSH1 0x99 PUSH0 MSTORE PUSH1 32 PUSH1 64 PUSH1 32 PUSH0 PUSH1 5 PUSH1 0xbb PUSH3 0x00ffff CALL PUSH1 128 MSTORE PUSH1 32 PUSH1 96 PUSH1 32 PUSH0 PUSH1 0xbb GAS DELEGATECALL PUSH1 160 MSTORE PUSH1 32 PUSH1 192 PUSH1 32 PUSH0 PUSH1 0xbb GAS STATICCALL PUSH1 224 MSTORE RETURNDATASIZE PUSH2 0x0100 MSTORE PUSH0 SLOAD PUSH2 0x0120 MSTORE PUSH2 0x0140 PUSH0 RETURN',
  callrevert: 'PUSH0 PUSH0 PUSH0 PUSH0 PUSH0 PUSH1 0xcc GAS CALL PUSH0 MSTORE RETURNDATASIZE PUSH1 32 MSTORE PUSH1 32 PUSH0 PUSH1 64 RETURNDATACOPY PUSH0 PUSH0 PUSH0 PUSH0 PUSH1 1 PUSH1 0xdd PUSH0 CALL PUSH1 96 MSTORE PUSH1 128 PUSH0 RETURN',
};
const B = assemble('PUSH0 CALLDATALOAD PUSH0 SSTORE CALLER PUSH1 1 SSTORE PUSH1 0x2a PUSH0 MSTORE PUSH1 32 PUSH0 RETURN');
const C = assemble('PUSH1 7 PUSH0 SSTORE PUSH1 0xfa PUSH0 MSTORE PUSH1 2 PUSH1 30 REVERT');
const pad = (s) => '0x' + s.padStart(40, '0');
const TO = pad('c0'), FROM = pad('aa'), BB = pad('bb'), CC = pad('cc');
let bad = 0;
for (const [name, src] of Object.entries(P)) for (const gas of name === 'oog' ? [60000] : [1000000]) {
  const code = assemble(src), calldata = hb('0xa9059cbb000000000000000000000000000000000000000000000000000000000000002a0102'), value = 1000n;
  // ours
  const world = new Map([[FROM, account({ balance: 10n ** 18n })], [TO, account({ code, balance: 50n, storage: [[2n, 9n]] })], [BB, account({ code: B, balance: 3n })], [CC, account({ code: C })]]);
  const vm = new EVM({ world, to: TO, caller: FROM, calldata, value, gas });
  const r = vm.run();
  // reference
  const common = new Common({ chain: Mainnet, hardfork: Hardfork.Osaka });
  const evm = await createEVM({ common });
  const put = async (a, code, bal, st = []) => { const ad = createAddressFromString(a); await evm.stateManager.putAccount(ad, createAccount({ balance: bal, nonce: 1n })); if (code) await evm.stateManager.putCode(ad, code); for (const [k, v] of st) await evm.stateManager.putStorage(ad, hb('0x' + k.toString(16).padStart(64, '0')), hb('0x' + v.toString(16).padStart(2, '0'))); };
  await put(FROM, null, 10n ** 18n); await put(TO, code, 50n, [[2n, 9n]]); await put(BB, B, 3n); await put(CC, C, 0n);
  await evm.stateManager.checkpoint(); await evm.stateManager.commit();
  const res = await evm.runCall({ to: createAddressFromString(TO), caller: createAddressFromString(FROM), origin: createAddressFromString(FROM), data: calldata, value, gasLimit: BigInt(gas), gasPrice: 1000000000n });
  const e = res.execResult;
  const refGas = Number(e.executionGasUsed), refRet = bh(e.returnValue).slice(2), refOk = !e.exceptionError, refRefund = Number(e.gasRefund ?? 0n);
  const myRefundRaw = vm.refund;
  const same = r.gasUsed === refGas && hx(r.returnData) === refRet && r.success === refOk && (!refOk || myRefundRaw === refRefund) && (r.logs.length === (e.logs?.length || 0));
  if (!same) { bad++; console.log('DIFF', name, { mine: [r.success, r.gasUsed, myRefundRaw, hx(r.returnData), r.error, r.logs.length], ref: [refOk, refGas, refRefund, refRet, e.exceptionError?.error, e.logs?.length] }); }
  else console.log('ok', name, r.gasUsed, r.success ? '' : r.error);
}
console.log(bad ? `${bad} DIFFS` : 'ALL SAME');
