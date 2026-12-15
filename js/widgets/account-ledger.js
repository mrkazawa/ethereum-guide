// Account ledger: three accounts, balances as numbers, a nonce that counts transactions and stops replays.
import { h, frame, css, btn, seg } from '../ui/dom.js?v=99d03820';
import { parseUnits, formatUnits } from '../lib/eth.js?v=99d03820';

css('account-ledger', `
.al-table { width: 100%; border-collapse: collapse; font-size: 15px; margin-bottom: 14px; }
.al-table th { text-align: left; font-weight: 500; font-size: 14px; color: var(--muted); padding: 4px 8px; }
.al-table td { padding: 8px; border-top: 1px solid var(--border); /* divider */ vertical-align: top; }
.al-table td.n, .al-table th.n { text-align: right; }
.al-table td.n { font-family: var(--mono); color: var(--text); }
.al-table td b { color: var(--text); }
.al-kind { display: block; font-size: 14px; color: var(--muted); }
.al-wei { display: block; font-size: 14px; color: var(--muted); word-break: break-all; }
.al-table td.hit { background: var(--accent-soft); }
.al-form { display: grid; grid-template-columns: auto auto minmax(110px, 1fr); gap: 10px 14px; align-items: end; margin-bottom: 12px; }
@media (max-width: 620px) { .al-form { grid-template-columns: 1fr; } }
.al-act { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.al-act .btn { min-height: 44px; }
.al-log { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.al-log li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 10px; align-items: baseline; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); font-size: 14px; color: var(--text-2); }
.al-log li.no { background: var(--bad-soft); }
.al-log .tx { font-family: var(--mono); color: var(--text); }
.al-log .why { grid-column: 2; }
.al-empty { font-size: 14px; color: var(--muted); }
`);

const ACCTS = [
  { id: 'alice', name: 'Alice', kind: 'key', eth: '5', nonce: 0 },
  { id: 'bob', name: 'Bob', kind: 'key', eth: '2', nonce: 0 },
  { id: 'shop', name: 'Shop', kind: 'code', eth: '0', nonce: 1 },
];
const KIND = { key: 'externally owned: a key signs for it', code: 'contract: code controls it' };

export default function accountLedger(el) {
  const { body, setFoot } = frame(el, { title: 'Three accounts', sub: 'Send ether, overspend, then replay a transaction' });
  let accts, last, from = 'alice', to = 'bob';

  const tbody = h('tbody');
  const log = h('ul.al-log', { 'aria-live': 'polite' });
  const amount = h('input.input', { type: 'text', inputmode: 'decimal', value: '1', 'aria-label': 'Amount in ETH', id: 'al-amount' });
  const names = ACCTS.map((a) => [a.id, a.name]);
  const fromSeg = seg(names, from, (v) => { from = v; });
  const toSeg = seg(names, to, (v) => { to = v; });
  const get = (id) => accts.find((a) => a.id === id);
  const eth = (wei) => `${formatUnits(wei)} ETH`;

  const paint = (hit = []) => {
    tbody.replaceChildren(...accts.map((a) => h('tr',
      h('td', h('b', a.name), h('span.al-kind', KIND[a.kind])),
      h(`td.n${hit.includes(a.id) ? '.hit' : ''}`, eth(a.wei), h('span.al-wei', `${a.wei.toLocaleString('en-US')} wei`)),
      h(`td.n${hit[0] === a.id ? '.hit' : ''}`, String(a.nonce)))));
  };

  const note = (ok, tx, why) => {
    log.querySelector('.al-empty')?.remove();
    log.prepend(h(`li${ok ? '' : '.no'}`,
      h(`span.chip.${ok ? 'good' : 'bad'}`, ok ? 'applied' : 'rejected'),
      h('span.tx', `${get(tx.from).name} → ${get(tx.to).name} · ${eth(tx.wei)} · nonce ${tx.nonce}`),
      h('span.why', why)));
    while (log.children.length > 4) log.lastChild.remove();
  };

  // The checks every node makes before it changes any number.
  const run = (tx, replay) => {
    const s = get(tx.from), r = get(tx.to);
    if (tx.nonce !== s.nonce) { note(false, tx, `Nonce ${tx.nonce} was already used. ${s.name}’s next transaction must carry nonce ${s.nonce}.`); return paint(); }
    if (tx.wei > s.wei) { note(false, tx, `${s.name} holds ${eth(s.wei)}. No account can go below zero.`); return paint(); }
    s.wei -= tx.wei; r.wei += tx.wei; s.nonce += 1;
    note(true, tx, `${s.name}’s nonce is now ${s.nonce}.${replay ? '' : ' The two balances changed; no coin moved.'}`);
    paint([tx.from, tx.to]);
  };

  const send = () => {
    let wei;
    try { wei = parseUnits(amount.value); amount.classList.remove('bad'); } catch { amount.classList.add('bad'); log.querySelector('.al-empty')?.remove(); log.prepend(h('li.no', h('span.chip.bad', 'not sent'), h('span', 'Type the amount as a number, like 1 or 0.25.'))); return; }
    const s = get(from);
    if (s.kind === 'code') { log.querySelector('.al-empty')?.remove(); log.prepend(h('li.no', h('span.chip.bad', 'not sent'), h('span', 'Shop is a contract account. It has no key, so it cannot sign a transaction.'))); return; }
    last = { from, to, wei, nonce: s.nonce }; // signing fixes these four values
    replayB.disabled = false;
    run(last, false);
  };

  const replayB = btn('Replay last transaction', () => last && run(last, true));
  const reset = () => {
    accts = ACCTS.map((a) => ({ ...a, wei: parseUnits(a.eth) }));
    last = null; replayB.disabled = true;
    from = 'alice'; to = 'bob'; fromSeg.set(from); toSeg.set(to);
    amount.value = '1'; amount.classList.remove('bad');
    log.replaceChildren(h('li.al-empty', h('span', 'No transactions yet.')));
    paint();
  };

  body.append(
    h('table.al-table', h('thead', h('tr', h('th', 'Account'), h('th.n', 'Balance'), h('th.n', 'Nonce'))), tbody),
    h('div.al-form',
      h('div.field', h('label', 'From'), fromSeg),
      h('div.field', h('label', 'To'), toSeg),
      h('div.field', h('label', { for: 'al-amount' }, 'Amount (ETH)'), amount)),
    h('div.al-act', btn('Sign and send', send, { cls: 'btn-primary' }), replayB, h('span.grow'), btn('Reset', reset, { icon: 'reset' })),
    log);
  setFoot(h('span', 'Fees are left out here. A contract’s nonce starts at 1 and counts the contracts it creates.'));
  reset();
}
