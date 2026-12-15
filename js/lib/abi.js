// Contract ABI: function selectors, event topics, and the 32-byte-word encoding of arguments.
// Supports uintN, intN, address, bool, bytesN, bytes, string, arrays (T[], T[k]) and tuples.
import { concat, hexToBytes, bytesToHex, bigToBytes, bytesToBig, utf8, fromUtf8 } from './bytes.js?v=99d03820';
import { keccak256 } from './keccak.js?v=99d03820';

const U = (1n << 256n) - 1n;

// Split "a,b,(c,d)[],e" at top-level commas.
function splitTop(s) {
  const out = []; let depth = 0, cur = '';
  for (const c of s) {
    if (c === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
    if (c === '(') depth++; if (c === ')') depth--;
    cur += c;
  }
  if (cur || out.length) out.push(cur);
  return out;
}
export function parseType(t) {
  t = t.trim().split(/\s+/)[0]; // "address to" -> "address"
  let m;
  if ((m = t.match(/^(.*)\[(\d*)\]$/))) return { kind: 'array', of: parseType(m[1]), len: m[2] === '' ? null : +m[2] };
  if (t[0] === '(' && t.endsWith(')')) return { kind: 'tuple', items: splitTop(t.slice(1, -1)).map(parseType) };
  if (t === 'uint') t = 'uint256'; if (t === 'int') t = 'int256';
  if (!/^(u?int(8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)|address|bool|bytes([1-9]|[12]\d|3[0-2])?|string)$/.test(t)) throw new Error(`Unknown type "${t}"`);
  return { kind: 'elem', name: t };
}
export const typeName = (p) => (p.kind === 'elem' ? p.name : p.kind === 'array' ? `${typeName(p.of)}[${p.len ?? ''}]` : `(${p.items.map(typeName).join(',')})`);
const isDyn = (p) => (p.kind === 'elem' ? p.name === 'bytes' || p.name === 'string' : p.kind === 'array' ? p.len === null || isDyn(p.of) : p.items.some(isDyn));
const headWords = (p) => (isDyn(p) ? 1 : p.kind === 'elem' ? 1 : p.kind === 'array' ? p.len * headWords(p.of) : p.items.reduce((n, x) => n + headWords(x), 0));

// "transfer(address to, uint256 amount)" -> { name, types, canonical: "transfer(address,uint256)" }
export function parseSig(sig) {
  const m = sig.trim().replace(/^(function|event)\s+/, '').match(/^([A-Za-z_$][\w$]*)\s*\((.*)\)/s);
  if (!m) throw new Error('Write it like transfer(address,uint256)');
  const types = splitTop(m[2]).filter((x) => x.trim()).map(parseType);
  return { name: m[1], types, canonical: `${m[1]}(${types.map(typeName).join(',')})` };
}
export const selector = (sig) => keccak256(utf8(parseSig(sig).canonical)).slice(0, 4);
export const eventTopic = (sig) => keccak256(utf8(parseSig(sig).canonical));

const word = (b, note) => ({ w: b, note });
const padRight = (b) => { const out = new Uint8Array(Math.ceil(b.length / 32) * 32); out.set(b); return out; };
const chunks = (b, note) => { const out = []; for (let i = 0; i < b.length; i += 32) out.push(word(b.slice(i, i + 32), note)); return out; };

function encElem(name, v, label) {
  if (name === 'address') { const b = hexToBytes(String(v)); if (b.length !== 20) throw new Error('An address is 20 bytes'); return [word(concat(new Uint8Array(12), b), `${label}: address, left-padded`)]; }
  if (name === 'bool') return [word(bigToBytes(v === true || v === 'true' || v === 1 || v === 1n || v === '1' ? 1n : 0n), `${label}: bool`)];
  if (name === 'bytes' || name === 'string') {
    const b = name === 'string' ? utf8(String(v)) : typeof v === 'string' ? hexToBytes(v) : v;
    return [word(bigToBytes(BigInt(b.length)), `${label}: length (${b.length} bytes)`), ...chunks(padRight(b), `${label}: data, right-padded`)];
  }
  if (name.startsWith('bytes')) { const n = +name.slice(5), b = typeof v === 'string' ? hexToBytes(v) : v; if (b.length !== n) throw new Error(`${name} needs exactly ${n} bytes`); return [word(padRight(b), `${label}: ${name}, right-padded`)]; }
  const bits = BigInt(name.replace(/^u?int/, '')), signed = name[0] === 'i';
  const n = BigInt(v);
  if (signed ? n < -(1n << (bits - 1n)) || n >= 1n << (bits - 1n) : n < 0n || n >= 1n << bits) throw new Error(`${v} does not fit ${name}`);
  return [word(bigToBytes(n & U), `${label}: ${name}`)];
}
function enc(p, v, label) {
  if (p.kind === 'elem') return encElem(p.name, v, label);
  if (p.kind === 'tuple') return encTuple(p.items, v, label);
  if (!Array.isArray(v)) throw new Error(`${label} must be a list`);
  if (p.len !== null && v.length !== p.len) throw new Error(`${label} needs ${p.len} items`);
  const body = encTuple(v.map(() => p.of), v, label);
  return p.len === null ? [word(bigToBytes(BigInt(v.length)), `${label}: number of items (${v.length})`), ...body] : body;
}
// head: static values in place, dynamic values as an offset; tail: the dynamic data.
function encTuple(types, values, label = 'arg') {
  if (values.length !== types.length) throw new Error(`Expected ${types.length} value(s), got ${values.length}`);
  const headLen = types.reduce((n, t) => n + headWords(t), 0) * 32;
  const heads = [], tail = [];
  types.forEach((t, i) => {
    const l = label === 'arg' ? `arg ${i}` : `${label}[${i}]`;
    const w = enc(t, values[i], l);
    if (isDyn(t)) { const off = headLen + tail.length * 32; heads.push(word(bigToBytes(BigInt(off)), `${l}: offset 0x${off.toString(16)} to its data`)); tail.push(...w); }
    else heads.push(...w);
  });
  return [...heads, ...tail];
}

const sigTypes = (types) => (typeof types === 'string' ? parseSig(/^\s*((function|event)\s+)?[A-Za-z_$][\w$]*\s*\(/.test(types) ? types : `f(${types})`).types : types.map((t) => (typeof t === 'string' ? parseType(t) : t)));

// Annotated words, for display: [{ w: Uint8Array(32), note }]
export const encodeWords = (types, values) => encTuple(sigTypes(types), values);
export const encode = (types, values) => concat(...encodeWords(types, values).map((x) => x.w));
// Calldata for a function call: 4-byte selector, then the arguments.
export const encodeCall = (sig, values) => concat(selector(sig), encode(parseSig(sig).types, values));

function dec(p, data, at) {
  if (at + 32 > data.length) throw new Error('Data ends too early');
  const w = data.subarray(at, at + 32);
  if (p.kind === 'elem') {
    const n = p.name;
    if (n === 'address') return '0x' + bytesToHex(w.subarray(12));
    if (n === 'bool') return bytesToBig(w) !== 0n;
    if (n === 'bytes' || n === 'string') {
      const len = Number(bytesToBig(w));
      if (at + 32 + len > data.length) throw new Error('Data ends too early');
      const b = data.slice(at + 32, at + 32 + len);
      return n === 'string' ? fromUtf8(b) : '0x' + bytesToHex(b);
    }
    if (n.startsWith('bytes')) return '0x' + bytesToHex(w.subarray(0, +n.slice(5)));
    const v = bytesToBig(w), bits = BigInt(n.replace(/^u?int/, ''));
    return n[0] === 'i' && v >> (bits - 1n) & 1n ? (v & ((1n << bits) - 1n)) - (1n << bits) : v;
  }
  if (p.kind === 'tuple') return decTuple(p.items, data, at);
  if (p.len !== null) return decTuple(Array(p.len).fill(p.of), data, at);
  const n = Number(bytesToBig(w));
  if (n > 4096) throw new Error('Array too long');
  return decTuple(Array(n).fill(p.of), data, at + 32);
}
function decTuple(types, data, base) {
  let head = base;
  return types.map((t) => {
    let v;
    if (isDyn(t)) { if (head + 32 > data.length) throw new Error('Data ends too early'); v = dec(t, data, base + Number(bytesToBig(data.subarray(head, head + 32)))); }
    else v = dec(t, data, head);
    head += headWords(t) * 32;
    return v;
  });
}
export function decode(types, data) {
  if (typeof data === 'string') data = hexToBytes(data);
  return decTuple(sigTypes(types), data, 0);
}
// Split calldata into selector + decoded arguments, given the function signature.
export function decodeCall(sig, data) {
  if (typeof data === 'string') data = hexToBytes(data);
  const s = selector(sig);
  if (bytesToHex(data.subarray(0, 4)) !== bytesToHex(s)) throw new Error('Selector does not match this signature');
  return decode(parseSig(sig).types, data.subarray(4));
}
