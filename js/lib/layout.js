// Solidity storage layout for a list of state variables, and the slots of mapping values and array items.
import { concat, bigToBytes, bytesToBig, hexToBytes } from './bytes.js?v=99d03820';
import { keccak256 } from './keccak.js?v=99d03820';

// bytes each value type occupies; 0 = always takes a whole slot of its own (mapping, dynamic array)
export const SIZES = { uint256: 32, uint128: 16, uint64: 8, uint32: 4, uint8: 1, address: 20, bool: 1, bytes32: 32 };
export const sizeOf = (type) => (/^mapping|\[\]$/.test(type) ? 0 : SIZES[type]);

// vars: [{ name, type }] -> [{ name, type, slot, offset, size }]; offset counts bytes from the low-order (right) end.
export function layout(vars) {
  let slot = 0, used = 0;
  return vars.map((v) => {
    const n = sizeOf(v.type);
    if (n === undefined) throw new Error(`Unknown type "${v.type}"`);
    const size = n || 32;
    if (used && (n === 0 || used + size > 32)) { slot++; used = 0; } // does not fit, or needs its own slot
    const out = { ...v, slot, offset: used, size };
    used += size;
    if (n === 0 || used === 32) { slot++; used = 0; }
    return out;
  });
}
export const slotCount = (vars) => { const l = layout(vars), last = l[l.length - 1]; return last ? last.slot + 1 : 0; };

const pad32 = (x) => (typeof x === 'string' && /^0x[0-9a-f]{40}$/i.test(x) ? concat(new Uint8Array(12), hexToBytes(x)) : bigToBytes(BigInt(x)));
// mapping(key => value) declared at `slot`: the value lives at keccak256(pad32(key) ‖ pad32(slot))
export function mappingSlot(key, slot) {
  const preimage = concat(pad32(key), pad32(slot));
  return { preimage, slot: bytesToBig(keccak256(preimage)) };
}
// T[] declared at `slot`: length in `slot`, item i at keccak256(pad32(slot)) + i (for items of 32 bytes)
export function arraySlot(slot, index) {
  const preimage = pad32(slot), base = bytesToBig(keccak256(preimage));
  return { preimage, base, slot: (base + BigInt(index)) & ((1n << 256n) - 1n) };
}
