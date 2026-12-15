// Vending contract: the code on the left, its storage on the right. buy() either changes the state and logs an event, or reverts.
import { h, frame, css, btn, seg, status } from '../ui/dom.js?v=99d03820';
import { parseUnits, formatUnits } from '../lib/eth.js?v=99d03820';

css('vending-contract', `
.vc-main { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 14px; margin-bottom: 14px; }
@media (max-width: 720px) { .vc-main { grid-template-columns: 1fr; } }
.vc-code { margin: 0; padding: 10px 0; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--bg-2); overflow-x: auto; font: 14px/1.55 var(--mono); color: var(--text-2); }
.vc-code span { display: block; padding: 0 12px; white-space: pre; min-width: max-content; }
.vc-code span.ok { background: var(--accent-soft); color: var(--text); }
.vc-code span.no { background: var(--bad-soft); color: var(--bad); font-weight: 700; }
.vc-side h4 { margin: 0 0 6px; font: 500 14px var(--sans); color: var(--muted); }
.vc-store { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 0; margin: 0 0 14px; border: 1px solid var(--border-2); border-radius: var(--r-lg); overflow: hidden; font-size: 15px; }
.vc-store dt, .vc-store dd { margin: 0; padding: 7px 10px; background: var(--surface); }
.vc-store dt { font-family: var(--mono); color: var(--text-2); }
.vc-store dd { font-family: var(--mono); color: var(--text); text-align: right; }
.vc-store .ch { background: var(--accent-soft); font-weight: 700; }
.vc-log { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; font: 14px/1.4 var(--mono); color: var(--text); }
.vc-log li { padding: 6px 8px; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); word-break: break-word; }
.vc-log li.none { font-family: var(--sans); color: var(--muted); }
.vc-call { display: flex; gap: 8px 12px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.vc-call .btn, .vc-call .seg button { min-height: 44px; }
`);

// The shown contract. The model below does the same thing, line for line (the numbers are the lines to light up).
const CODE = [
  'contract VendingMachine {',
  '  uint public stock = 3;',
  '  uint public price = 0.01 ether;',
  '  uint public takings;',
  '  event Sold(address buyer, uint left);',
  '',
  '  function buy() public payable {',
  '    require(stock > 0, "sold out");',
  '    require(msg.value >= price, "too little ether");',
  '    stock -= 1;',
  '    takings += msg.value;',
  '    emit Sold(msg.sender, stock);',
  '  }',
  '}',
];
const BUYER = '0x7E5F…5Bdf'; // the toy account of private key 1
const PRICE = parseUnits('0.01');

export default function vendingContract(el) {
  const { body, setFoot } = frame(el, { title: 'A vending machine contract', sub: 'Call buy() with different amounts until it is sold out' });
  let st, value = '0.01';

  const lines = CODE.map((t) => h('span', t || ' '));
  const dd = { stock: h('dd'), price: h('dd'), takings: h('dd'), balance: h('dd') };
  const log = h('ul.vc-log');
  const verdict = h('div', { 'aria-live': 'polite' });
  const valSeg = seg([['0', '0 ETH'], ['0.005', '0.005 ETH'], ['0.01', '0.01 ETH'], ['0.02', '0.02 ETH']], value, (v) => { value = v; });
  const eth = (wei) => `${formatUnits(wei)} ETH`;

  const paint = (changed = [], lit = [], failed = -1) => {
    dd.stock.textContent = String(st.stock);
    dd.price.textContent = eth(PRICE);
    dd.takings.textContent = eth(st.takings);
    dd.balance.textContent = eth(st.takings);
    for (const k of Object.keys(dd)) dd[k].classList.toggle('ch', changed.includes(k));
    lines.forEach((l, i) => { l.className = i === failed ? 'no' : lit.includes(i) ? 'ok' : ''; });
  };

  // buy(): the same checks and updates as lines 8 to 12 of the code
  const buy = () => {
    const sent = parseUnits(value);
    if (!(st.stock > 0)) { paint([], [], 7); verdict.replaceChildren(status(false, `Reverted: "sold out". Nothing changed, and the ${eth(sent)} stays with the caller.`)); return; }
    if (!(sent >= PRICE)) { paint([], [7], 8); verdict.replaceChildren(status(false, `Reverted: "too little ether". Nothing changed, and the ${eth(sent)} stays with the caller.`)); return; }
    st.stock -= 1;
    st.takings += sent;
    log.querySelector('.none')?.remove();
    log.prepend(h('li', `Sold(buyer: ${BUYER}, left: ${st.stock})`));
    paint(['stock', 'takings', 'balance'], [7, 8, 9, 10, 11]);
    verdict.replaceChildren(status(true, sent > PRICE
      ? `Sold. You sent ${eth(sent)} and the code keeps all of it: no line gives change.`
      : `Sold. The contract now holds ${eth(st.takings)}.`));
  };

  const reset = () => {
    st = { stock: 3, takings: 0n };
    value = '0.01'; valSeg.set(value);
    log.replaceChildren(h('li.none', 'No events yet.'));
    verdict.replaceChildren();
    paint();
  };

  body.append(
    h('div.vc-call', h('span.label', 'Ether sent with the call'), valSeg, btn('Call buy()', buy, { cls: 'btn-primary' }), h('span.grow'), btn('Reset', reset, { icon: 'reset' })),
    h('div.vc-main',
      h('pre.vc-code', { tabindex: 0, 'aria-label': 'Contract code' }, lines),
      h('div.vc-side',
        h('h4', 'Storage'),
        h('dl.vc-store', h('dt', 'stock'), dd.stock, h('dt', 'price'), dd.price, h('dt', 'takings'), dd.takings),
        h('h4', 'Balance of the contract'),
        h('dl.vc-store', h('dt', 'ether held'), dd.balance),
        h('h4', 'Events'), log)),
    verdict);
  setFoot(h('span', 'A model of the code shown, run in your browser. Gas fees are left out.'));
  reset();
}
