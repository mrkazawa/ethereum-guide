// Two tiny contracts for the "calls between contracts" lesson, run on the library EVM.
// A writes its own slot 2, calls B, then records the call's result in slot 3.
// B writes msg.sender to slot 0 and 42 to slot 1, then returns (or reverts).
import { EVM, assemble, account, addrHex } from './evm.js?v=99d03820';

export const USER = addrHex(0xaan), A = addrHex(0xa1n), B = addrHex(0xb2n);
export const KINDS = ['CALL', 'STATICCALL', 'DELEGATECALL'];

export const callerSrc = (kind) => `PUSH1 1 PUSH1 2 SSTORE   ; slot 2 = 1, before the call
PUSH0 PUSH0 PUSH0 PUSH0  ; no return data, no input${kind === 'CALL' ? '\nPUSH0                    ; send 0 wei' : ''}
PUSH1 0xb2 GAS           ; to B, with all the gas allowed
${kind}
PUSH1 3 SSTORE           ; slot 3 = result (1 or 0)
STOP`;
export const calleeSrc = (reverts) => `CALLER PUSH0 SSTORE      ; slot 0 = msg.sender
PUSH1 42 PUSH1 1 SSTORE  ; slot 1 = 42
PUSH0 PUSH0 ${reverts ? 'REVERT     ; undo everything above' : 'RETURN'}`;

const store = (world, a) => Object.fromEntries([...world.get(a).storage].map(([k, v]) => [Number(k), v]));

// Runs User -> A -> B. Everything returned is read from the finished machine.
export function runCall(kind, reverts = false, gas = 200000) {
  const world = new Map([[USER, account({ balance: 10n ** 18n })], [A, account({ code: assemble(callerSrc(kind)) })], [B, account({ code: assemble(calleeSrc(reverts)) })]]);
  const vm = new EVM({ world, to: A, caller: USER, gas });
  let sender = null, storageOf = null, given = 0, calleeError = null;
  while (!vm.done) {
    const s = vm.step();
    if (s.call) given = s.call.gas;
    if (s.depth === 1 && s.name === 'CALLER') { sender = addrHex(vm.frame.stack[vm.frame.stack.length - 1]); storageOf = vm.frame.address; }
    if (s.depth === 1 && s.error) calleeError = s.error;
  }
  const r = vm.result, sa = store(vm.world, A), sb = store(vm.world, B);
  return {
    kind, reverts, success: r.success, gasUsed: r.gasUsed,
    sender,            // what CALLER (msg.sender) returned inside B's code
    storageOf,         // the account whose storage B's code was working on
    result: sa[3] || 0n, // what the call left on A's stack: 1 = success, 0 = failure
    calleeError: calleeError || (reverts ? 'revert' : null),
    given,             // gas passed to the call
    A: sa, B: sb,
  };
}
