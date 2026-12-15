// A small EVM for teaching: one opcode per step(), with real gas costs.
// Covers arithmetic, memory, storage, logs, jumps and CALL / STATICCALL / DELEGATECALL.
// Not covered (they stop with an error): CREATE, CREATE2, CALLCODE, SELFDESTRUCT, EXTCODECOPY, BLOCKHASH, BLOBHASH, precompiles.
import { hexToBytes, bytesToHex, bytesToBig, bigToBytes } from './bytes.js?v=99d03820';
import { keccak256 } from './keccak.js?v=99d03820';

const U = (1n << 256n) - 1n, SIGN = 1n << 255n;
const toSigned = (x) => (x & SIGN ? x - U - 1n : x);
const wrap = (x) => x & U;
const bool = (b) => (b ? 1n : 0n);
export const addrHex = (x) => '0x' + (typeof x === 'bigint' ? (x & ((1n << 160n) - 1n)).toString(16).padStart(40, '0') : String(x).replace(/^0x/, '').toLowerCase().padStart(40, '0'));

// name, items popped, items pushed, base gas
export const OPS = {
  0x00: ['STOP', 0, 0, 0], 0x01: ['ADD', 2, 1, 3], 0x02: ['MUL', 2, 1, 5], 0x03: ['SUB', 2, 1, 3], 0x04: ['DIV', 2, 1, 5], 0x05: ['SDIV', 2, 1, 5],
  0x06: ['MOD', 2, 1, 5], 0x07: ['SMOD', 2, 1, 5], 0x08: ['ADDMOD', 3, 1, 8], 0x09: ['MULMOD', 3, 1, 8], 0x0a: ['EXP', 2, 1, 10], 0x0b: ['SIGNEXTEND', 2, 1, 5],
  0x10: ['LT', 2, 1, 3], 0x11: ['GT', 2, 1, 3], 0x12: ['SLT', 2, 1, 3], 0x13: ['SGT', 2, 1, 3], 0x14: ['EQ', 2, 1, 3], 0x15: ['ISZERO', 1, 1, 3],
  0x16: ['AND', 2, 1, 3], 0x17: ['OR', 2, 1, 3], 0x18: ['XOR', 2, 1, 3], 0x19: ['NOT', 1, 1, 3], 0x1a: ['BYTE', 2, 1, 3],
  0x1b: ['SHL', 2, 1, 3], 0x1c: ['SHR', 2, 1, 3], 0x1d: ['SAR', 2, 1, 3], 0x1e: ['CLZ', 1, 1, 5],
  0x20: ['KECCAK256', 2, 1, 30],
  0x30: ['ADDRESS', 0, 1, 2], 0x31: ['BALANCE', 1, 1, 0], 0x32: ['ORIGIN', 0, 1, 2], 0x33: ['CALLER', 0, 1, 2], 0x34: ['CALLVALUE', 0, 1, 2],
  0x35: ['CALLDATALOAD', 1, 1, 3], 0x36: ['CALLDATASIZE', 0, 1, 2], 0x37: ['CALLDATACOPY', 3, 0, 3], 0x38: ['CODESIZE', 0, 1, 2], 0x39: ['CODECOPY', 3, 0, 3],
  0x3a: ['GASPRICE', 0, 1, 2], 0x3b: ['EXTCODESIZE', 1, 1, 0], 0x3d: ['RETURNDATASIZE', 0, 1, 2], 0x3e: ['RETURNDATACOPY', 3, 0, 3],
  0x41: ['COINBASE', 0, 1, 2], 0x42: ['TIMESTAMP', 0, 1, 2], 0x43: ['NUMBER', 0, 1, 2], 0x44: ['PREVRANDAO', 0, 1, 2], 0x45: ['GASLIMIT', 0, 1, 2],
  0x46: ['CHAINID', 0, 1, 2], 0x47: ['SELFBALANCE', 0, 1, 5], 0x48: ['BASEFEE', 0, 1, 2], 0x4a: ['BLOBBASEFEE', 0, 1, 2],
  0x50: ['POP', 1, 0, 2], 0x51: ['MLOAD', 1, 1, 3], 0x52: ['MSTORE', 2, 0, 3], 0x53: ['MSTORE8', 2, 0, 3], 0x54: ['SLOAD', 1, 1, 0], 0x55: ['SSTORE', 2, 0, 0],
  0x56: ['JUMP', 1, 0, 8], 0x57: ['JUMPI', 2, 0, 10], 0x58: ['PC', 0, 1, 2], 0x59: ['MSIZE', 0, 1, 2], 0x5a: ['GAS', 0, 1, 2], 0x5b: ['JUMPDEST', 0, 0, 1],
  0x5c: ['TLOAD', 1, 1, 100], 0x5d: ['TSTORE', 2, 0, 100], 0x5e: ['MCOPY', 3, 0, 3], 0x5f: ['PUSH0', 0, 1, 2],
  0xf1: ['CALL', 7, 1, 0], 0xf3: ['RETURN', 2, 0, 0], 0xf4: ['DELEGATECALL', 6, 1, 0], 0xfa: ['STATICCALL', 6, 1, 0], 0xfd: ['REVERT', 2, 0, 0], 0xfe: ['INVALID', 0, 0, 0],
};
for (let i = 1; i <= 32; i++) OPS[0x5f + i] = ['PUSH' + i, 0, 1, 3];
for (let i = 1; i <= 16; i++) { OPS[0x7f + i] = ['DUP' + i, i, i + 1, 3]; OPS[0x8f + i] = ['SWAP' + i, i + 1, i + 1, 3]; }
for (let i = 0; i <= 4; i++) OPS[0xa0 + i] = ['LOG' + i, 2 + i, 0, 375 + 375 * i];
export const OPCODE = Object.fromEntries(Object.entries(OPS).map(([c, o]) => [o[0], Number(c)]));

