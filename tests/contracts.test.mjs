// Chapter 6: token rules, the reentrancy exploit and its fixes, a real proxy, EIP-1967 and EIP-7702 values.
import * as C from '../site/js/lib/contracts.js';
import { encodeCall, decodeCall, selector, eventTopic } from '../site/js/lib/abi.js';
import { toChecksum, txSender, txFromRpc, formatUnits } from '../site/js/lib/eth.js';
import { TX_ERC20, TX_SETCODE } from '../site/js/lib/data.js';
import { swapOut, swapIn, trade } from '../site/js/lib/amm.js';
import { bytesToHex as hx, hexToBytes } from '../site/js/lib/bytes.js';

let fail = 0;
const eq = (n, a, b) => { if (String(a) !== String(b)) { fail++; console.log('FAIL', n, '\n  got ', a, '\n  want', b); } };
const throws = (n, fn, msg) => { try { fn(); fail++; console.log('FAIL', n, 'did not throw'); } catch (e) { eq(n, e.message, msg); } };
const E = 10n ** 18n;

// ERC-20 model
const t = new C.Token([['a', 100n], ['b', 50n]]);
t.transfer('a', 'b', 30n);
eq('transfer', `${t.balanceOf('a')} ${t.balanceOf('b')}`, '70 80');
throws('transfer too much', () => t.transfer('a', 'b', 71n), 'balance too low');
throws('no allowance', () => t.transferFrom('x', 'a', 'x', 1n), 'allowance too low');
t.approve('a', 'x', 40n);
t.transferFrom('x', 'a', 'c', 25n);
eq('transferFrom', `${t.balanceOf('a')} ${t.balanceOf('c')} ${t.allowance('a', 'x')}`, '45 25 15');
throws('past allowance', () => t.transferFrom('x', 'a', 'c', 16n), 'allowance too low');
t.approve('a', 'x', 500n);
throws('allowance above balance', () => t.transferFrom('x', 'a', 'c', 46n), 'balance too low');
eq('failed calls change nothing', `${t.balanceOf('a')} ${t.allowance('a', 'x')} ${t.logs.length}`, '45 500 4');
t.approve('b', 'x', C.MAX_UINT);
t.transferFrom('x', 'b', 'x', 80n);
eq('unlimited approval drains and stays', `${t.balanceOf('b')} ${t.balanceOf('x')} ${t.allowance('b', 'x') === C.MAX_UINT}`, '0 80 true');
eq('selectors', ['balanceOf(address)', 'transfer(address,uint256)', 'approve(address,uint256)', 'allowance(address,address)', 'transferFrom(address,address,uint256)', 'ownerOf(uint256)'].map((s) => hx(selector(s))).join(' '), '70a08231 a9059cbb 095ea7b3 dd62ed3e 23b872dd 6352211e');
eq('Transfer topic', hx(eventTopic('Transfer(address,address,uint256)')), 'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef');
eq('Approval topic', hx(eventTopic('Approval(address,address,uint256)')), '8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925');
const [to, amount] = decodeCall('transfer(address,uint256)', TX_ERC20.input);
eq('real USDT transfer', `${toChecksum(to)} ${amount} ${formatUnits(amount, 6)} ${(TX_ERC20.input.length - 2) / 2}`, '0x74AA5387681505c806FF1E972B12cdfd01406828 39600000 39.6 68');

// AMM numbers quoted in the lesson (pool 1,000 ETH / 2,000,000 USD, 6 decimals)
const X = 1000n * E, Y = 2000000n * 10n ** 6n;
eq('sell 1 ETH', swapOut(X, Y, E), 1992013962n);
eq('sell 10 ETH', swapOut(X, Y, 10n * E), 19743160687n);
eq('sell 100 ETH', swapOut(X, Y, 100n * E), 181322178776n);
eq('sell 10 ETH, no fee', swapOut(X, Y, 10n * E, 0n), 19801980198n);
eq('sell 10 ETH, 10x deeper pool', swapOut(10n * X, 10n * Y, 10n * E), 19920139620n);
eq('buy 10 ETH', swapIn(Y, X, 10n * E), 20262808628n);
const after = trade({ x: X, y: Y }, 100n * E).pool;
eq('price after 100 ETH', (Number(after.y) / 1e6 / (Number(after.x) / 1e18)).toFixed(2), '1653.34');

