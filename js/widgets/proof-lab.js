// Proof lab: a small state trie of named accounts. Pick one, get its Merkle proof (as eth_getProof would return it),
// then verify it step by step against the state root. Change the claim or flip a byte and the check fails at a named step.
import { h, frame, css, btn, seg, status, icon, sleep, reducedMotion, short, fmt } from '../ui/dom.js?v=99d03820';
import { Trie, verifyProof, encodeAccount, toNibbles, hexPrefixDecode } from '../lib/trie.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import * as rlp from '../lib/rlp.js?v=99d03820';
import { parseUnits, formatUnits } from '../lib/eth.js?v=99d03820';
import { hexToBytes, bytesToHex, bytesToBig, equal } from '../lib/bytes.js?v=99d03820';

css('proof-lab', `
.pl-seg { margin-bottom: 14px; }
.pl-seg button { min-height: 40px; }
.pl-kv { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px 14px; align-items: center; font-size: 14px; }
@media (max-width: 560px) { .pl-kv { grid-template-columns: 1fr; gap: 2px; } .pl-kv dd { margin-bottom: 8px; } }
.pl-kv dt { color: var(--muted); }
.pl-kv dd { margin: 0; font: 14px/1.5 var(--mono); color: var(--text); word-break: break-all; }
.pl-kv .input { max-width: 180px; font-family: var(--mono); min-height: 44px; }
.pl-kv .u { font-family: var(--sans); color: var(--muted); margin-left: 8px; }
.pl-err { color: var(--bad); font: 14px var(--sans); display: block; }
.pl-h { margin: 18px 0 8px; font: 600 15px var(--sans); color: var(--text); }
.pl-nodes, .pl-steps { display: grid; gap: 6px; list-style: none; padding: 0; margin: 0; }
.pl-node { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; align-items: center; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); }
.pl-node.bad { border-color: var(--bad); background: var(--bad-soft); }
.pl-node.on { border-color: var(--accent); }
.pl-node b { font: 600 14px var(--sans); color: var(--text); }
.pl-node .hx { grid-column: 1; font: 14px var(--mono); color: var(--text-2); word-break: break-all; }
.pl-node .btn { grid-row: 1 / span 2; grid-column: 2; }
.pl-step { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 8px; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); font-size: 14px; line-height: 1.5; color: var(--text-2); animation: rise .2s var(--ease) both; word-break: break-word; }
.pl-step svg { width: 18px; height: 18px; margin-top: 2px; color: var(--good); }
.pl-step.bad { border-color: var(--bad); background: var(--bad-soft); }
.pl-step.bad svg { color: var(--bad); }
.pl-step code { font: 14px var(--mono); color: var(--text); background: none; padding: 0; }
.pl-go { min-height: 44px; }
.pl-idle { font-size: 14px; color: var(--muted); }
`);

// Toy accounts (addresses of the private keys 1, 2, 4, 5, 6, 7, 8, 11): name, address, nonce, balance in ETH.
const PEOPLE = [
  ['Alice', '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf', 3, '12.5'],
  ['Bob', '0x2B5AD5c4795c026514f8317c7a215E218DcCD6cF', 0, '0.8'],
  ['Carol', '0x1efF47bc3a10a45D4B230B5d10E37751FE6AA718', 14, '3'],
  ['Dave', '0xe1AB8145F7E55DC933d51a18c793F901A3A0b276', 1, '40.25'],
  ['Erin', '0xE57bFE9F44b819898F47BF37E5AF72a0783e1141', 7, '1'],
  ['Frank', '0xd41c057fd1c78805AAC12B0A94a405c0461A6FBb', 2, '0.05'],
  ['Grace', '0xF1F6619B38A98d6De0800F1DefC0a6399eB6d30C', 0, '7.77'],
  ['Heidi', '0x3DA8D322CB2435dA26E9C9fEE670f9fB7Fe74E49', 58, '100'],
];
const STRANGER = ['Unknown address', '0x636CC65783084b9F370789c90F733DBBeb88925D', 0, '0'];
const hx = (i) => i.toString(16);
const nib = (a) => a.map(hx).join('');
const code = (t) => h('code', t);
const kindOf = (raw) => { const n = rlp.decode(raw); return n.length === 17 ? 'branch' : hexPrefixDecode(n[0]).leaf ? 'leaf' : 'extension'; };