export const GAS = { coldSload: 2100, warm: 100, coldAccount: 2600, sstoreSet: 20000, sstoreReset: 2900, clearRefund: 4800, callValue: 9000, stipend: 2300, newAccount: 25000, keccakWord: 6, copyWord: 3, logByte: 8, expByte: 50 };

/* ---------- assembler ---------- */
// One instruction per token. "PUSH 0x2a" picks the size. ":name" marks a JUMPDEST, "@name" pushes its position (PUSH2).
export function assemble(src) {
  const toks = src.replace(/(;|\/\/).*$/gm, '').split(/\s+/).filter(Boolean);
  const out = [], labels = {}, fix = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], up = t.toUpperCase();
    if (t[0] === ':') { labels[t.slice(1)] = out.length; out.push(0x5b); continue; }
    if (t[0] === '@') { out.push(0x61, 0, 0); fix.push([out.length - 2, t.slice(1)]); continue; }
    if (/^PUSH\d*$/.test(up) && up !== 'PUSH0') {
      const arg = toks[++i];
      if (arg === undefined) throw new Error(`${up} needs a value`);
      let hex = /^0x/i.test(arg) ? arg.slice(2) : BigInt(arg).toString(16);
      if (hex.length % 2) hex = '0' + hex;
      const n = up === 'PUSH' ? hex.length / 2 : +up.slice(4);
      if (n < 1 || n > 32 || hex.length / 2 > n) throw new Error(`${arg} does not fit ${up}`);
      out.push(0x5f + n, ...hexToBytes(hex.padStart(n * 2, '0')));
      continue;
    }
    if (!(up in OPCODE)) throw new Error(`Unknown instruction "${t}"`);
    out.push(OPCODE[up]);
  }
  for (const [pos, name] of fix) {
    if (!(name in labels)) throw new Error(`No label ":${name}"`);
    out[pos] = labels[name] >> 8; out[pos + 1] = labels[name] & 0xff;
  }
  return Uint8Array.from(out);
}
export function disassemble(code) {
  if (typeof code === 'string') code = hexToBytes(code);
  const out = [];
  for (let pc = 0; pc < code.length;) {
    const op = code[pc], n = op >= 0x60 && op <= 0x7f ? op - 0x5f : 0;
    out.push({ pc, op, name: OPS[op]?.[0] || 'INVALID', arg: n ? '0x' + bytesToHex(code.subarray(pc + 1, pc + 1 + n)) : null, size: 1 + n });
    pc += 1 + n;
  }
  return out;
}

/* ---------- world state ---------- */
export const account = (a = {}) => ({ balance: BigInt(a.balance || 0), nonce: a.nonce || 0, code: typeof a.code === 'string' ? hexToBytes(a.code) : a.code || new Uint8Array(0), storage: new Map(a.storage || []) });
const cloneWorld = (w) => new Map([...w].map(([k, a]) => [k, { ...a, storage: new Map(a.storage) }]));
const memWords = (n) => Math.ceil(n / 32);
const memGas = (w) => 3 * w + Math.floor((w * w) / 512);

