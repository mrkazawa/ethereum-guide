// Chapter 2 extras: SHA3-256 (the NIST variant of Keccak), checked against the FIPS 202 example values.
import { sha3_256, sha3Pad } from '../site/js/lib/sha3.js';
import { keccak256, keccakPad } from '../site/js/lib/keccak.js';
import { bytesToHex, utf8 } from '../site/js/lib/bytes.js';

let fail = 0, n = 0;
const eq = (name, got, want) => { n++; if (got !== want) { fail++; console.log(`FAIL ${name}\n  got  ${got}\n  want ${want}`); } };

eq('sha3-256 empty', bytesToHex(sha3_256('')), 'a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a');
eq('sha3-256 abc', bytesToHex(sha3_256('abc')), '3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532');
eq('sha3-256 448 bits', bytesToHex(sha3_256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')), '41c0dba2a9d6240849100376a8235e2c82e1b9998a999e21db32dd97496d3376');
eq('keccak-256 empty', bytesToHex(keccak256('')), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
eq('keccak-256 abc', bytesToHex(keccak256('abc')), '4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
// the two paddings differ in exactly one byte
const a = keccakPad(utf8('abc')), b = sha3Pad(utf8('abc'));
eq('pad byte keccak', a[3], 0x01);
eq('pad byte sha3', b[3], 0x06);
eq('pads differ in one byte', a.filter((x, i) => x !== b[i]).length, 1);
// a message of rate − 1 bytes gets the single padding byte 0x81 (keccak) / 0x86 (sha3)
eq('one-byte pad', keccakPad(new Uint8Array(135))[135], 0x81);
eq('one-byte pad sha3', sha3Pad(new Uint8Array(135))[135], 0x86);
eq('full block adds a block', keccakPad(new Uint8Array(136)).length, 272);

console.log(`crypto: ${n} checks, ${fail} failed`);
process.exit(fail ? 1 : 0);
