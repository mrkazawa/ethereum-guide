// Chapter 3 (Accounts & Keys): Ethereum HD accounts and EIP-712 typed data.
import { readFileSync } from 'node:fs';
import * as hd from '../site/js/lib/hd.js';
import * as E from '../site/js/lib/eth.js';
import * as T from '../site/js/lib/eip712.js';
import { bytesToHex } from '../site/js/lib/bytes.js';

let f = 0;
const eq = (n, a, b) => { if (a !== b) { f++; console.log('FAIL', n, '\n ', a, '\n ', b); } else console.log('ok', n); };
const hex = (b) => '0x' + bytesToHex(b);

/* ---- BIP 39 + BIP 32 + m/44'/60'/0'/0/i: the well-known development mnemonic ---- */
hd.setWordlist(readFileSync(new URL('../site/data/bip39-english.txt', import.meta.url), 'utf8').trim().split(/\s+/));
const DEV = 'test test test test test test test test test test test junk';
eq('dev mnemonic checksum', hd.mnemonicToEntropy(DEV).valid, true);
const master = hd.masterFromSeed(hd.mnemonicToSeed(DEV));
const account = (m, i) => E.toChecksum(E.addressFromPub(hd.derivePath(m, `m/44'/60'/0'/0/${i}`).at(-1).publicKey));
eq('dev account 0', account(master, 0), '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266');
eq('dev account 1', account(master, 1), '0x70997970C51812dc3A010C7d01b50e0d17dc79C8');
eq('dev account 0 private key', hex(hd.derivePath(master, "m/44'/60'/0'/0/0").at(-1).key.toString(16).padStart(64, '0').match(/../g).map((x) => parseInt(x, 16))), '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80');
// the account xpub (no private key) derives the same addresses
const watch = hd.deriveChild(hd.neuter(hd.derivePath(master, "m/44'/60'/0'").at(-1)), 0);
eq('account 1 from public keys only', E.toChecksum(E.addressFromPub(hd.deriveChild(watch, 1).publicKey)), '0x70997970C51812dc3A010C7d01b50e0d17dc79C8');
// a passphrase gives a different wallet
eq('passphrase changes the accounts', account(hd.masterFromSeed(hd.mnemonicToSeed(DEV, 'x')), 0) !== account(master, 0), true);

/* ---- EIP-712: the "Mail" example from the specification ---- */
const types = {
  Person: [{ name: 'name', type: 'string' }, { name: 'wallet', type: 'address' }],
  Mail: [{ name: 'from', type: 'Person' }, { name: 'to', type: 'Person' }, { name: 'contents', type: 'string' }],
};
const domain = { name: 'Ether Mail', version: '1', chainId: 1, verifyingContract: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC' };
const mail = {
  from: { name: 'Cow', wallet: '0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826' },
  to: { name: 'Bob', wallet: '0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB' },
  contents: 'Hello, Bob!',
};
eq('712 encodeType', T.encodeType('Mail', types), 'Mail(Person from,Person to,string contents)Person(string name,address wallet)');
eq('712 typeHash', hex(T.typeHash('Mail', types)), '0xa0cedeb2dc280ba39b857546d74f5549c3a1d7bdc2dd96bf881f76108e23dac2');
eq('712 domain type', T.encodeType('EIP712Domain', { EIP712Domain: T.domainType(domain) }), 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)');
eq('712 domain separator', hex(T.domainSeparator(domain)), '0xf2cee375fa42b42143804025fc449deafd50cc031ca257e0b194a650a912090f');
eq('712 struct hash', hex(T.hashStruct('Mail', mail, types)), '0xc52c0ee5d84264471806290a3f2c4cecfc5490626bf912d01f240d7a274b371e');
eq('712 digest', hex(T.digest(domain, 'Mail', mail, types)), '0xbe609aee343fb3c4b28e1df9e632fca64fcfaede20f02e86244efddf30957bd2');
// the spec signs with the private key keccak256("cow"); its address is the "from" wallet
const cow = BigInt(hex(E.keccak256(new TextEncoder().encode('cow'))));
eq('712 cow address', E.toChecksum(E.addressFromPriv(cow)), mail.from.wallet);
const sig = E.signHash(T.digest(domain, 'Mail', mail, types), cow);
eq('712 signature r', '0x' + sig.r.toString(16), '0x4355c47d63924e8a72e509b65029052eb6c299d53a04e167c5775fd466751c9d');
eq('712 signature s', '0x' + sig.s.toString(16).padStart(64, '0'), '0x07299936d304c153f6443dfa05f40ff007d72911b6f72307f996231605b91562');
eq('712 signature v', 27 + Number(sig.yParity), 28);
eq('712 recover', E.toChecksum(E.recoverAddress(T.digest(domain, 'Mail', mail, types), sig)), mail.from.wallet);
// another chain ID gives another domain separator, so the signature does not carry over
eq('712 chain id binds', hex(T.domainSeparator({ ...domain, chainId: 10 })) !== hex(T.domainSeparator(domain)), true);
// arrays and nested dependencies sort alphabetically after the primary type
eq('712 encodeType order', T.encodeType('A', { A: [{ name: 'c', type: 'C[]' }, { name: 'b', type: 'B' }], B: [{ name: 'x', type: 'uint256' }], C: [{ name: 'b', type: 'B' }] }), 'A(C[] c,B b)B(uint256 x)C(B b)');

console.log(f ? `${f} FAILED` : 'keys: all passed');
process.exit(f ? 1 : 0);