// The same walk verifyProof does, told as steps. Stops at the first node that does not match.
function walk(root, addr, proof) {
  const steps = [];
  let path = toNibbles(keccak256(hexToBytes(addr))), want = root, from = 'the state root';
  for (let i = 0; i < proof.length; i++) {
    const got = keccak256(proof[i]), N = `Node ${i + 1}`;
    if (!equal(got, want)) { steps.push({ node: i, bad: true, t: [`Keccak-256 of ${N.toLowerCase()} is `, code(short(bytesToHex(got), 6)), `, but ${from} says `, code(short(bytesToHex(want), 6)), `. ${N} is not the node the root commits to.`] }); return steps; }
    steps.push({ node: i, t: [`Keccak-256 of ${N.toLowerCase()} = `, code(short(bytesToHex(got), 6)), `, exactly what ${from} says.`] });
    let node = rlp.decode(proof[i]);
    for (;;) {
      let next;
      if (node.length === 17) {
        const d = path[0]; next = node[d]; path = path.slice(1);
        if (!Array.isArray(next) && !next.length) { steps.push({ node: i, absent: true, t: [`${N} is a branch. The next nibble of the key is `, code(hx(d)), `, and slot ${hx(d)} is empty: no account has this key.`] }); return steps; }
        steps.push({ node: i, t: [`${N} is a branch. The next nibble of the key is `, code(hx(d)), `: follow slot ${hx(d)}.`] });
        from = `slot ${hx(d)} of node ${i + 1}`;
      } else {
        const { leaf, nibbles } = hexPrefixDecode(node[0]), same = nib(path.slice(0, nibbles.length)) === nib(nibbles);
        if (leaf) {
          if (!same || nibbles.length !== path.length) { steps.push({ node: i, absent: true, t: [`${N} is a leaf for a different key: no account has this key.`] }); return steps; }
          const [nonce, balance] = rlp.decode(node[1]);
          steps.push({ node: i, t: [`${N} is a leaf and the remaining ${nibbles.length} nibbles match. It holds nonce `, code(bytesToBig(nonce).toString()), ' and balance ', code(formatUnits(bytesToBig(balance)) + ' ETH'), '.'] });
          return steps;
        }
        if (!same) { steps.push({ node: i, absent: true, t: [`${N} is an extension for the nibbles `, code(nib(nibbles)), ', but the key continues with ', code(nib(path.slice(0, nibbles.length))), ': no account has this key.'] }); return steps; }
        steps.push({ node: i, t: [`${N} is an extension: the key continues with its nibbles `, code(nib(nibbles)), '. Follow its child.'] });
        path = path.slice(nibbles.length); next = node[1]; from = `node ${i + 1}`;
      }
      if (Array.isArray(next)) node = next; else { want = next; break; }
    }
  }
  steps.push({ bad: true, t: ['The proof ends before the key is reached.'] });
  return steps;
}

