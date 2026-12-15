// Block explorer: open a real block, read its header as RLP bytes, hash it yourself,
// rebuild its transactions root from every transaction, and decode any transaction byte by byte.
// Data: public Blockscout API (eth.blockscout.com). All checks run in the browser.
import { h, css, btn, status, fmt, fmtETH, short, icon, sleep } from './ui/dom.js?v=99d03820';
import { hexView, legend } from './ui/hexview.js?v=99d03820';
import { bytesToHex } from './lib/bytes.js?v=99d03820';
import * as rlp from './lib/rlp.js?v=99d03820';
import { keccak256, encodeHeader, HEADER_FIELDS, TX_TYPES, txFromRpc, encodeTx, txHash, txSender, toChecksum, formatUnits } from './lib/eth.js?v=99d03820';
import { listRoot } from './lib/trie.js?v=99d03820';
import { selector, decodeCall } from './lib/abi.js?v=99d03820';
import { txFields } from './ui/txview.js?v=99d03820';
import { lessonById } from './lessons.js?v=99d03820';

const HOST = 'https://eth.blockscout.com';
const PAGE = 25;

css('explorer', `
.bx-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 4px 0 18px; }
.bx-nav form { display: flex; gap: 6px; margin-left: auto; }
.bx-nav .input { width: 12em; }
.bx-facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; margin: 0 0 8px; }
.bx-fact { display: block; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--surface); }
.bx-facts a.bx-fact, .bx-latest a { color: var(--text); text-decoration: none; }
.bx-facts a.bx-fact:hover, .bx-latest a:hover { border-color: var(--border-2); background: var(--surface-2); }
.bx-fact span, .bx-fact small { display: block; font-size: 14px; color: var(--text-2); }
.bx-fact b { font: 700 1.1rem var(--sans); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.bx-full { height: 6px; margin-top: 6px; border-radius: 3px; background: color-mix(in srgb, var(--c1) 20%, var(--surface)); overflow: hidden; }
.bx-full i { display: block; height: 100%; background: var(--c1); }
.bx-sec { margin-top: 30px; }
.bx-sec > h2 { margin: 0 0 4px !important; }
.bx-hint { color: var(--text-2); margin: 0 0 12px !important; }
.bx-cmp { display: grid; gap: 4px; margin-top: 12px; font: 14px/1.5 var(--mono); word-break: break-all; }
.bx-cmp > .status { display: flex; font-family: var(--sans); margin-top: 6px; word-break: normal; }
.bx-cmp > div:not(.status) { display: grid; grid-template-columns: 7em minmax(0, 1fr); gap: 8px; }
.bx-cmp span:first-child { font-family: var(--sans); color: var(--text-2); }
.bx-latest { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; }
.bx-latest a { display: block; min-height: 44px; padding: 8px 12px; border: 1px solid var(--border); border-radius: var(--r); font-variant-numeric: tabular-nums; }
.bx-latest a.on { border-color: var(--accent); }
.bx-latest small { display: block; font-size: 14px; color: var(--text-2); }
.bx-txs { margin: 0; }
.bx-tx, .bx-th { display: grid; grid-template-columns: 3.2em minmax(0, 1fr) minmax(0, 1.2fr) 7.5em 5.5em 7em; align-items: center; gap: 12px; padding: 0 8px; font-size: 14px; font-variant-numeric: tabular-nums; }
.bx-th { min-height: 34px; color: var(--muted); border-bottom: 1px solid var(--border); } /* divider */
.bx-tx { width: 100%; min-height: 44px; border: 0; border-bottom: 1px solid var(--border); background: none; color: var(--text); text-align: left; cursor: pointer; } /* divider */
.bx-tx:hover { background: var(--surface-2); }
.bx-tx:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.bx-tx .n, .bx-tx .ty { color: var(--muted); }
.bx-tx .id, .bx-tx .ft { font-family: var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bx-tx .ft { color: var(--text-2); }
.bx-tx .r, .bx-th .r { text-align: right; }
@media (max-width: 760px) {
  .bx-nav form { margin-left: 0; width: 100%; } .bx-nav .input { flex: 1; }
  .bx-tx, .bx-th { grid-template-columns: 2.6em minmax(0, 1fr) auto; gap: 10px; padding: 0 4px; }
  .bx-tx .ft, .bx-th .ft, .bx-tx .ty, .bx-th .ty, .bx-tx .fr, .bx-th .fr { display: none; }
}
/* transaction window: same frame as the quiz window */
.bx-modal { box-sizing: border-box; width: min(820px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 48px); padding: 0; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); color: var(--text); box-shadow: var(--shadow-lg); overflow: auto; overscroll-behavior: contain; }
.bx-modal[open] { animation: fade 0.15s var(--ease); }
.bx-modal::backdrop { background: color-mix(in srgb, var(--bg) 55%, transparent); -webkit-backdrop-filter: blur(14px) saturate(0.8); backdrop-filter: blur(14px) saturate(0.8); }
@supports not (backdrop-filter: blur(1px)) { .bx-modal::backdrop { background: color-mix(in srgb, var(--bg) 94%, transparent); } }
html:has(.bx-modal[open]) { overflow: hidden; }
.bx-mh { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 4px; padding: 10px 10px 10px 20px; background: var(--surface); border-bottom: 1px solid var(--border); } /* divider */
.bx-mh h2 { margin: 0 auto 0 0 !important; font: 700 1.15rem/1.3 var(--sans) !important; }
.bx-mb { padding: 18px 20px 24px; }
.bx-mb h3 { margin: 26px 0 10px !important; font: 700 1rem/1.3 var(--sans) !important; }
.bx-id { display: flex; align-items: center; gap: 4px; margin: 0 0 10px; font: 14px/1.5 var(--mono); color: var(--text-2); word-break: break-all; }
.bx-ft { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0 0 14px; font: 14px/1.5 var(--mono); word-break: break-all; }
.bx-ft svg { width: 18px; height: 18px; color: var(--muted); flex: none; }
.bx-stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }
.bx-stats .bx-fact b { font-size: 1rem; }
.bx-hexbox { max-height: 360px; overflow: auto; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
.bx-hexbox .hex .f.pin { background: var(--fc); color: var(--bg); }
.bx-hexbox .hex i { font-style: normal; opacity: 0.7; }
.bx-learn { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 26px; padding-top: 14px; border-top: 1px solid var(--border); font-size: 15px; } /* divider */
.bx-learn span { color: var(--muted); }
/* light explain popup over a byte field */
.bx-pop { position: fixed; z-index: 5; width: min(340px, calc(100vw - 24px)); padding: 12px 14px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); box-shadow: var(--shadow-lg); font-size: 14px; animation: fade 0.12s var(--ease); }
.bx-pop .t { display: flex; justify-content: space-between; gap: 8px; color: var(--fc); font-weight: 700; }
.bx-pop .t span { color: var(--muted); font-weight: 400; }
.bx-pop .v { margin: 6px 0; font-family: var(--mono); color: var(--text); word-break: break-all; }
.bx-pop p { margin: 0 0 8px; font-size: 14px; line-height: 1.5; color: var(--text-2); }
.bx-pop a { font-size: 14px; }
.bx-modal h2::before, .bx-modal h3::before { content: none !important; display: none !important; } /* no article section numbers in the window */
@media (max-width: 640px) {
  .bx-modal { width: 100vw; height: 100dvh; max-height: 100dvh; border: 0; border-radius: 0; }
  .bx-mh { padding-left: 16px; } .bx-mb { padding: 16px 16px 24px; }
  .bx-hexbox { max-height: 300px; }
}
`);

