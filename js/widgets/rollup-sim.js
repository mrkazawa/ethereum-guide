// Rollup batch simulator: what one batch costs on Ethereum and how that cost is shared by its transactions,
// plus the path to finality on L1 for an optimistic and a ZK rollup. A model: the assumptions are in the foot.
import { h, frame, css, btn, seg, fmt } from '../ui/dom.js?v=99d03820';
import { batchCost } from '../lib/rollup.js?v=99d03820';
import { blobBaseFee, BLOB_BYTES, GAS_PER_BLOB } from '../lib/fees.js?v=99d03820';
import { formatUnits } from '../lib/eth.js?v=99d03820';
import { BLOCK } from '../lib/data.js?v=99d03820';

css('rollup-sim', `
.rs-ctl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px 20px; }
@media (max-width: 720px) { .rs-ctl { grid-template-columns: 1fr; } }
.rs-ctl label { display: flex; justify-content: space-between; gap: 8px; font-size: 14px; color: var(--muted); }
.rs-ctl label b { font: 600 14px var(--mono); color: var(--text); }
.rs-ctl .range { margin: 16px 0; }
.rs-big { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 10px 0 14px; }
@media (max-width: 560px) { .rs-big { grid-template-columns: 1fr; } }
.rs-big > div { padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); }
.rs-big .n { font: 700 1.5rem/1.2 var(--mono); color: var(--text); word-break: break-all; }
.rs-big .l, .rs-big .s { font-size: 14px; color: var(--muted); }
.rs-big .s b { color: var(--text); }
.rs-kv { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 16px; font-size: 14px; margin: 0; }
@media (max-width: 560px) { .rs-kv { grid-template-columns: 1fr; gap: 0; } .rs-kv dd { margin-bottom: 8px; } }
.rs-kv dt { color: var(--muted); }
.rs-kv dd { margin: 0; font-family: var(--mono); color: var(--text); word-break: break-word; }
.rs-fill { height: 8px; margin-top: 6px; border-radius: 2px; background: var(--surface-3); overflow: hidden; max-width: 320px; }
.rs-fill i { display: block; height: 100%; background: var(--text-2); transition: width .2s var(--ease); }
.rs-h { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin: 20px 0 10px; font: 600 15px var(--sans); color: var(--text); }
.rs-time { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; list-style: none; padding: 0; margin: 0; }
@media (max-width: 720px) { .rs-time { grid-template-columns: 1fr 1fr; } }
@media (max-width: 420px) { .rs-time { grid-template-columns: 1fr; } }
.rs-time li { padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r); font-size: 14px; line-height: 1.45; color: var(--text-2); margin: 0; }
.rs-time li.key { border-color: var(--accent); background: var(--accent-soft); }
.rs-time b { display: block; color: var(--text); font-size: 15px; margin-bottom: 2px; }
.rs-time .k { color: var(--muted); }
`);

const BYTES_PER_TX = 100, PROOF_GAS = 300000n, TRANSFER_GAS = 21000n;
const REAL = { baseFee: BigInt(BLOCK.baseFeePerGas), blobFee: blobBaseFee(BigInt(BLOCK.excessBlobGas)) };
const sig = (x) => x.toLocaleString('en-US', { maximumSignificantDigits: 4 });
const gwei = (wei) => (wei < 1000000n ? `${fmt(Number(wei))} wei` : `${sig(Number(wei) / 1e9)} gwei`);
const eth = (wei) => { // 4 significant digits, cut not rounded
  const [i, f = ''] = formatUnits(wei).split('.');
  if (i !== '0') return `${fmt(Number(i))}${f ? '.' + f.slice(0, 4) : ''} ETH`;
  return `0.${f.slice(0, f.match(/^0*/)[0].length + 4) || '0'} ETH`;
};
const toPos = (wei, lo) => Math.round(100 * (Math.log10(Number(wei)) - lo)); // log sliders: 100 steps per power of ten
const STEPS = {
  optimistic: [
    ['Within seconds', 'The sequencer orders your transaction and runs it on L2.'],
    ['With the next batch', 'Its data lands on Ethereum in a blob, with a claim about the new L2 state.'],
    ['About 7 days', 'Challenge window: 50,400 L1 slots in which anyone can prove the claim wrong.'],
    ['After the window', 'Nobody proved fraud, so L1 accepts the state. Withdrawals to L1 can complete.'],
  ],
  zk: [
    ['Within seconds', 'The sequencer orders your transaction and runs it on L2.'],
    ['With the next batch', 'Its data lands on Ethereum in a blob, with a claim about the new L2 state.'],
    ['When the proof is ready', 'A contract on Ethereum checks a validity proof. A wrong claim cannot pass.'],
    ['Right away', 'L1 accepts the state. Withdrawals to L1 can complete with no waiting window.'],
  ],
};

