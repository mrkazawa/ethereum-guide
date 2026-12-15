// EIP-712 typed structured data: the hash a wallet signs for "sign typed data".
//   digest = keccak256(0x19 0x01 ‖ domainSeparator ‖ hashStruct(message))
//   hashStruct(s) = keccak256(typeHash ‖ encodeData(s)),  typeHash = keccak256(encodeType)
// types: { Mail: [{ name: 'from', type: 'Person' }, …], Person: [ … ] }
import { concat, hexToBytes, utf8 } from './bytes.js?v=99d03820';
import { keccak256 } from './keccak.js?v=99d03820';
import { encode } from './abi.js?v=99d03820';

const base = (t) => t.replace(/\[\d*\]$/, '');

// Struct types that `primary` uses, directly or through its members (without primary itself).
function deps(primary, types, found = new Set()) {
  for (const { type } of types[primary]) {
    let t = type;
    while (t !== base(t)) t = base(t);
    if (types[t] && t !== primary && !found.has(t)) { found.add(t); deps(t, types, found); }
  }
  return found;
}

// "Mail(Person from,Person to,string contents)Person(string name,address wallet)":
// the primary type first, then the types it uses in alphabetical order.
export function encodeType(primary, types) {
  if (!types[primary]) throw new Error(`Unknown type "${primary}"`);
  const one = (n) => `${n}(${types[n].map((f) => `${f.type} ${f.name}`).join(',')})`;
  return one(primary) + [...deps(primary, types)].sort().map(one).join('');
}
export const typeHash = (primary, types) => keccak256(utf8(encodeType(primary, types)));

// One member as a 32-byte word.
function encodeValue(type, v, types) {
  if (types[type]) return hashStruct(type, v, types);
  if (type !== base(type)) {
    if (!Array.isArray(v)) throw new Error(`${type} needs a list`);
    return keccak256(concat(...v.map((x) => encodeValue(base(type), x, types))));
  }
  if (type === 'string') return keccak256(utf8(String(v)));
  if (type === 'bytes') return keccak256(typeof v === 'string' ? hexToBytes(v) : v);
  return encode([type], [v]); // address, bool, uintN, intN, bytesN: one ABI word
}

export function encodeData(primary, data, types) {
  return concat(...types[primary].map((f) => {
    if (data[f.name] == null) throw new Error(`Missing field "${f.name}"`);
    return encodeValue(f.type, data[f.name], types);
  }));
}
export const hashStruct = (primary, data, types) => keccak256(concat(typeHash(primary, types), encodeData(primary, data, types)));

// The domain is a struct too. Only the fields that are present are part of its type.
const DOMAIN = [['name', 'string'], ['version', 'string'], ['chainId', 'uint256'], ['verifyingContract', 'address'], ['salt', 'bytes32']];
export const domainType = (domain) => DOMAIN.filter(([n]) => domain[n] != null).map(([name, type]) => ({ name, type }));
export const domainSeparator = (domain) => hashStruct('EIP712Domain', domain, { EIP712Domain: domainType(domain) });

// The 66 bytes that get hashed, and the 32-byte digest that gets signed.
export const signingBytes = (domain, primary, message, types) =>
  concat(Uint8Array.of(0x19, 0x01), domainSeparator(domain), hashStruct(primary, message, types));
export const digest = (domain, primary, message, types) => keccak256(signingBytes(domain, primary, message, types));