class Halt extends Error {}

export class EVM {
  // opts: code | (world + to), calldata, value, caller, origin, gas, gasPrice, block, static
  constructor(o = {}) {
    this.world = o.world || new Map();
    const to = addrHex(o.to || o.address || '0x00000000000000000000000000000000000000c0');
    if (!this.world.has(to)) this.world.set(to, account());
    if (o.code) this.world.get(to).code = typeof o.code === 'string' ? hexToBytes(o.code) : o.code;
    this.origin = addrHex(o.origin || o.caller || '0x00000000000000000000000000000000000000aa');
    this.block = { number: 1n, timestamp: 1n, coinbase: 0n, prevrandao: 0n, gasLimit: 60000000n, chainId: 1n, baseFee: 1000000000n, blobBaseFee: 1n, ...o.block };
    this.gasPrice = BigInt(o.gasPrice ?? 1000000000n);
    this.warmAddr = new Set([to, this.origin]); this.warmSlot = new Set(); this.original = new Map();
    this.transient = new Map(); this.logs = []; this.refund = 0; this.steps = 0;
    this.gasLimit = Number(o.gas ?? 1000000);
    this.done = false; this.result = null; this.frames = [];
    const caller = addrHex(o.caller || this.origin), value = BigInt(o.value || 0);
    if (value && !this.world.has(caller)) this.world.set(caller, account({ balance: value })); // demo senders start funded
    this.push({ address: to, codeAddress: to, caller, value, calldata: typeof o.calldata === 'string' ? hexToBytes(o.calldata) : o.calldata || new Uint8Array(0), gas: this.gasLimit, isStatic: !!o.static });
    if (value && !this.transfer(caller, to, value)) this.finish(false, new Uint8Array(0), "sender balance too low");
  }
  get frame() { return this.frames[this.frames.length - 1]; }
  acct(a) { if (!this.world.has(a)) this.world.set(a, account()); return this.world.get(a); }
  transfer(from, to, v) {
    const f = this.acct(from);
    if (f.balance < v) return false;
    f.balance -= v; this.acct(to).balance += v;
    return true;
  }
  push(f) {
    const code = this.acct(f.codeAddress).code;
    const dests = new Set();
    for (let i = 0; i < code.length; i++) { const op = code[i]; if (op === 0x5b) dests.add(i); else if (op >= 0x60 && op <= 0x7f) i += op - 0x5f; }
    this.frames.push({ ...f, code, dests, pc: 0, stack: [], memory: new Uint8Array(0), returnData: new Uint8Array(0), gas0: f.gas, depth: this.frames.length,
      snap: { world: cloneWorld(this.world), logs: this.logs.length, refund: this.refund, transient: new Map(this.transient) } });
  }
  use(n) { const f = this.frame; if (n > f.gas) throw new Halt('out of gas'); f.gas -= n; }
  // charge for growing memory to cover [off, off + len)
  grow(off, len) {
    if (len === 0n || len === 0) return;
    const end = Number(off) + Number(len);
    if (!(end < 2 ** 26)) throw new Halt('out of gas');
    const f = this.frame, old = memWords(f.memory.length), now = memWords(end);
    if (now > old) { this.use(memGas(now) - memGas(old)); const m = new Uint8Array(now * 32); m.set(f.memory); f.memory = m; }
  }
  read(off, len) { this.grow(off, len); return this.frame.memory.slice(Number(off), Number(off) + Number(len)); }
  write(off, bytes) { this.grow(off, bytes.length); this.frame.memory.set(bytes, Number(off)); }
  storageKey(slot) { return this.frame.address + ':' + slot.toString(16); }
  touchSlot(slot) {
    const k = this.storageKey(slot), cold = !this.warmSlot.has(k);
    this.warmSlot.add(k);
    if (!this.original.has(k)) this.original.set(k, this.acct(this.frame.address).storage.get(slot) || 0n);
    return cold;
  }
  touchAddr(a) { const cold = !this.warmAddr.has(a); this.warmAddr.add(a); return cold; }