export default function proofLab(el) {
  const { body, setFoot } = frame(el, { title: 'State proof', sub: 'Pick an account and verify its proof.' });
  const trie = new Trie({ secure: true });
  for (const [, a, nonce, bal] of PEOPLE) trie.put(a, encodeAccount({ nonce, balance: parseUnits(bal) }));
  const root = trie.rootHash, all = [...PEOPLE, STRANGER];
  let who = 0, honest = [], flipped = new Set(), tok = 0, alive = true, claim = 0n, err = '';

  const addrEl = h('dd'), keyEl = h('dd'), nonceEl = h('dd');
  const balIn = h('input.input', { inputmode: 'decimal', 'aria-label': 'Claimed balance in ETH', spellcheck: false });
  const errEl = h('span.pl-err', { role: 'status' });
  const nodesEl = h('ol.pl-nodes'), stepsEl = h('ol.pl-steps', { 'aria-live': 'polite' }), verdict = h('div', { style: { marginTop: '8px' } });
  const nodesH = h('div.pl-h');
  const pick = seg(all.map(([name], i) => [i, name]), who, (v) => load(Number(v)));
  pick.classList.add('pl-seg');

  body.append(pick,
    h('dl.pl-kv',
      h('dt', 'Trusted state root'), h('dd', bytesToHex(root)),
      h('dt', 'Address'), addrEl,
      h('dt', 'Its key in the trie'), keyEl,
      h('dt', 'Claimed balance'), h('dd', balIn, h('span.u', 'ETH'), errEl),
      h('dt', 'Claimed nonce'), nonceEl),
    nodesH, nodesEl, h('div.pl-h', 'Verification'), stepsEl, verdict);

  const proof = () => honest.map((n, i) => { if (!flipped.has(i)) return n; const c = n.slice(); c[c.length >> 1] ^= 1; return c; });
  const clear = (msg) => { tok++; stepsEl.replaceChildren(h('li.pl-idle', msg)); verdict.replaceChildren(); for (const li of nodesEl.children) li.classList.remove('on'); };

  function drawNodes() {
    nodesH.textContent = `Proof: ${honest.length} node${honest.length === 1 ? '' : 's'}, ${fmt(honest.reduce((a, n) => a + n.length, 0))} bytes`;
    nodesEl.replaceChildren(...proof().map((raw, i) => {
      const bad = flipped.has(i), mid = raw.length >> 1, hex = bytesToHex(raw);
      return h(`li.pl-node${bad ? '.bad' : ''}`,
        h('b', `Node ${i + 1}: ${kindOf(honest[i])}, ${raw.length} bytes${bad ? `, byte ${mid + 1} changed` : ''}`),
        h('div.hx', bad ? `…${hex.slice(mid * 2 - 12, mid * 2 + 14)}…` : `${hex.slice(0, 28)}…`),
        btn(bad ? 'Undo the flip' : 'Flip a byte', () => { bad ? flipped.delete(i) : flipped.add(i); drawNodes(); clear('The proof changed. Verify it again.'); sync(); }, { cls: 'btn-sm' }));
    }));
  }
  const sync = () => { resetB.disabled = !flipped.size && claim === parseUnits(all[who][3]) && !err; };

  function load(i) {
    who = i; flipped = new Set(); err = '';
    const [, a, nonce, bal] = all[i];
    honest = trie.prove(a);
    claim = parseUnits(bal);
    addrEl.textContent = a;
    keyEl.textContent = `Keccak-256(address) = ${bytesToHex(keccak256(hexToBytes(a)))}`;
    nonceEl.textContent = String(nonce);
    balIn.value = bal; balIn.classList.remove('bad'); errEl.textContent = '';
    pick.set(i);
    drawNodes(); clear('Not verified yet.'); sync();
  }
  balIn.addEventListener('input', () => {
    try { claim = parseUnits(balIn.value); err = ''; } catch { err = 'Type an amount such as 12.5'; }
    balIn.classList.toggle('bad', !!err); errEl.textContent = err;
    clear(err ? 'Fix the claimed balance first.' : 'The claim changed. Verify it again.'); sync();
  });

  async function verify() {
    if (err) return;
    const my = ++tok, [name, a, nonce] = all[who], p = proof(), steps = walk(root, a, p);
    stepsEl.replaceChildren(); verdict.replaceChildren();
    for (const st of steps) {
      if (my !== tok || !alive) return;
      for (const [k, li] of [...nodesEl.children].entries()) li.classList.toggle('on', k === st.node);
      stepsEl.append(h(`li.pl-step${st.bad ? '.bad' : ''}`, icon(st.bad ? 'x' : 'check'), h('span', st.t)));
      if (!reducedMotion()) await sleep(320);
    }
    if (my !== tok || !alive) return;
    // the verdict comes from the library's verifier
    let value, broken = '';
    try { value = verifyProof(root, a, p, { secure: true }); } catch (e) { broken = e.message; }
    const shown = formatUnits(claim) + ' ETH';
    let ok, text;
    if (broken) { ok = false; text = `Rejected: ${broken}. Nothing is proven about this address.`; }
    else if (!value) { ok = claim === 0n; text = ok ? 'Proven absent: the state root commits to there being no such account, so its balance is 0.' : `Rejected: the proof shows this account does not exist, so its balance is 0, not ${shown}.`; }
    else {
      ok = equal(value, encodeAccount({ nonce, balance: claim }));
      text = ok ? `Proven: the state root commits to ${name} holding ${shown}.` : `Rejected: the nodes are genuine, but the leaf holds ${formatUnits(bytesToBig(rlp.decode(value)[1]))} ETH, not the claimed ${shown}.`;
    }
    verdict.replaceChildren(status(ok, text));
  }

  const resetB = btn('Restore the honest proof', () => load(who), { icon: 'reset' });
  setFoot(btn('Verify', verify, { cls: 'btn-primary pl-go', icon: 'check' }), resetB, h('span.grow'), h('span', `${PEOPLE.length} accounts here. The verifier needs none of them, only the root.`));
  load(0);
  return () => { alive = false; };
}