/* ---------------- network: one host, few calls, one retry, plain errors ---------------- */
async function ask(path, body) {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(HOST + path, { signal: AbortSignal.timeout(15000), ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(r.status === 429 ? 'Blockscout is limiting requests (HTTP 429). Wait a few seconds.' : `Blockscout answered HTTP ${r.status}.`);
      const j = await r.json().catch(() => { throw new Error('Blockscout sent an answer that is not JSON. It is usually a rate limit: wait a few seconds.'); });
      if (j?.error) throw new Error(`Blockscout refused the request: ${j.error.message || j.error}`);
      return j;
    } catch (e) {
      if (n) throw /Blockscout/.test(e?.message) ? e : new Error('Could not reach eth.blockscout.com. Check your connection.');
      await sleep(1500);
    }
  }
}
// JSON-RPC goes to a quick public node first; Blockscout is the fallback
const RPC = 'https://ethereum-rpc.publicnode.com';
async function rpc(method, params) {
  const body = { jsonrpc: '2.0', id: 1, method, params };
  try {
    const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    const j = r.ok ? await r.json() : null;
    if (j && !j.error) return j.result ?? null;
  } catch {}
  return (await ask('/api/eth-rpc', body))?.result ?? null;
}

const blocks = new Map(); // number and hash -> block, as JSON-RPC returns it
let newest = { at: 0, b: null }, tips = { at: 0, list: [] };
const receipts = new Map();
async function getBlock(id) {
  let key = null;
  if (id) {
    const v = String(id).trim();
    key = /^\d+$/.test(v) ? Number(v) : /^(0x)?[0-9a-f]{64}$/i.test(v) ? '0x' + v.replace(/^0x/i, '').toLowerCase() : NaN;
    if (Number.isNaN(key)) throw new Error('Enter a block number, or a block hash of 64 hex characters.');
    if (blocks.has(key)) return blocks.get(key);
  } else if (newest.b && Date.now() - newest.at < 12000) return newest.b;
  const b = typeof key === 'string' ? await rpc('eth_getBlockByHash', [key, true]) : await rpc('eth_getBlockByNumber', [key == null ? 'latest' : '0x' + key.toString(16), true]);
  if (!b?.hash) throw new Error(key == null ? 'Blockscout did not return the latest block.' : `Blockscout has no block ${typeof key === 'number' ? fmt(key) : short(key, 10)}.`);
  while (blocks.size > 16) blocks.delete(blocks.keys().next().value);
  blocks.set(Number(b.number), b).set(b.hash, b);
  if (key == null) newest = { at: Date.now(), b };
  return b;
}
async function latestBlocks() {
  if (Date.now() - tips.at > 15000) tips = { at: Date.now(), list: (await ask('/api/v2/blocks?type=block'))?.items || [] };
  return tips.list;
}