  // Execute one opcode. Returns { pc, op, name, gas, depth } (gas = what this step cost) or null when finished.
  step() {
    if (this.done) return null;
    const f = this.frame, pc = f.pc, op = pc < f.code.length ? f.code[pc] : 0, def = OPS[op], before = f.gas, depth = f.depth;
    const info = { pc, op, name: def ? def[0] : 'INVALID', depth, address: f.address };
    this.steps++;
    try {
      if (!def || op === 0xfe) throw new Halt(def ? 'INVALID opcode' : `unknown opcode 0x${op.toString(16)}`);
      if (f.stack.length < def[1]) throw new Halt('stack underflow');
      if (f.stack.length - def[1] + def[2] > 1024) throw new Halt('stack overflow');
      this.use(def[3]);
      f.pc++;
      this.exec(op, f, info);
    } catch (e) {
      if (!(e instanceof Halt)) throw e;
      info.error = e.message;
      f.gas = 0; // an exceptional halt burns all gas given to this call
      this.finish(false, new Uint8Array(0), e.message);
    }
    info.gas = before - (this.frames.includes(f) ? f.gas : f.gasAfter ?? 0);
    return info;
  }
  run(max = 100000) { let n = 0; while (!this.done && n++ < max) this.step(); if (!this.done) throw new Error('Step limit reached'); return this.result; }

  // end of the current frame: success (STOP/RETURN), revert, or exceptional halt
  finish(ok, data, error) {
    const f = this.frames.pop();
    f.gasAfter = f.gas;
    if (!ok) { this.world = f.snap.world; this.logs.length = f.snap.logs; this.refund = f.snap.refund; this.transient = f.snap.transient; }
    const p = this.frame;
    if (!p) {
      const used = this.gasLimit - f.gas, refund = ok ? Math.min(this.refund, Math.floor(used / 5)) : 0;
      this.done = true;
      this.result = { success: ok, returnData: data, error: error || null, gasUsed: used, refund, logs: ok ? this.logs : [], final: f };
      return;
    }
    p.gas += f.gas; // unused gas goes back to the caller
    p.returnData = data;
    const { retOff, retLen } = f;
    if (retLen) p.memory.set(data.subarray(0, Math.min(retLen, data.length)), retOff);
    p.stack.push(bool(ok));
    p.lastCall = { ok, error: error || null, to: f.codeAddress };
  }