export default function rollupSim(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Rollup batch', sub: 'Grow the batch and watch the cost per transaction.' });
  let txs = 1000, mode = opts.mode === 'zk' ? 'zk' : 'optimistic', { baseFee, blobFee } = REAL;

  const slider = (label, min, max, step) => {
    const val = h('b'), inp = h('input.range', { type: 'range', min, max, step, 'aria-label': label });
    return { inp, val, node: h('div', h('label', label, val), inp) };
  };
  const sTx = slider('Transactions in the batch', 50, 10000, 50);
  const sBase = slider('L1 base fee', 0, 400, 1);   // 0.01 to 100 gwei
  const sBlob = slider('Blob base fee', 0, 1100, 1); // 1 wei to 100 gwei
  sTx.inp.addEventListener('input', () => { txs = Number(sTx.inp.value) || 50; paint(); });
  sBase.inp.addEventListener('input', () => { baseFee = BigInt(Math.round(10 ** (sBase.inp.value / 100 + 7))); paint(); });
  sBlob.inp.addEventListener('input', () => { blobFee = BigInt(Math.round(10 ** (sBlob.inp.value / 100))); paint(); });

  const perEl = h('div.n'), perSub = h('div.s'), totEl = h('div.n'), totSub = h('div.s');
  const dataEl = h('span'), blobEl = h('dd'), gasEl = h('dd'), fill = h('i');
  const time = h('ol.rs-time');
  const modeSeg = seg([['optimistic', 'Optimistic rollup'], ['zk', 'ZK rollup']], mode, (v) => { mode = v; paint(); });

  body.append(
    h('div.rs-ctl', sTx.node, sBase.node, sBlob.node),
    h('div.rs-big',
      h('div', h('div.l', 'L1 cost per L2 transaction'), perEl, perSub),
      h('div', h('div.l', 'L1 cost of the whole batch'), totEl, totSub)),
    h('dl.rs-kv',
      h('dt', 'Data'), h('dd', dataEl, h('div.rs-fill', fill)),
      h('dt', 'Blob fee'), blobEl,
      h('dt', 'Gas fee'), gasEl),
    h('div.rs-h', 'From your click to final on L1', modeSeg), time);

  function setSliders() { sTx.inp.value = txs; sBase.inp.value = toPos(baseFee, 7); sBlob.inp.value = toPos(blobFee, 0); }
  function paint() {
    const c = batchCost({ txs, bytesPerTx: BYTES_PER_TX, baseFee, blobFee, proofGas: mode === 'zk' ? PROOF_GAS : 0n });
    const l1 = TRANSFER_GAS * baseFee;
    sTx.val.textContent = fmt(txs); sBase.val.textContent = gwei(baseFee); sBlob.val.textContent = gwei(blobFee);
    perEl.textContent = gwei(c.perTx);
    const x = Number(l1) / Number(c.perTx || 1n);
    perSub.replaceChildren('A transfer sent on L1 itself: ', h('b', gwei(l1)), x >= 1.05 ? `, about ${x >= 10 ? fmt(Math.round(x)) : x.toFixed(1)} times more.` : x > 0.95 ? ', about the same.' : '. This batch is too small to be cheaper.');
    totEl.textContent = eth(c.total);
    totSub.textContent = `${gwei(c.total)}, shared by ${fmt(txs)} transactions`;
    dataEl.textContent = `${fmt(txs)} × ${BYTES_PER_TX} bytes = ${fmt(c.bytes)} bytes → ${c.blobs} blob${c.blobs > 1 ? 's' : ''}, ${Math.round(c.fill * 100)}% full`;
    fill.style.width = `${c.fill * 100}%`;
    blobEl.textContent = `${c.blobs} × ${fmt(Number(GAS_PER_BLOB))} blob gas × ${gwei(blobFee)} = ${gwei(c.blob)}`;
    gasEl.textContent = `${fmt(Number(c.gas))} gas × ${gwei(baseFee)} = ${gwei(c.exec)}`;
    time.replaceChildren(...STEPS[mode].map(([t, d], i) => h(`li${i === 2 ? '.key' : ''}`, h('b', h('span.k', `${i + 1}. `), t), d)));
    resetB.disabled = txs === 1000 && baseFee === REAL.baseFee && blobFee === REAL.blobFee;
  }
  const resetB = btn(`Use the fees of block ${fmt(Number(BLOCK.number))}`, () => { txs = 1000; ({ baseFee, blobFee } = REAL); setSliders(); paint(); }, { icon: 'reset' });
  setFoot(resetB, h('span.grow'), h('span', `A model, not a quote. It assumes ${BYTES_PER_TX} bytes per compressed transaction, ${fmt(BLOB_BYTES)} bytes per blob, one 21,000-gas posting transaction per 6 blobs, and ${fmt(Number(PROOF_GAS))} gas to check a ZK proof.`));
  setSliders(); paint();
}
