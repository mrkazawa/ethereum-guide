// Chain links: four small blocks tied together by real Keccak-256 hashes. Change an old transaction and every later link breaks.
import { h, frame, css, btn, status, short } from '../ui/dom.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import { bytesToHex } from '../lib/bytes.js?v=99d03820';

css('chain-links', `
.cl-chain { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; margin-bottom: 12px; }
.cl-b { border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); padding: 10px; min-width: 0; display: grid; gap: 8px; align-content: start; }
.cl-b.broken { border-color: var(--bad); background: var(--bad-soft); }
.cl-b h4 { margin: 0; font: 700 15px var(--sans); color: var(--text); display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.cl-f { display: grid; gap: 2px; font-size: 14px; color: var(--muted); }
.cl-f code { font: 14px/1.4 var(--mono); color: var(--text); background: none; padding: 0; }
.cl-f.bad code { color: var(--bad); font-weight: 700; }
.cl-f.new code { color: var(--accent); font-weight: 700; }
.cl-txs { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; font-size: 14px; color: var(--text); }
.cl-txs li { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-height: 28px; }
.cl-txs input { width: 64px; min-height: 40px; padding: 4px 8px; font: 16px var(--mono); color: var(--text); background: var(--bg); border: 1px solid var(--accent); border-radius: var(--r); }
.cl-act { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.cl-act .btn { min-height: 44px; }
`);

const TXS = [
  ['Alice pays Bob 2 ETH', 'Carol pays Dan 1 ETH'],
  ['Bob pays Carol 5 ETH', 'Dan pays Alice 3 ETH'],
  ['Carol pays Alice 4 ETH', 'Alice pays Dan 1 ETH'],
  ['Dan pays Bob 2 ETH', 'Bob pays Alice 1 ETH'],
];
const EDIT = 1, AMOUNT = '5'; // block 2, first transaction
const hex = (text) => bytesToHex(keccak256(text));
const GENESIS = hex('block 0');

export default function chainLinks(el) {
  const { body, setFoot } = frame(el, { title: 'Four linked blocks', sub: 'Change the amount in block 2' });
  let blocks, agreed;

  // A toy header: the block number, the parent hash and the transactions. The hash is real Keccak-256.
  const hashOf = (b) => hex(`${b.n}|${b.parent}|${b.txs.join(';')}`);
  const amount = h('input', { type: 'text', inputmode: 'numeric', maxlength: 6, 'aria-label': 'Amount Bob pays Carol in block 2' });
  amount.addEventListener('input', () => { blocks[EDIT].txs[0] = `Bob pays Carol ${amount.value.trim()} ETH`; paint(); });

  const chain = h('div.cl-chain');
  const verdict = h('div', { 'aria-live': 'polite' });
  const cards = TXS.map((txs, i) => {
    const tag = h('span.chip'), parent = h('code'), hash = h('code');
    const pf = h('div.cl-f', 'parent hash', parent), hf = h('div.cl-f', 'hash of this block', hash);
    const list = h('ul.cl-txs', txs.map((t, j) => (i === EDIT && j === 0 ? h('li', 'Bob pays Carol', amount, 'ETH') : h('li', t))));
    const card = h('div.cl-b', h('h4', `Block ${i + 1}`, tag), pf, list, hf);
    chain.append(card);
    return { card, tag, parent, hash, pf, hf };
  });

  const firstBroken = () => blocks.findIndex((b, i) => i > 0 && b.parent !== hashOf(blocks[i - 1]));

  function paint() {
    const broken = firstBroken();
    blocks.forEach((b, i) => {
      const c = cards[i], hNow = hashOf(b);
      const linkBad = i > 0 && b.parent !== hashOf(blocks[i - 1]);
      const changed = hNow !== agreed[i];
      c.parent.textContent = short(b.parent, 6);
      c.hash.textContent = short(hNow, 6);
      c.pf.classList.toggle('bad', linkBad);
      c.hf.classList.toggle('new', changed);
      c.card.classList.toggle('broken', linkBad);
      c.tag.className = `chip ${linkBad ? 'bad' : changed ? 'accent' : 'good'}`;
      c.tag.textContent = linkBad ? 'link broken' : changed ? 'new hash' : 'as agreed';
    });
    relink.disabled = broken < 0;
    const edited = blocks.map((b, i) => (hashOf(b) !== agreed[i] ? i + 1 : 0)).filter(Boolean);
    verdict.replaceChildren(
      broken > 0 ? status(false, `Block ${broken + 1} stores parent hash ${short(blocks[broken].parent, 6)}, but block ${broken} now hashes to ${short(hashOf(blocks[broken - 1]), 6)}. The link is broken.`)
        : edited.length ? status(false, `Every link matches again, but only because block${edited.length > 1 ? 's' : ''} ${edited.join(', ')} got a new hash. Validators voted for the old hashes, so every node keeps the original chain.`)
          : status(true, 'Every parent hash matches the block before it. This is the chain the network agreed on.'));
  }

  // Repair one link: write the previous block's new hash into the next block, which changes that block's own hash.
  const relink = btn('Re-link the next block', () => { const i = firstBroken(); if (i > 0) { blocks[i].parent = hashOf(blocks[i - 1]); paint(); } });

  const reset = () => {
    blocks = [];
    TXS.forEach((txs, i) => blocks.push({ n: i + 1, parent: i ? hashOf(blocks[i - 1]) : GENESIS, txs: [...txs] }));
    agreed = blocks.map(hashOf);
    amount.value = AMOUNT;
    paint();
  };

  body.append(chain, verdict, h('div.cl-act', relink, h('span.grow'), btn('Reset', reset, { icon: 'reset' })));
  setFoot(h('span', 'Toy blocks: the hash covers the block number, the parent hash and the transactions. Hashes are shortened.'));
  reset();
}