// reentrancy: real bytecode in the library EVM
const run = (k) => { const r = C.reentrancyAttack(k); return { r, bank: r.world.get(C.BANK).balance, att: r.world.get(C.ATTACKER).balance, calls: r.events.filter((e) => e.type === 'call' && e.to === C.BANK && !e.value).length, reverts: r.events.filter((e) => e.type === 'revert').length, depth: Math.max(...r.events.map((e) => e.depth)) }; };
let a = run('vulnerable');
eq('exploit drains the bank', `${a.r.result.success} ${a.bank} ${a.att} ${a.calls} ${a.reverts} ${a.depth}`, `true 0 ${4n * E} 4 0 8`);
eq('record unchanged while the stack is deep', a.r.events.filter((e) => e.type === 'call' && e.to === C.ATTACKER && e.depth > 0).every((e) => e.state.record === E), true);
eq('record cleared only at the end', a.r.events.at(-1).state.record, 0n);
for (const k of ['effects', 'lock']) {
  a = run(k);
  eq(`${k}: second entry reverts, nothing stolen`, `${a.r.result.success} ${a.bank} ${a.att} ${a.calls} ${a.reverts} ${a.depth}`, `true ${3n * E} ${E} 2 1 3`);
}
eq('effects: record is zero before the ether leaves', run('effects').r.events.find((e) => e.type === 'call' && e.to === C.ATTACKER && e.depth > 0).state.record, 0n);

// proxy: DELEGATECALL runs the implementation on the proxy's storage
eq('EIP-1967 slot', '0x' + C.IMPL_SLOT.toString(16), '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc');
const owner = '0x7e5f4552091a69125d5dfcb7b8c2659029395bdf';
let world = C.proxyWorld(owner);
const call = (caller, calldata) => { const r = C.callTrace({ world, to: C.PROXY, caller, calldata, gas: 1000000 }); world = r.world; return r; };
const slots = () => { const s = world.get(C.PROXY).storage; return [0n, 1n, 2n, C.IMPL_SLOT].map((k) => (s.get(k) || 0n).toString(16)).join(' '); };
const word = (addr) => hexToBytes(addr.slice(2).padStart(64, '0'));
const add5 = encodeCall(C.ADD_SIG, [5n]);
let r = call(C.USER, add5);
eq('v1 through the proxy', slots(), `${owner.slice(2)} 5 0 1001`);
eq('the hop is a delegate call', r.events.filter((e) => e.delegate).map((e) => `${e.to} ${e.code}`).join(), `${C.PROXY} ${C.IMPL.v1}`);
eq('implementations keep no data', Object.values(C.IMPL).map((x) => world.get(x).storage.size).join(), '0,0,0');
call(C.USER, word(C.IMPL.v2));
eq('only the admin upgrades', slots(), `${owner.slice(2)} 5 0 1001`);
call(C.ADMIN, word(C.IMPL.v2));
eq('upgrade keeps the data', slots(), `${owner.slice(2)} 5 0 1002`);
call(C.USER, add5);
eq('v2: new behaviour, same storage', slots(), `${owner.slice(2)} a 1 1002`);
call(C.ADMIN, word(C.IMPL.bad));
call(C.USER, add5);
eq('swapped layout corrupts the owner', slots(), `7e5f4552091a69125d5dfcb7b8c2659029395be4 a 1 1bad`);
eq('unknown selector reverts through the proxy', call(C.USER, encodeCall('transfer(address,uint256)', [owner, 1n])).result.success, false);

// EIP-7702: the real authorization in TX_SETCODE
const auth = TX_SETCODE.authorizationList[0];
eq('authorization hash', hx(C.authHash(auth)), 'e5684703ab186e311ebe49f26ab09e1edbe0bbfd4b3b757fdbf71f1aa97c12c5');
eq('authorizing account', toChecksum(C.authSigner(auth)), '0xe39e2420029EE4DA34Ec95B5113c27943A43669B');
eq('the account appears in the batch it authorized', TX_SETCODE.input.includes(C.authSigner(auth).slice(2).toLowerCase()), true);
eq('someone else sent and paid', toChecksum(txSender(txFromRpc(TX_SETCODE))), '0x70Be3F4791388Eb1577588B551bC82Eef7E3d7f0');
eq('delegation pointer', C.delegation(auth.address), '0xef0100000000009b1d0af20d8c6d0a44e162d11f9b8f00');
eq('pointer is 23 bytes', (C.delegation(auth.address).length - 2) / 2, 23);

console.log(`contracts: ${fail} failed`);
process.exit(fail ? 1 : 0);