  exec(op, f, info) {
    const st = f.stack, pop = () => st.pop(), push = (v) => st.push(wrap(v));
    if (op >= 0x60 && op <= 0x7f) { const n = op - 0x5f; const b = new Uint8Array(n); b.set(f.code.subarray(f.pc, f.pc + n)); push(bytesToBig(b)); f.pc += n; return; }
    if (op >= 0x80 && op <= 0x8f) return push(st[st.length - (op - 0x7f)]);
    if (op >= 0x90 && op <= 0x9f) { const i = st.length - 1, j = i - (op - 0x8f); [st[i], st[j]] = [st[j], st[i]]; return; }
    if (op >= 0xa0 && op <= 0xa4) {
      if (f.isStatic) throw new Halt('LOG inside a static call');
      const off = pop(), len = pop(), topics = []; for (let i = 0; i < op - 0xa0; i++) topics.push(pop());
      this.use(GAS.logByte * Number(len));
      this.logs.push({ address: f.address, topics, data: this.read(off, len) });
      return;
    }
    switch (op) {
      case 0x00: return this.finish(true, new Uint8Array(0));
      case 0x01: return push(pop() + pop());
      case 0x02: return push(pop() * pop());
      case 0x03: { const a = pop(); return push(a - pop()); }
      case 0x04: { const a = pop(), b = pop(); return push(b ? a / b : 0n); }
      case 0x05: { const a = toSigned(pop()), b = toSigned(pop()); return push(b ? a / b : 0n); }
      case 0x06: { const a = pop(), b = pop(); return push(b ? a % b : 0n); }
      case 0x07: { const a = toSigned(pop()), b = toSigned(pop()); return push(b ? a % b : 0n); }
      case 0x08: { const a = pop(), b = pop(), n = pop(); return push(n ? (a + b) % n : 0n); }
      case 0x09: { const a = pop(), b = pop(), n = pop(); return push(n ? (a * b) % n : 0n); }
      case 0x0a: {
        let a = pop(), e = pop(), r = 1n;
        this.use(GAS.expByte * Math.ceil(e.toString(16).length / 2) * (e ? 1 : 0));
        for (; e > 0n; e >>= 1n) { if (e & 1n) r = wrap(r * a); a = wrap(a * a); }
        return push(r);
      }
      case 0x0b: { const k = pop(), x = pop(); if (k > 30n) return push(x); const bits = 8n * k + 7n, m = (1n << bits) - 1n; return push(x & (1n << bits) ? x | (U ^ m) : x & m); }
      case 0x10: { const a = pop(); return push(bool(a < pop())); }
      case 0x11: { const a = pop(); return push(bool(a > pop())); }
      case 0x12: { const a = toSigned(pop()); return push(bool(a < toSigned(pop()))); }
      case 0x13: { const a = toSigned(pop()); return push(bool(a > toSigned(pop()))); }
      case 0x14: return push(bool(pop() === pop()));
      case 0x15: return push(bool(pop() === 0n));
      case 0x16: return push(pop() & pop());
      case 0x17: return push(pop() | pop());
      case 0x18: return push(pop() ^ pop());
      case 0x19: return push(U ^ pop());
      case 0x1a: { const i = pop(), x = pop(); return push(i < 32n ? (x >> (8n * (31n - i))) & 0xffn : 0n); }
      case 0x1b: { const s = pop(), x = pop(); return push(s < 256n ? x << s : 0n); }
      case 0x1c: { const s = pop(), x = pop(); return push(s < 256n ? x >> s : 0n); }
      case 0x1d: { const s = pop(), x = toSigned(pop()); return push(s < 256n ? x >> s : x < 0n ? -1n : 0n); }
      case 0x1e: { const x = pop(); return push(BigInt(256 - (x ? x.toString(2).length : 0))); }
      case 0x20: { const off = pop(), len = pop(); this.use(GAS.keccakWord * memWords(Number(len))); return push(bytesToBig(keccak256(this.read(off, len)))); }
      case 0x30: return push(BigInt(f.address));
      case 0x31: { const a = addrHex(pop()); this.use(this.touchAddr(a) ? GAS.coldAccount : GAS.warm); return push(this.world.get(a)?.balance || 0n); }
      case 0x32: return push(BigInt(this.origin));
      case 0x33: return push(BigInt(f.caller));
      case 0x34: return push(f.value);
      case 0x35: { const o = pop(), b = new Uint8Array(32); if (o < BigInt(f.calldata.length)) b.set(f.calldata.subarray(Number(o), Number(o) + 32)); return push(bytesToBig(b)); }
      case 0x36: return push(BigInt(f.calldata.length));
      case 0x37: case 0x39: case 0x3e: {
        const dst = pop(), src = pop(), len = pop(), from = op === 0x37 ? f.calldata : op === 0x39 ? f.code : f.returnData;
        if (op === 0x3e && src + len > BigInt(from.length)) throw new Halt('RETURNDATACOPY past the end');
        this.use(GAS.copyWord * memWords(Number(len)));
        const b = new Uint8Array(Number(len)); if (src < BigInt(from.length)) b.set(from.subarray(Number(src), Number(src) + b.length));
        return this.write(dst, b);
      }
      case 0x38: return push(BigInt(f.code.length));
      case 0x3a: return push(this.gasPrice);
      case 0x3b: { const a = addrHex(pop()); this.use(this.touchAddr(a) ? GAS.coldAccount : GAS.warm); return push(BigInt(this.world.get(a)?.code.length || 0)); }
      case 0x3d: return push(BigInt(f.returnData.length));
      case 0x41: return push(this.block.coinbase);
      case 0x42: return push(this.block.timestamp);
      case 0x43: return push(this.block.number);
      case 0x44: return push(this.block.prevrandao);
      case 0x45: return push(this.block.gasLimit);
      case 0x46: return push(this.block.chainId);
      case 0x47: return push(this.acct(f.address).balance);
      case 0x48: return push(this.block.baseFee);
      case 0x4a: return push(this.block.blobBaseFee);
      case 0x50: pop(); return;
      case 0x51: return push(bytesToBig(this.read(pop(), 32)));
      case 0x52: { const o = pop(); return this.write(o, bigToBytes(pop())); }
      case 0x53: { const o = pop(); return this.write(o, Uint8Array.of(Number(pop() & 0xffn))); }
      case 0x54: { const k = pop(); const cold = this.touchSlot(k); this.use(cold ? GAS.coldSload : GAS.warm); info.cold = cold; return push(this.acct(f.address).storage.get(k) || 0n); }
      case 0x55: {
        if (f.isStatic) throw new Halt('SSTORE inside a static call');
        if (f.gas <= GAS.stipend) throw new Halt('out of gas'); // EIP-2200: never write on the 2,300 stipend
        const k = pop(), v = pop(), cold = this.touchSlot(k), s = this.acct(f.address).storage;
        const cur = s.get(k) || 0n, orig = this.original.get(this.storageKey(k));
        let cost = GAS.warm;
        if (v !== cur) {
          if (orig === cur) { cost = orig === 0n ? GAS.sstoreSet : GAS.sstoreReset; if (orig !== 0n && v === 0n) this.refund += GAS.clearRefund; }
          else {
            if (orig !== 0n) { if (cur === 0n) this.refund -= GAS.clearRefund; else if (v === 0n) this.refund += GAS.clearRefund; }
            if (v === orig) this.refund += orig === 0n ? GAS.sstoreSet - GAS.warm : GAS.sstoreReset - GAS.warm;
          }
        }
        this.use(cost + (cold ? GAS.coldSload : 0));
        info.cold = cold;
        if (v === 0n) s.delete(k); else s.set(k, v);
        return;
      }
      case 0x56: { const d = Number(pop()); if (!f.dests.has(d)) throw new Halt('jump to a byte that is not JUMPDEST'); f.pc = d; return; }
      case 0x57: { const d = Number(pop()); if (pop() !== 0n) { if (!f.dests.has(d)) throw new Halt('jump to a byte that is not JUMPDEST'); f.pc = d; } return; }
      case 0x58: return push(BigInt(f.pc - 1));
      case 0x59: return push(BigInt(f.memory.length));
      case 0x5a: return push(BigInt(f.gas));
      case 0x5b: return;
      case 0x5c: return push(this.transient.get(this.storageKey(pop())) || 0n);
      case 0x5d: { if (f.isStatic) throw new Halt('TSTORE inside a static call'); const k = pop(); this.transient.set(this.storageKey(k), pop()); return; }
      case 0x5e: { const dst = pop(), src = pop(), len = pop(); this.use(GAS.copyWord * memWords(Number(len))); this.grow(dst > src ? dst : src, len); return this.write(dst, this.read(src, len)); }
      case 0x5f: return push(0n);
      case 0xf3: case 0xfd: { const off = pop(), len = pop(); const data = this.read(off, len); return this.finish(op === 0xf3, data, op === 0xfd ? 'revert' : null); }
      case 0xf1: case 0xf4: case 0xfa: return this.call(op, f, info);
    }
    throw new Halt(`${OPS[op][0]} is not supported here`);
  }

