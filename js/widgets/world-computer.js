// World computer: five nodes hold the same small state and each re-runs every transaction. A node that reports another result is ignored.
import { h, frame, css, btn, status, reducedMotion } from '../ui/dom.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import { bytesToHex } from '../lib/bytes.js?v=99d03820';

css('world-computer', `
.wc-top { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.wc-top .btn { min-height: 44px; }
.wc-cheat { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-size: 15px; color: var(--text-2); cursor: pointer; }
.wc-cheat input { width: 20px; height: 20px; accent-color: var(--accent-fill); }
.wc-tx { font-size: 15px; color: var(--text-2); min-height: 1.5em; margin-bottom: 10px; }
.wc-tx b { color: var(--text); }
.wc-nodes { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin-bottom: 12px; }
.wc-node { border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); padding: 10px; min-width: 0; transition: border-color .2s var(--ease), background-color .2s var(--ease); }
.wc-node.run { border-color: var(--accent); background: var(--accent-soft); }
.wc-node.off { border-color: var(--bad); background: var(--bad-soft); }
.wc-node h4 { margin: 0 0 6px; font: 700 15px var(--sans); color: var(--text); display: flex; justify-content: space-between; gap: 6px; align-items: center; }
.wc-node dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 2px 8px; font-size: 14px; }
.wc-node dt { color: var(--muted); }
.wc-node dd { margin: 0; text-align: right; font-family: var(--mono); color: var(--text); }
.wc-node dd.ch { color: var(--accent); font-weight: 700; }
.wc-node.off dd.ch { color: var(--bad); }
.wc-fp { margin-top: 6px; padding-top: 6px; display: flex; justify-content: space-between; gap: 6px; font-size: 14px; color: var(--muted); }
.wc-fp code { font-family: var(--mono); color: var(--text); background: none; padding: 0; }
`);

const N = 5, CHEAT = 3; // node 4 is the one that can cheat
const START = { alice: 10, bob: 5, counter: 0 };
// The fingerprint is a real Keccak-256 hash of the state, cut to 4 bytes for display.
const print = (st) => bytesToHex(keccak256(`alice=${st.alice};bob=${st.bob};counter=${st.counter}`)).slice(0, 8);

export default function worldComputer(el) {
  const { body, setFoot } = frame(el, { title: 'Five nodes, one state', sub: 'Send a transaction, then make node 4 cheat' });
  let truth, nodes, timers = [], cheat = false;

  const txLine = h('div.wc-tx', { 'aria-live': 'polite' });
  const grid = h('div.wc-nodes');
  const verdict = h('div');
  const cheatBox = h('input', { type: 'checkbox', on: { change: () => { cheat = cheatBox.checked; if (!cheat) resync(); settle(); } } });

  const cards = Array.from({ length: N }, (_, i) => {
    const dd = { alice: h('dd'), bob: h('dd'), counter: h('dd') };
    const tag = h('span.chip');
    const fp = h('code');
    const card = h('div.wc-node',
      h('h4', `Node ${i + 1}`, tag),
      h('dl', h('dt', 'Alice'), dd.alice, h('dt', 'Bob'), dd.bob, h('dt', 'Counter'), dd.counter),
      h('div.wc-fp', 'fingerprint', fp));
    grid.append(card);
    return { card, dd, tag, fp };
  });

  const stop = () => { timers.forEach(clearTimeout); timers = []; };

  // Draw node i from its own copy of the state.
  const paint = (i, changed = [], st = nodes[i], ref = truth) => {
    const c = cards[i];
    c.dd.alice.textContent = `${st.alice} ETH`;
    c.dd.bob.textContent = `${st.bob} ETH`;
    c.dd.counter.textContent = String(st.counter);
    for (const k of Object.keys(c.dd)) c.dd[k].classList.toggle('ch', changed.includes(k));
    c.fp.textContent = print(st);
    const ok = print(st) === print(ref);
    c.card.classList.toggle('off', !ok);
    c.tag.className = `chip ${ok ? 'good' : 'bad'}`;
    c.tag.textContent = ok ? 'agrees' : 'rejected';
  };

  const verdictNow = () => {
    const bad = nodes.filter((st) => print(st) !== print(truth)).length;
    verdict.replaceChildren(bad
      ? status(false, `Node 4 reports fingerprint ${print(nodes[CHEAT])}. The other ${N - bad} re-ran the transaction, got ${print(truth)}, and ignore node 4.`)
      : status(true, `All ${N} nodes computed the same state: fingerprint ${print(truth)}.`));
  };

  const settle = () => { stop(); cards.forEach((c, i) => { c.card.classList.remove('run'); paint(i); }); verdictNow(); };
  const resync = () => { nodes[CHEAT] = { ...truth }; };

  // The rules every honest node applies. Returns the changed keys, or a reason to reject.
  const apply = (st, tx) => {
    if (tx === 'pay') {
      if (st.alice < 1) return { error: 'Alice has 0 ETH, so every node rejects it.' };
      st.alice -= 1; st.bob += 1;
      return { changed: ['alice', 'bob'] };
    }
    st.counter += 1;
    return { changed: ['counter'] };
  };

  const send = (tx) => {
    settle();
    const label = tx === 'pay' ? 'Alice sends 1 ETH to Bob' : 'Alice calls increment() on the counter';
    const before = nodes.map((st) => ({ ...st })), was = { ...truth };
    const res = apply(truth, tx);
    if (res.error) { txLine.replaceChildren(h('b', label), `: ${res.error}`); return; }
    nodes.forEach((st, i) => {
      apply(st, tx);
      if (cheat && i === CHEAT && tx === 'pay') st.bob += 100;   // the lie: 100 ETH out of nowhere
      if (cheat && i === CHEAT && tx !== 'pay') st.counter += 6;  // the lie: a different count
    });
    txLine.replaceChildren(h('b', label), '. It spreads from node to node, and each one runs it.');
    if (reducedMotion()) { cards.forEach((_, i) => paint(i, res.changed)); verdictNow(); return; }
    // show the old state first, then let each node run the transaction in turn
    cards.forEach((_, i) => paint(i, [], before[i], was));
    verdict.replaceChildren();
    cards.forEach((c, i) => {
      timers.push(setTimeout(() => { c.card.classList.add('run'); paint(i, res.changed); }, 200 + i * 260));
      timers.push(setTimeout(() => c.card.classList.remove('run'), 700 + i * 260));
    });
    timers.push(setTimeout(verdictNow, 300 + N * 260));
  };

  const reset = () => {
    stop();
    truth = { ...START };
    nodes = Array.from({ length: N }, () => ({ ...START }));
    cheat = cheatBox.checked = false;
    txLine.textContent = 'No transaction yet. Every node starts with the same state.';
    settle();
  };

  body.append(
    h('div.wc-top',
      btn('Send 1 ETH to Bob', () => send('pay'), { cls: 'btn-primary' }),
      btn('Call increment()', () => send('inc')),
      h('label.wc-cheat', cheatBox, 'Node 4 cheats'),
      h('span.grow'),
      btn('Reset', reset, { icon: 'reset' })),
    txLine, grid, verdict);
  setFoot(h('span', 'A toy with 5 nodes. The fingerprint is the first 4 bytes of a hash of the node’s state.'));
  reset();
  return stop;
}
