import * as hd from '../site/js/lib/hd.js';
let f = 0; const eq = (n, a, b) => { if (a !== b) { f++; console.log('FAIL', n, '\n ', a, '\n ', b); } else console.log('ok', n); };
const m = hd.masterFromSeed('000102030405060708090a0b0c0d0e0f');
eq('m xprv', hd.serialize(m, false), 'xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi');
eq('m xpub', hd.serialize(m, true), 'xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8');
const c = hd.derivePath(m, "m/0'");
eq("m/0' xprv", hd.serialize(c[1], false), 'xprv9uHRZZhk6KAJC1avXpDAp4MDc3sQKNxDiPvvkX8Br5ngLNv1TxvUxt4cV1rGL5hj6KCesnDYUhd7oWgT11eZG7XnxHrnYeSvkzY7d2bhkJ7');
// public derivation equals private derivation for normal child
const a = hd.deriveChild(c[1], 1), b = hd.deriveChild(hd.neuter(c[1]), 1);
eq('pub derivation', Buffer.from(a.publicKey).toString('hex'), Buffer.from(b.publicKey).toString('hex'));

// BIP39 (Trezor vector 1)
import { readFileSync } from 'node:fs';
hd.setWordlist(readFileSync(new URL('../site/data/bip39-english.txt', import.meta.url), 'utf8').trim().split(/\s+/));
const mn = hd.entropyToMnemonic(new Uint8Array(16));
eq('bip39 words', mn.words.join(' '), 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
eq('bip39 seed', Buffer.from(hd.mnemonicToSeed(mn.words.join(' '), 'TREZOR')).toString('hex'), 'c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04');
eq('bip39 roundtrip', hd.mnemonicToEntropy(mn.words.join(' ')).valid, true);
process.exit(f ? 1 : 0);