  call(op, f, info) {
    const st = f.stack, gasArg = st.pop(), to = addrHex(st.pop()), value = op === 0xf1 ? st.pop() : 0n;
    const inOff = st.pop(), inLen = st.pop(), retOff = st.pop(), retLen = st.pop();
    if (f.isStatic && value) throw new Halt('sending ether inside a static call');
    const input = this.read(inOff, inLen);
    this.grow(retOff, retLen);
    let cost = this.touchAddr(to) ? GAS.coldAccount : GAS.warm;
    if (value) { cost += GAS.callValue; const t = this.world.get(to); if (!t || (!t.balance && !t.nonce && !t.code.length)) cost += GAS.newAccount; }
    this.use(cost);
    const cap = f.gas - Math.floor(f.gas / 64); // EIP-150: keep 1/64 for yourself
    let gas = gasArg < BigInt(cap) ? Number(gasArg) : cap;
    this.use(gas);
    if (value) gas += GAS.stipend;
    info.call = { to, value, gas };
    const delegate = op === 0xf4;
    const child = { address: delegate ? f.address : to, codeAddress: to, caller: delegate ? f.caller : f.address, value: delegate ? f.value : value, calldata: input, gas, isStatic: f.isStatic || op === 0xfa, retOff: Number(retOff), retLen: Number(retLen) };
    if (this.frames.length >= 1024 || (value && this.acct(f.address).balance < value)) { f.gas += gas; f.returnData = new Uint8Array(0); st.push(0n); return; }
    this.push(child);
    if (value) this.transfer(f.address, to, value);
    if (!this.frame.code.length) this.finish(true, new Uint8Array(0)); // plain account: nothing to run
  }
}

// Run a call to completion. Returns the result plus the (possibly changed) world.
export function execute(opts) {
  const vm = new EVM(opts);
  const result = vm.run(opts.maxSteps);
  return { ...result, world: vm.world, vm };
}