/* ---------------- formatting ---------------- */
const ago = (sec) => { const m = (Date.now() / 1000 - sec) / 60; return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : new Date(sec * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
const eth = (w) => { w = BigInt(w); return w === 0n ? '0 ETH' : w < 10n ** 12n ? `${fmt(w)} wei` : `${fmtETH(w)} ETH`; };
const gwei = (w) => { const x = Number(formatUnits(w, 9)); return `${x.toLocaleString('en-US', x < 1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 })} gwei`; };
const pct = (a, b) => { const x = Number(a * 10000n / b) / 100; return `${x.toLocaleString('en-US', { maximumFractionDigits: x < 10 ? 1 : 0 })}%`; };
const big = (x) => fmt(BigInt(x));
const ascii = (hex) => { const s = (hex.slice(2).match(/../g) || []).map((x) => String.fromCharCode(parseInt(x, 16))).join(''); return /^[\x20-\x7e]{3,}$/.test(s) ? s : ''; };
const TYPE = ['Legacy', 'Access list', 'Fee market', 'Blob', 'Set code'];
// same breadcrumb as every tool page: the explorer is one of the tools
const crumb = () => h('div.crumb', h('a', { href: '#/tools' }, 'Tools'), h('span.sep', '·'), h('span.meta', 'Live network'));

// header field -> [label, colour group, lesson, meaning]
const HDR = {
  list: ['List header', 'len', 'rlp', 'RLP prefix: “a list follows, this many bytes long”.'],
  parentHash: ['Parent hash', 'hash', 'block-header', 'Hash of the block before this one. This link is what makes a chain.'],
  sha3Uncles: ['Uncles hash', 'hash', 'block-header', 'Hash of an empty list since the Merge: proof of stake has no uncle blocks.'],
  miner: ['Fee recipient', 'addr', 'mempool-mev', 'The account that receives the tips of this block.'],
  stateRoot: ['State root', 'hash', 'trie', 'Root of the trie of every account, after this block ran.'],
  transactionsRoot: ['Transactions root', 'hash', 'trie', 'Root of the trie of this block’s transactions. You can rebuild it below.'],
  receiptsRoot: ['Receipts root', 'hash', 'trie', 'Root of the trie of receipts: one result per transaction.'],
  logsBloom: ['Logs bloom', 'data', 'events', '2,048 bits that tell which addresses and topics may appear in this block’s logs.'],
  difficulty: ['Difficulty', 'id', 'block-header', 'Proof-of-work difficulty. Always 0 since the Merge.'],
  number: ['Number', 'id', 'block-header', 'How many blocks came before this one.'],
  gasLimit: ['Gas limit', 'gas', 'gas', 'The most gas all transactions of this block may use together.'],
  gasUsed: ['Gas used', 'gas', 'gas', 'Gas the transactions of this block really used.'],
  timestamp: ['Timestamp', 'id', 'block-header', 'Seconds since 1 January 1970, UTC.'],
  extraData: ['Extra data', 'data', 'block-header', 'Up to 32 free bytes. Builders and clients often write their name here.'],
  mixHash: ['Mix hash', 'hash', 'block-header', 'Since the Merge this holds prevRandao, the random value of the beacon chain.'],
  nonce: ['Nonce', 'id', 'block-header', 'Eight zero bytes since the Merge. Miners once searched for this number.'],
  baseFeePerGas: ['Base fee', 'gas', 'fee-market', 'Wei burned per unit of gas. A fixed rule sets it from how full the parent block was.'],
  withdrawalsRoot: ['Withdrawals root', 'hash', 'validators', 'Root of the trie of validator withdrawals paid in this block.'],
  blobGasUsed: ['Blob gas used', 'gas', 'blobs', 'Each blob uses 131,072 blob gas.'],
  excessBlobGas: ['Excess blob gas', 'gas', 'blobs', 'Running total of blob gas used above the target. It sets the blob base fee.'],
  parentBeaconBlockRoot: ['Parent beacon root', 'hash', 'block-header', 'Root of the parent beacon block, so contracts can read consensus data.'],
  requestsHash: ['Requests hash', 'hash', 'block-header', 'Commits to the requests this block passes to the consensus layer.'],
};
function headerValue(k, b, f) {
  const v = b[k];
  if (k === 'list') return `${fmt(f.len)} bytes follow`;
  if (k === 'miner') return toChecksum(v);
  if (k === 'logsBloom') return `${short(v, 18)} · ${fmt([...BigInt(v).toString(2)].filter((c) => c === '1').length)} of 2,048 bits set`;
  if (k === 'timestamp') return `${big(v)} = ${new Date(Number(v) * 1000).toUTCString()}`;
  if (k === 'baseFeePerGas') return `${big(v)} wei = ${formatUnits(BigInt(v), 9)} gwei`;
  if (k === 'blobGasUsed') return `${big(v)} = ${big(BigInt(v) / 131072n)} blob(s)`;
  if (k === 'extraData') return ascii(v) ? `${v} = “${ascii(v)}”` : v === '0x' ? '(empty)' : v;
  return HEADER_FIELDS.find((x) => x[0] === k)[1] === 'n' ? big(v) : v;
}
const TX_LESSON = { type: 'tx-types', list: 'rlp', chainId: 'tx-signing', gasPrice: 'gas', gasLimit: 'gas', maxPriorityFeePerGas: 'fee-market', maxFeePerGas: 'fee-market', data: 'abi', accessList: 'tx-types', maxFeePerBlobGas: 'blobs', blobVersionedHashes: 'blobs', authorizationList: 'smart-accounts', v: 'tx-signing', yParity: 'tx-signing', r: 'tx-signing', s: 'tx-signing' };

/* ---------------- light explain popup over byte fields ---------------- */
// fields: [{ key, label, group, start, end, info, lesson, value | get value }]
function fieldPop() {
  const el = h('div.bx-pop', { hidden: true, role: 'tooltip' });
  let pinned = null, hideT;
  const hide = () => { clearTimeout(hideT); pinned?.classList.remove('pin'); pinned = null; el.hidden = true; };
  function show(span, f) {
    hide();
    const L = lessonById(f.lesson), n = f.end - f.start;
    el.className = `bx-pop f-${f.group}`;
    el.replaceChildren(
      h('div.t', f.label, h('span', `${fmt(n)} byte${n === 1 ? '' : 's'}`)),
      h('div.v', f.value),
      h('p', f.info),
      L ? h('a', { href: `#/learn/${L.id}` }, `Lesson: ${L.title}`) : null);
    el.hidden = false;
    const r = span.getClientRects()[0] || span.getBoundingClientRect(), pw = el.offsetWidth, ph = el.offsetHeight;
    el.style.left = `${Math.max(12, Math.min(innerWidth - pw - 12, r.left + r.width / 2 - pw / 2))}px`;
    el.style.top = `${r.bottom + 8 + ph < innerHeight - 8 ? r.bottom + 8 : Math.max(8, r.top - ph - 8)}px`;
  }
  el.addEventListener('mouseenter', () => clearTimeout(hideT));
  el.addEventListener('mouseleave', () => { if (!pinned) hide(); });
  // hexEl holds span.f[data-k]; the capture listener keeps other click handlers out of it
  function bind(hexEl, fields) {
    const byKey = new Map(fields.map((f) => [f.key, f]));
    const at = (e) => { const s = e.target.closest?.('.f'); return s && byKey.has(s.dataset.k) ? [s, byKey.get(s.dataset.k)] : null; };
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      hexEl.addEventListener('mouseover', (e) => { const p = at(e); if (p && !pinned) show(...p); });
      hexEl.addEventListener('mouseout', (e) => { if (!pinned && at(e)) hideT = setTimeout(hide, 150); });
    }
    hexEl.addEventListener('click', (e) => {
      const p = at(e); if (!p) return;
      e.stopPropagation();
      if (pinned === p[0]) return hide();
      show(...p); pinned = p[0]; p[0].classList.add('pin');
    }, true);
  }
  return { el, bind, hide, get pinned() { return pinned; } };
}
const popHint = () => h('p.bx-hint', { style: { margin: '8px 0 0' } }, matchMedia('(hover: hover)').matches ? 'Point at a byte field to see what it means. Click to keep it open.' : 'Tap a byte field to see what it means.');
const groupsOf = (fields) => [...new Set(fields.map((f) => (f.group === 'hash' ? 'type' : f.group)))];

/* ---------------- the block page ---------------- */
export async function renderExplorer(main, id) {
  document.title = 'Block explorer · Ethereum, Byte by Byte';
  const art = h('div.article');
  main.replaceChildren(h('div.page.wide', art));
  art.append(crumb(), h('h1', 'Block explorer'), h('p.bx-hint', 'Loading the block…'));

  function searchForm() {
    const inp = h('input.input', { placeholder: 'Number or hash', 'aria-label': 'Block number or hash', inputmode: 'search', spellcheck: 'false' });
    return h('form', { on: { submit: (e) => { e.preventDefault(); const v = inp.value.trim().replace(/[,\s]/g, ''); if (v) location.hash = `#/block/${v}`; } } }, inp, h('button.btn', 'Go'));
  }

  let blk;
  try { blk = await getBlock(id); } catch (e) {
    if (!art.isConnected) return;
    art.replaceChildren(crumb(), h('h1', 'Block explorer'), status(false, String(e.message || e)),
      h('div.bx-nav', { style: { marginTop: '14px' } }, btn('Try again', () => renderExplorer(main, id), { cls: 'btn-primary' }), id ? h('a.btn', { href: '#/block' }, 'Latest block') : null, searchForm()));
    return;
  }
  if (!art.isConnected) return;
  const N = Number(blk.number), txs = blk.transactions || [], total = txs.length;
  const used = BigInt(blk.gasUsed), limit = BigInt(blk.gasLimit), base = blk.baseFeePerGas == null ? null : BigInt(blk.baseFeePerGas);
  document.title = `Block ${fmt(N)} · Explorer`;

  /* --- summary: plain figures, each one opens the lesson that explains it --- */
  const fact = (k, v, lesson, sub, extra) => h('a.bx-fact', { href: `#/learn/${lesson}`, title: `Lesson: ${lessonById(lesson)?.title || lesson}` }, h('span', k), h('b', v), sub ? h('small', sub) : null, extra);
  const tipsFact = fact('Tips', '…', 'mempool-mev', 'Paid to the fee recipient');
  const whoFact = fact('Fee recipient', short(toChecksum(blk.miner), 6), 'mempool-mev', ascii(blk.extraData) ? `Extra data: ${ascii(blk.extraData)}` : null);
  const newer = h('a.btn.btn-sm', { href: `#/block/${N + 1}`, 'aria-label': 'Newer block' }, 'Newer →');
  const nav = h('div.bx-nav',
    N > 0 ? h('a.btn.btn-sm', { href: `#/block/${N - 1}`, 'aria-label': 'Older block' }, '← Older') : null,
    id ? [newer, h('a.btn.btn-sm', { href: '#/block' }, 'Latest')] : h('span.chip.good', 'Latest block'),
    searchForm());
  const pop = fieldPop();
  art.replaceChildren(
    crumb(),
    h('h1', `Block ${fmt(N)}`),
    nav,
    h('div.bx-facts',
      fact('Time', ago(Number(blk.timestamp)), 'block-header', new Date(Number(blk.timestamp) * 1000).toUTCString().slice(5, 25) + ' UTC'),
      fact('Transactions', fmt(total), 'tx-anatomy'),
      fact('Gas used', big(used), 'gas', `${pct(used, limit)} of the ${big(limit)} limit${base == null ? '' : ` · ${pct(used, limit / 2n)} of the target`}`,
        h('div.bx-full', h('i', { style: { width: `${Math.min(100, Number(used * 100n / limit))}%` } }))),
      fact('Base fee', base == null ? 'None' : gwei(base), 'fee-market', base == null ? 'Block is older than EIP-1559' : `${big(base)} wei per gas`),
      fact('Burned', base == null ? '0 ETH' : eth(base * used), 'fee-market', base == null ? 'Nothing was burned before EIP-1559' : 'Base fee × gas used'),
      tipsFact,
      fact('Blobs', blk.blobGasUsed == null ? 'None' : big(BigInt(blk.blobGasUsed) / 131072n), 'blobs', blk.blobGasUsed == null ? 'Block is older than EIP-4844' : `${big(blk.blobGasUsed)} blob gas`),
      whoFact),
  );
  art.addEventListener('click', (e) => { if (pop.pinned && !e.target.closest('.bx-pop')) pop.hide(); });
  const onScroll = (e) => { if (!art.isConnected) return removeEventListener('scroll', onScroll, true); if (!e.target.closest?.('.bx-pop')) pop.hide(); };
  addEventListener('scroll', onScroll, { capture: true, passive: true });

  /* --- header: RLP bytes, field by field --- */
  const raw = encodeHeader(blk), node = rlp.decodeNode(raw);
  const hf = (k, n) => { const [label, group, lesson, info] = HDR[k]; return { key: k, label, group, lesson, info, start: n.start, end: n.end, len: raw.length - n.end, get value() { return headerValue(k, blk, this); } }; };
  const fields = [hf('list', { start: 0, end: node.dataStart }), ...node.items.map((n, i) => hf(HEADER_FIELDS[i][0], n))];
  const hv = hexView(raw, fields, { showTable: false });
  for (const [k, sp] of hv.spans) { sp.dataset.k = k; sp.removeAttribute('title'); }
  pop.bind(hv, fields);
  const cmp = h('div.bx-cmp');
  const hashBtn = btn('Hash the header', () => {
    const mine = '0x' + bytesToHex(keccak256(raw)), ok = mine === blk.hash;
    cmp.replaceChildren(
      h('div', h('span', 'Your hash'), h('span', mine)),
      h('div', h('span', 'Block hash'), h('span', blk.hash)),
      status(ok, ok ? `Same 32 bytes. Keccak-256 of the ${fmt(raw.length)} header bytes, computed in your browser.` : 'Does not match the block hash.'));
    hashBtn.disabled = true;
  }, { cls: 'btn-primary' });
  art.append(h('section.bx-sec',
    h('h2', `The header: ${fmt(raw.length)} bytes of RLP`),
    h('p.bx-hint', `One list of ${node.items.length} fields. The block hash is the Keccak-256 of exactly these bytes.`),
    legend(groupsOf(fields)),
    h('div.bx-hexbox', hv), popHint(),
    h('div.row', { style: { marginTop: '12px' } }, hashBtn, h('a', { href: '#/learn/block-header' }, 'Lesson: The block header')), cmp));

  /* --- transactions root: re-encode every transaction, build the trie --- */
  const mk = h('div');
  const rootBtn = btn(`Rebuild it from ${fmt(total)} transaction${total === 1 ? '' : 's'}`, async () => {
    rootBtn.disabled = true;
    const bar = h('i', { style: { width: '0%' } });
    mk.replaceChildren(h('div.bx-full', { style: { marginTop: '12px' } }, bar));
    try {
      const t0 = performance.now(), enc = [];
      let bytes = 0, bad = 0;
      for (let i = 0; i < total; i++) {
        const e = encodeTx(txFromRpc(txs[i]));
        if (txHash(e) !== txs[i].hash) bad++;
        enc.push(e); bytes += e.length;
        if (i % 20 === 19) { rootBtn.textContent = `Encoding ${fmt(i + 1)} of ${fmt(total)}…`; bar.style.width = `${(i + 1) / total * 90}%`; await sleep(0); if (!art.isConnected) return; }
      }
      rootBtn.textContent = 'Building the trie…'; bar.style.width = '92%';
      await sleep(20);
      const root = '0x' + bytesToHex(listRoot(enc)), ok = root === blk.transactionsRoot;
      mk.replaceChildren(h('div.bx-cmp',
        h('div', h('span', 'Your root'), h('span', root)),
        h('div', h('span', 'Header'), h('span', blk.transactionsRoot)),
        status(ok, ok ? `Same root. ${fmt(total)} transactions (${fmt(bytes)} bytes) re-encoded and put in a Merkle Patricia trie in ${fmt(Math.round(performance.now() - t0))} ms, in your browser.`
          : `Different root.${bad ? ` ${fmt(bad)} transaction(s) did not re-encode to their hash.` : ''}`)));
      rootBtn.textContent = 'Done';
    } catch (e) { mk.replaceChildren(status(false, `Could not rebuild the root: ${e.message || e}`)); rootBtn.disabled = false; rootBtn.textContent = 'Try again'; }
  }, { cls: 'btn-primary' });
  art.append(h('section.bx-sec',
    h('h2', 'Transactions root'),
    h('p.bx-hint', 'Each transaction is encoded from its fields and stored in a trie under its index. The root of that trie is in the header.'),
    h('div.row', rootBtn, h('a', { href: '#/learn/trie' }, 'Lesson: The Merkle Patricia trie')), mk));

  /* --- transactions: short rows; each opens a window with its bytes --- */
  const list = h('div.bx-txs', { role: 'list' },
    h('div.bx-th', { 'aria-hidden': 'true' }, h('span', '#'), h('span', 'Hash'), h('span.ft', 'From → to'), h('span.r', 'Value'), h('span.ty', 'Type'), h('span.r.fr', 'Gas price')));
  let shown = 0;
  const more = btn('Show 25 more', () => page());
  function page() {
    for (const end = Math.min(total, shown + PAGE); shown < end; shown++) list.append(txRow(shown, txs[shown]));
    more.hidden = shown >= total;
  }
  function txRow(i, t) {
    return h('button.bx-tx', { type: 'button', role: 'listitem', 'aria-label': `Transaction ${i}`, on: { click: () => txWin.open(i) } },
      h('span.n', `#${i}`), h('span.id', t.hash),
      h('span.ft', `${short(t.from, 6)} → ${t.to ? short(t.to, 6) : 'new contract'}`),
      h('span.r', eth(t.value)), h('span.ty', TYPE[Number(t.type)] || `Type ${Number(t.type)}`), h('span.r.fr', gwei(t.gasPrice || 0)));
  }
  const txWin = txWindow({ txs, base, more: () => { while (shown < total && shown <= txWin.cur) page(); } });
  art.append(h('section.bx-sec',
    h('h2', `Transactions (${fmt(total)})`),
    h('p.bx-hint', total ? 'Open one to see every byte, its hash and who signed it.' : 'This block is empty.'),
    total ? list : null, h('div.row', { style: { marginTop: '12px' } }, more, h('a', { href: '#/learn/tx-anatomy' }, 'Lesson: Anatomy of a transaction'))),
    txWin.el);
  page();

  /* --- latest blocks, tips and the recipient's name: REST, after the page is up; missing data never breaks it --- */
  const latest = h('div.bx-latest', h('p.bx-hint', 'Loading…'));
  art.append(h('section.bx-sec', h('h2', 'Latest blocks'), latest), pop.el);
  (async () => {
    const setTips = (v, sub) => { tipsFact.querySelector('b').textContent = v; if (sub) tipsFact.querySelector('small').textContent = sub; };
    try {
      await sleep(300);
      const items = await latestBlocks().catch(() => []);
      if (!art.isConnected) return;
      if (items.length) {
        latest.replaceChildren(...items.slice(0, 8).map((b) => h('a', { href: `#/block/${b.height}`, class: b.height === N ? 'on' : null },
          h('b', fmt(b.height)), h('small', `${fmt(b.transactions_count)} txs · ${ago(Date.parse(b.timestamp) / 1000)}`))));
        if (id && N >= items[0].height) newer.replaceWith(h('span.chip.good', 'Latest block'));
      } else latest.replaceChildren(h('p.bx-hint', 'The list of latest blocks is not available right now.'));
      let info = items.find((b) => b.height === N);
      if (!info) { await sleep(300); info = await ask(`/api/v2/blocks/${N}`); }
      if (!art.isConnected) return;
      if (info?.priority_fee == null) return setTips('Not loaded', 'Blockscout has no figure for this block');
      setTips(eth(info.priority_fee));
      const m = info.miner || {}, name = m.ens_domain_name || m.metadata?.tags?.[0]?.name || m.name;
      if (name) { whoFact.querySelector('b').textContent = name; whoFact.querySelector('span').textContent = m.is_contract ? 'Fee recipient (contract)' : 'Fee recipient'; }
    } catch { setTips('Not loaded', 'Blockscout did not answer'); }
  })();
}

/* ---------------- transaction window ---------------- */
const CAP = 1024; // bytes of one field drawn before "Show all"
const CALLS = [['transfer(address,uint256)', 'to', 'amount'], ['approve(address,uint256)', 'spender', 'amount'], ['transferFrom(address,address,uint256)', 'from', 'to', 'amount']]
  .map(([sig, ...names]) => ({ sig, names, sel: '0x' + bytesToHex(selector(sig)) }));
const kv = (rows) => h('div.bx-cmp', { style: { marginTop: '0' } }, rows.map(([k, v]) => h('div', h('span', k), h('span', v))));

function txWindow({ txs, base, more }) {
  const total = txs.length;
  const title = h('h2', { id: 'bx-title' });
  const prev = h('button.icon-btn', { type: 'button', 'aria-label': 'Previous transaction', title: 'Previous (←)', on: { click: () => step(-1) } }, icon('left'));
  const next = h('button.icon-btn', { type: 'button', 'aria-label': 'Next transaction', title: 'Next (→)', on: { click: () => step(1) } }, icon('right'));
  const body = h('div.bx-mb');
  const pop = fieldPop();
  const el = h('dialog.bx-modal', { 'aria-labelledby': 'bx-title' },
    h('div.bx-mh', title, prev, next,
      h('button.icon-btn', { type: 'button', 'aria-label': 'Close', title: 'Close (Esc)', on: { click: () => close() } }, icon('x'))),
    body, pop.el);
  const self = { el, open, cur: -1 };
  let rcT;

  // the phone back button closes the window instead of leaving the explorer
  const onPop = () => { if (el.open) { el.close(); cleanup(); } };
  const cleanup = () => { pop.hide(); clearTimeout(rcT); removeEventListener('popstate', onPop); };
  function close() {
    if (!el.open) return;
    el.close(); cleanup();
    if (history.state?.bxtx) history.back();
  }
  el.addEventListener('cancel', (e) => { e.preventDefault(); if (pop.pinned) pop.hide(); else close(); });
  el.addEventListener('click', (e) => {
    if (e.target === el) return close(); // backdrop
    // a lesson link: drop the window's history step first, so Back from the lesson returns here
    const a = e.target.closest('a[href^="#/"]');
    if (a) {
      e.preventDefault();
      const go = () => { location.hash = a.getAttribute('href'); };
      if (history.state?.bxtx) addEventListener('popstate', go, { once: true });
      close();
      if (!history.state?.bxtx) go();
      return;
    }
    if (pop.pinned && !e.target.closest('.bx-pop')) pop.hide();
  });
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('input')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
  el.addEventListener('scroll', (e) => { if (!e.target.closest?.('.bx-pop')) pop.hide(); }, true);

  function step(d) {
    const i = self.cur + d;
    if (i >= 0 && i < total) show(i);
  }
  function open(i) {
    if (!el.open) {
      el.showModal();
      history.pushState({ ...history.state, bxtx: 1 }, '');
      addEventListener('popstate', onPop);
    }
    show(i);
  }

  function show(i) {
    self.cur = i; pop.hide(); clearTimeout(rcT); more();
    const t = txs[i], type = Number(t.type);
    title.textContent = `Transaction #${i}`;
    prev.disabled = i === 0; next.disabled = i >= total - 1;
    const copy = h('button.icon-btn', { type: 'button', 'aria-label': 'Copy transaction hash', title: 'Copy', on: { click: async () => {
      try { await navigator.clipboard.writeText(t.hash); copy.replaceChildren(icon('check')); setTimeout(() => copy.replaceChildren(icon('copy')), 1200); } catch { /* clipboard blocked */ }
    } } }, icon('copy'));
    const stat = (k, v, sub) => h('div.bx-fact', h('span', k), h('b', v), sub ? h('small', sub) : null);
    const price = BigInt(t.gasPrice || 0);
    const feeStat = stat('Fee paid', '…', `At most ${eth(price * BigInt(t.gas))}`), usedStat = stat('Gas used', '…', `Limit ${big(t.gas)}`);
    const head = [
      h('div.bx-id', h('span', t.hash), copy),
      h('div.bx-ft', h('span', toChecksum(t.from)), icon('right'), h('span', t.to ? toChecksum(t.to) : 'New contract')),
      h('div.bx-stats',
        stat('Value', eth(t.value)),
        feeStat, usedStat,
        stat('Gas price', gwei(price), base != null && price >= base ? `Base ${gwei(base)} + tip ${gwei(price - base)}` : null),
        stat('Nonce', big(t.nonce)),
        stat('Type', String(type), TX_TYPES[type]?.name || 'Unknown'))];
    el.scrollTop = 0;

    let tx, raw, fields;
    try { tx = txFromRpc(t); raw = encodeTx(tx); fields = txFields(raw).map((f) => ({ ...f, lesson: TX_LESSON[f.key] || 'tx-anatomy' })); } catch (e) {
      body.replaceChildren(...head, h('h3', 'Raw bytes'), status(false, `This page cannot encode a type ${type} transaction: ${e.message || e}`), learn(t, type));
      return receipt(t, feeStat, usedStat);
    }
    const check = h('div.bx-cmp');
    const prove = (label, mineLabel, theirs, fn, okText, lesson) => {
      const b = btn(label, () => {
        const mine = fn(), ok = mine.toLowerCase() === theirs.toLowerCase();
        check.append(h('div', h('span', mineLabel), h('span', mine)), status(ok, ok ? okText : `Does not match the chain: ${theirs}`));
        b.disabled = true;
      }, { cls: lesson ? 'btn-primary' : '' });
      return b;
    };
    body.replaceChildren(...[head,
      h('h3', `Raw bytes · ${fmt(raw.length)} B, rebuilt from the fields`),
      legend(groupsOf(fields)),
      h('div.bx-hexbox', hexFields(raw, fields)), popHint(),
      h('div.row', { style: { marginTop: '12px' } },
        prove('Compute the hash', 'Your hash', t.hash, () => txHash(raw), 'Matches the transaction hash: Keccak-256 of the bytes above.', 1),
        prove('Recover the sender', 'Your sender', t.from, () => toChecksum(txSender(tx)), 'Matches “from”. The address is not in the bytes: it comes out of the signature.')),
      check,
      calldata(t), blobs(t, type), auths(tx, type),
      learn(t, type)].flat(2).filter(Boolean));
    receipt(t, feeStat, usedStat);
  }

  // the fee really paid needs the receipt: one small call, only when a transaction stays open
  function receipt(t, feeStat, usedStat) {
    const fill = (r) => {
      if (!feeStat.isConnected) return;
      if (!r) { feeStat.querySelector('b').textContent = 'Not loaded'; usedStat.querySelector('b').textContent = 'Not loaded'; return; }
      const used = BigInt(r.gasUsed);
      feeStat.querySelector('b').textContent = eth(used * BigInt(r.effectiveGasPrice || t.gasPrice || 0));
      feeStat.querySelector('small').textContent = r.status === '0x0' ? 'Reverted, fee still paid' : 'Gas used × gas price';
      usedStat.querySelector('b').textContent = big(used);
      usedStat.querySelector('small').textContent = `${pct(used, BigInt(t.gas))} of the ${big(t.gas)} limit`;
    };
    if (receipts.has(t.hash)) return fill(receipts.get(t.hash));
    rcT = setTimeout(() => rpc('eth_getTransactionReceipt', [t.hash]).then((r) => { if (r) receipts.set(t.hash, r); fill(r); }, () => fill(null)), 600);
  }

  function hexFields(raw, fields) {
    const hexEl = h('div.hex');
    for (const f of fields) {
      if (f.end <= f.start) continue;
      const sp = h(`span.f.f-${f.group}`, { 'data-k': f.key });
      const n = f.end - f.start;
      if (n <= CAP + 64) sp.textContent = f.raw;
      else sp.append(f.raw.slice(0, CAP * 2), h('i', ` … ${fmt(n - CAP - 32)} bytes … `), f.raw.slice(-64));
      hexEl.append(sp);
      if (n > CAP + 64) hexEl.append(h('button.btn.btn-sm', { type: 'button', style: { margin: '0 6px' }, on: { click: (e) => { sp.textContent = f.raw; e.currentTarget.remove(); } } }, `Show all ${fmt(n)} bytes`));
    }
    pop.bind(hexEl, fields);
    return hexEl;
  }
  return self;
}

// calldata of the three most common token calls, decoded with the site's ABI library
function calldata(t) {
  const c = CALLS.find((x) => t.input?.startsWith(x.sel));
  if (!c) return null;
  try {
    const args = decodeCall(c.sig, t.input);
    return [h('h3', `Calldata: ${c.sig}`),
      kv([['Selector', c.sel], ['Token contract', toChecksum(t.to)],
        ...args.map((a, i) => [c.names[i], typeof a === 'bigint' ? `${a.toLocaleString('en-US')} raw units` : toChecksum(a)])]),
      h('p.bx-hint', { style: { margin: '8px 0 0' } }, 'Raw units: the token’s decimals are stored in its contract, not in the transaction.')];
  } catch { return null; }
}
const blobs = (t, type) => (type === 3 && t.blobVersionedHashes?.length ? [h('h3', `Blob hashes (${t.blobVersionedHashes.length})`),
  kv(t.blobVersionedHashes.map((x, i) => [`Blob ${i}`, x])),
  h('p.bx-hint', { style: { margin: '8px 0 0' } }, `Max blob fee ${gwei(t.maxFeePerBlobGas || 0)} per blob gas. The blobs themselves are not in the block.`)] : null);
const auths = (tx, type) => (type === 4 && tx.authorizationList?.length ? [h('h3', `Authorizations (${tx.authorizationList.length})`),
  tx.authorizationList.map((a, i) => kv([[`#${i} code from`, /^0x0{40}$/.test(a.address) ? 'Zero address: removes the code' : toChecksum(a.address)], ['Chain, nonce', `${a.chainId === 0n ? 'any chain' : `chain ${a.chainId}`} · nonce ${a.nonce.toLocaleString('en-US')}`]]))] : null);

// the lessons this transaction touches
function learn(t, type) {
  const ids = ['tx-anatomy', 'tx-signing', 'keys-address', type >= 2 ? 'fee-market' : 'gas', 'tx-types'];
  if (t.input?.length > 2) ids.push('abi');
  if (type === 3) ids.push('blobs');
  if (type === 4) ids.push('smart-accounts');
  return h('div.bx-learn', h('span', 'Lessons:'), ids.filter(lessonById).map((id) => h('a', { href: `#/learn/${id}` }, lessonById(id).title)));
}
