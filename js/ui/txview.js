// Shared description of transaction fields, so every decoder labels and colours them the same way.
import { txSpans, decodeTx, toChecksum, formatUnits } from '../lib/eth.js?v=99d03820';
import { bytesToHex } from '../lib/bytes.js?v=99d03820';

// key -> [label, colour group, one-line meaning]
export const TX_FIELD = {
  type: ['Type', 'type', 'One byte in front of the RLP list. Legacy transactions have none.'],
  list: ['List header', 'len', 'RLP prefix: “a list follows, this many bytes long”.'],
  chainId: ['Chain ID', 'id', '1 = Ethereum mainnet. Stops the signature being replayed on another chain.'],
  nonce: ['Nonce', 'id', 'How many transactions this account has sent before. Each number is used once.'],
  gasPrice: ['Gas price', 'gas', 'Wei paid per unit of gas (legacy pricing).'],
  maxPriorityFeePerGas: ['Max priority fee', 'gas', 'The most the sender tips the block proposer, per gas.'],
  maxFeePerGas: ['Max fee', 'gas', 'The most the sender pays per gas in total: base fee + tip.'],
  gasLimit: ['Gas limit', 'gas', 'The most gas this transaction may use.'],
  to: ['To', 'addr', 'Receiving account. Empty means: create a contract.'],
  value: ['Value', 'value', 'Wei sent along. 1 ether = 10¹⁸ wei.'],
  data: ['Data', 'data', 'Calldata for a contract (or init code when creating one).'],
  accessList: ['Access list', 'data', 'Addresses and storage slots the transaction says it will touch.'],
  maxFeePerBlobGas: ['Max blob fee', 'gas', 'The most the sender pays per unit of blob gas.'],
  blobVersionedHashes: ['Blob hashes', 'type', 'One 32-byte commitment per blob. The blobs travel outside the transaction.'],
  authorizationList: ['Authorizations', 'data', 'Signed permissions that point accounts at contract code (EIP-7702).'],
  v: ['v', 'sig', 'Recovery bit packed with the chain ID: 35 + 2 × chain ID + parity (27 or 28 before EIP-155).'],
  yParity: ['y parity', 'sig', 'Recovery bit: 0 or 1. Picks which of two possible public keys signed.'],
  r: ['r', 'sig', 'First half of the ECDSA signature.'],
  s: ['s', 'sig', 'Second half of the ECDSA signature.'],
};
const GAS = new Set(['gasPrice', 'maxPriorityFeePerGas', 'maxFeePerGas', 'maxFeePerBlobGas']);

export function fmtField(key, v) {
  if (key === 'to') return v ? toChecksum(v) : '(empty: creates a contract)';
  if (key === 'value') return `${v.toLocaleString('en-US')} wei = ${formatUnits(v)} ETH`;
  if (GAS.has(key)) return `${v.toLocaleString('en-US')} wei = ${formatUnits(v, 9)} gwei`;
  if (key === 'data') { const n = (v.length - 2) / 2; return n ? `${n} bytes${n >= 4 ? `, selector 0x${v.slice(2, 10)}` : ''}` : '(empty)'; }
  if (key === 'accessList') return v.length ? `${v.length} address(es), ${v.reduce((n, a) => n + a.storageKeys.length, 0)} storage key(s)` : '(empty)';
  if (key === 'blobVersionedHashes') return `${v.length} blob(s)`;
  if (key === 'authorizationList') return `${v.length} authorization(s)`;
  if (key === 'r' || key === 's') return '0x' + v.toString(16).padStart(64, '0');
  if (key === 'chainId' && v == null) return '(none: signed before EIP-155)';
  return typeof v === 'bigint' ? v.toLocaleString('en-US') : String(v);
}

// Fields of a raw transaction for hexView(): [{ key, label, group, start, end, value, info }]
export function txFields(raw) {
  const tx = decodeTx(raw);
  return txSpans(raw).map((sp) => {
    const [label, group, info] = TX_FIELD[sp.key];
    const value = sp.key === 'type' ? `0x0${tx.type}` : sp.key === 'list' ? `${raw.length - sp.end} bytes follow` : fmtField(sp.key, tx[sp.key]);
    return { key: sp.key, label, group, start: sp.start, end: sp.end, value, info, raw: bytesToHex(raw.subarray(sp.start, sp.end)) };
  });
}
