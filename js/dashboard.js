// Home dashboard: Ethereum right now, from the public Blockscout API.
// Financial-chart look: right-hand value axis, last-value tags, crosshair tooltips,
// gradient area fills, hairline grids. Every tile and panel links to its lesson.
// The last good snapshot is kept in localStorage for instant repeat and offline visits.
import { h, s, css, store } from './ui/dom.js?v=99d03820';
import { nextBaseFee, BLOB_SCHEDULE, GAS_PER_BLOB } from './lib/fees.js?v=99d03820';

const API = 'https://eth.blockscout.com';
const RPC = 'https://ethereum-rpc.publicnode.com';
const EVERY = 30_000;
const SLOW = 10 * 60_000;
const KEY = 'dash';
const BLOBS = BLOB_SCHEDULE.bpo2;

css('dashboard', `
.dash { padding: 28px 0 0; }
.dash-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-bottom: 16px; }
.dash-head h1 { font: 700 clamp(1.8rem, 3.6vw, 2.4rem)/1.1 var(--sans); letter-spacing: -0.02em; margin: 0; }
.dash-state { font-size: 14px; color: var(--muted); }
.dash-state.bad { color: var(--bad); }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.kpi { display: grid; gap: 2px; align-content: start; min-width: 0; padding: 14px 18px; border-radius: var(--r-lg); background: color-mix(in srgb, var(--k) 9%, var(--surface)); border: 1px solid color-mix(in srgb, var(--k) 30%, var(--border)); color: var(--text); text-decoration: none; }
.kpi:hover { background: color-mix(in srgb, var(--k) 15%, var(--surface)); }
.kpi-k { display: flex; align-items: center; gap: 7px; font: 700 14px var(--sans); color: var(--text-2); }
.kpi-k i { width: 10px; height: 10px; border-radius: 50%; background: var(--k); flex: none; }
.kpi-v { font: 700 clamp(1.35rem, 2.4vw, 2rem)/1.15 var(--sans); letter-spacing: -0.01em; overflow-wrap: anywhere; }
.kpi-v small, .pn-v small { font-size: max(0.5em, 14px); font-weight: 700; color: var(--text-2); margin-left: 4px; }
.kpi-s { font-size: 14px; color: var(--text-2); min-height: 1.4em; }
.up { color: var(--good); } .down { color: var(--bad); }
.panels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.pn { display: flex; flex-direction: column; min-width: 0; padding: 16px 18px 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--surface); }
.pn.w2 { grid-column: span 2; } .pn.w3 { grid-column: 1 / -1; }
.pn-h { display: flex; align-items: baseline; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; }
.pn-t { font: 700 1.05rem var(--sans); margin: 0; }
.pn-v { font: 700 1.5rem/1.1 var(--sans); }
.pn .legend { margin-top: 6px; }
.ch { position: relative; margin-top: 10px; touch-action: pan-y; }
.ch svg { display: block; overflow: visible; }
.ch text { font: 14px var(--sans); fill: var(--muted); font-variant-numeric: tabular-nums; }
.ch .gl { stroke: var(--border); stroke-width: 1; shape-rendering: crispEdges; }
.ch .base { stroke: var(--border-2); stroke-width: 1; shape-rendering: crispEdges; }
.ch .ref { stroke: var(--text-2); stroke-width: 1.5; stroke-dasharray: 6 4; }
.ch .ref-t { fill: var(--text); font-weight: 700; paint-order: stroke; stroke: var(--surface); stroke-width: 5px; stroke-linejoin: round; }
.ch .tag-t { fill: #fff; font-weight: 700; }
:root[data-theme='dark'] .ch .tag-t { fill: #0d1a12; }
.ch .xh { stroke: var(--text-2); stroke-width: 1; stroke-dasharray: 3 3; }
.ch .hit { fill: transparent; cursor: crosshair; }
.ch .bar { transition: opacity .12s; }
.ch svg.hov .bar:not(.on) { opacity: .35; }
.pn-l { margin-top: auto; padding-top: 10px; font-size: 14px; font-weight: 700; text-decoration: none; color: var(--accent); align-self: flex-start; }
.pn-l:hover { text-decoration: underline; text-underline-offset: 3px; }
.bars { display: grid; gap: 10px; margin-top: 14px; }
.bar-r { display: grid; grid-template-columns: minmax(84px, 8.5em) minmax(0, 1fr) 3em; align-items: center; gap: 10px; font-size: 14px; color: var(--text); }
.bar-r span:first-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bar-r b { text-align: right; font-variant-numeric: tabular-nums; }
.bar-t { height: 18px; }
.bar-t i { display: block; height: 100%; min-width: 3px; border-radius: 0 4px 4px 0; }
.meter { margin-top: 12px; }
.meter-h { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; color: var(--text-2); }
.meter-h b { color: var(--text); }
.meter-t { height: 8px; margin-top: 6px; border-radius: 4px; background: color-mix(in srgb, var(--m) 20%, var(--surface)); overflow: hidden; }
.meter-t i { display: block; height: 100%; border-radius: 4px; background: var(--m); }
.dtip { position: fixed; z-index: 90; padding: 8px 10px; border-radius: var(--r-lg); background: var(--surface); border: 1px solid var(--border-2); box-shadow: var(--shadow-lg); font: 14px/1.45 var(--sans); color: var(--text-2); pointer-events: none; white-space: nowrap; }
.dtip b { color: var(--text); }
.chain-h { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 14px; margin: 22px 0 10px; }
.chain-h h2 { font: 700 var(--fs-lg) var(--sans); margin: 0; }
.chain-h a { font-size: 14px; font-weight: 700; }
.chain { overflow-x: auto; overscroll-behavior-x: contain; padding: 2px 2px 6px; }
.chain-row { display: grid; grid-template-columns: repeat(8, minmax(124px, 1fr)); gap: 10px; min-width: 1060px; }
.blk { display: grid; gap: 2px; align-content: start; padding: 12px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); font-size: 14px; color: var(--text-2); text-decoration: none; }
a.blk:hover { border-color: var(--c1); background: color-mix(in srgb, var(--c1) 7%, var(--surface)); }
.blk b { font: 700 1.05rem var(--sans); color: var(--text); }
.blk .pool { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.blk .full { height: 6px; margin: 6px 0 2px; border-radius: 3px; background: color-mix(in srgb, var(--c1) 20%, var(--surface)); overflow: hidden; }
.blk .full i { display: block; height: 100%; background: var(--c1); border-radius: 3px; }
.blk.next { border-style: dashed; border-color: var(--c3); background: color-mix(in srgb, var(--c3) 9%, var(--surface)); }
.blk.fresh { animation: rise .35s var(--ease) both; }
@media (max-width: 1180px) { .panels { grid-template-columns: repeat(2, minmax(0, 1fr)); } .panels { grid-auto-flow: row dense; } .pn.w2 { grid-column: 1 / -1; } }
@media (max-width: 760px) {
  .panels { grid-template-columns: minmax(0, 1fr); }
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .kpi { padding: 12px; } .pn { padding: 14px 12px 10px; }
}
`);

/* ---------- formatting ---------- */
const n0 = (x) => Math.round(x).toLocaleString('en-US');
const gw = (v) => (v == null ? '…' : v === 0 ? '0' : v < 0.1 ? String(+v.toFixed(3)) : v < 10 ? String(+v.toFixed(2)) : n0(v)); // gwei
const mil = (v) => (v >= 1e6 ? `${+(v / 1e6).toFixed(2)}M` : v >= 1000 ? `${Math.round(v / 1000)}K` : n0(v));
const ago = (sec) => { const m = Math.max(0, Date.now() / 1000 - sec) / 60; return m < 1 ? `${Math.max(1, Math.round(m * 60))} s ago` : m < 60 ? `${Math.floor(m)} min ago` : `${Math.floor(m / 60)} h ago`; };
const day = (t, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(t).toLocaleDateString('en-GB', o);
const usdK = (v) => (v >= 1000 ? `$${+(v / 1000).toFixed(v >= 1e5 ? 0 : 1)}K` : `$${n0(v)}`);
const pct = (x, d = 1) => `${x > 0 ? '+' : ''}${x.toFixed(d)}%`;
const step = (x) => { const p = 10 ** Math.floor(Math.log10(x || 1)); const m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
function ticks(lo, hi, n = 4) {
  const st = step((hi - lo) / n || 1), a = Math.floor(lo / st) * st, out = [];
  for (let v = a; v <= hi + st * 0.999; v += st) out.push(+v.toFixed(10));
  return out;
}

/* ---------- tooltip ---------- */
let tipEl;
function tip(e, html) {
  tipEl ||= document.body.appendChild(h('div.dtip', { role: 'status' }));
  if (!html) { tipEl.hidden = true; return; }
  tipEl.hidden = false; tipEl.innerHTML = html;
  const r = tipEl.getBoundingClientRect();
  let x = e.clientX + 14, y = e.clientY - r.height - 12;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y < 8) y = e.clientY + 18;
  tipEl.style.left = `${Math.max(8, x)}px`; tipEl.style.top = `${y}px`;
}
const hideTip = () => tip(null, '');

/* ---------- chart kit (1 SVG unit = 1 CSS px, text stays 14 px) ----------
   Plot spans the width; the value axis sits on the right (exchange style);
   x labels under a darker baseline. */
const PT = 12, PB = 28, AX = 58;
let gid = 0;
const frame = (w, hgt, kids, cls = '') => s('svg', { width: w, height: hgt, viewBox: `0 0 ${w} ${hgt}`, role: 'img', class: cls }, kids);
function yAxis(w, y, tk, fmt) {
  return tk.flatMap((t) => [s('line', { class: 'gl', x1: 0, x2: w - AX + 6, y1: y(t), y2: y(t) }), s('text', { x: w - AX + 12, y: y(t) + 5 }, fmt(t))]);
}
const tag = (w, yv, text, color) => {
  const tw = Math.max(40, text.length * 8.4 + 12);
  return s('g', {}, s('rect', { x: w - AX + 4, y: yv - 12, width: tw, height: 24, rx: 4, fill: color }), s('text', { class: 'tag-t', x: w - AX + 4 + tw / 2, y: yv + 5, 'text-anchor': 'middle' }, text));
};

// Columns. vals: [{v, label?, tip}]
function columns(w, hgt, vals, { color, ref, refLabel, fmtY = n0, neg = false, every = 1 } = {}) {
  const lo = neg ? Math.min(0, ...vals.map((d) => d.v)) : 0, hi = Math.max(...vals.map((d) => d.v), ref || 0, 0) * 1.08;
  let tk = ticks(lo, hi || 1);
  if (neg) { const m = Math.max(Math.abs(tk[0]), Math.abs(tk.at(-1))); tk = ticks(-m, m); }
  const bot = tk[0], top = tk.at(-1), pw = w - AX;
  const y = (v) => PT + (hgt - PT - PB) * (1 - (v - bot) / (top - bot));
  const band = pw / vals.length, bw = Math.min(24, Math.max(4, band * 0.6));
  const g = yAxis(w, y, tk, fmtY);
  g.push(s('line', { class: 'base', x1: 0, x2: pw + 6, y1: y(0), y2: y(0) }));
  const bars = vals.map((d, i) => {
    const x = band * i + (band - bw) / 2, y0 = y(0), hh = Math.max(1, Math.abs(y(d.v) - y0)), r = Math.min(4, hh), up = d.v >= 0;
    const e = up ? y0 - hh : y0 + hh, dir = up ? 1 : -1;
    const path = `M${x},${y0}V${e + dir * r}Q${x},${e} ${x + r},${e}H${x + bw - r}Q${x + bw},${e} ${x + bw},${e + dir * r}V${y0}Z`;
    if (d.label != null && i % every === 0) g.push(s('text', { x: x + bw / 2, y: hgt - 6, 'text-anchor': 'middle' }, d.label));
    return s('path', { class: 'bar', d: path, fill: typeof color === 'function' ? color(d) : color });
  });
  g.push(...bars);
  if (ref != null) g.push(s('line', { class: 'ref', x1: 0, x2: pw + 6, y1: y(ref), y2: y(ref) }), s('text', { class: 'ref-t', x: pw, y: y(ref) - 7, 'text-anchor': 'end' }, refLabel));
  const svg = frame(w, hgt, g);
  vals.forEach((d, i) => {
    const on = (e) => { svg.classList.add('hov'); bars.forEach((b, k) => b.classList.toggle('on', k === i)); tip(e, d.tip); };
    svg.append(s('rect', { class: 'hit', x: band * i, y: 0, width: band, height: hgt, on: { pointermove: on, pointerdown: on, pointerleave: () => { svg.classList.remove('hov'); hideTip(); } } }));
  });
  return svg;
}

// Lines. series: [{pts:[{t,v}], color, width, wash, opacity}]; the first drives the tooltip and the value tag.
function lines(w, hgt, series, { fmtY = n0, xTicks, fmtX, tipOf, yMin, yMax, yTicks, tagText, marks = [], ref, refLabel } = {}) {
  const all = series.flatMap((sr) => sr.pts), t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  const vmax = yMax ?? Math.max(...all.map((p) => p.v)), vmin = yMin ?? Math.min(...all.map((p) => p.v));
  const pad = yMax == null ? (vmax - vmin) * 0.08 : 0;
  const tk = yTicks || ticks(yMin ?? vmin - pad, vmax + pad);
  const bot = tk[0], top = tk.at(-1), pw = w - AX;
  const x = (t) => (pw - 4) * (t - t0) / (t1 - t0 || 1);
  const y = (v) => PT + (hgt - PT - PB) * (1 - (v - bot) / (top - bot));
  const g = yAxis(w, y, tk, fmtY);
  g.push(s('line', { class: 'base', x1: 0, x2: pw + 6, y1: hgt - PB, y2: hgt - PB }));
  let lastX = -1e9; // thin labels so they never touch
  for (const t of xTicks(t0, t1)) { const xx = x(t); if (xx > 20 && xx < pw - 20 && xx - lastX >= 52) { lastX = xx; g.push(s('text', { x: xx, y: hgt - 6, 'text-anchor': 'middle' }, fmtX(t))); } }
  const defs = s('defs');
  for (const sr of series) {
    const d = sr.pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    if (sr.wash) {
      const id = `g${++gid}`;
      defs.append(s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: '0%', 'stop-color': sr.color, 'stop-opacity': 0.28 }), s('stop', { offset: '100%', 'stop-color': sr.color, 'stop-opacity': 0 })));
      g.push(s('path', { d: `${d}L${x(sr.pts.at(-1).t)},${y(bot)}L${x(sr.pts[0].t)},${y(bot)}Z`, fill: `url(#${id})` }));
    }
    g.push(s('path', { d, fill: 'none', stroke: sr.color, 'stroke-width': sr.width || 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: sr.opacity ?? 1 }));
  }
  if (ref != null) g.push(s('line', { class: 'ref', x1: 0, x2: pw + 6, y1: y(ref), y2: y(ref) }), s('text', { class: 'ref-t', x: 6, y: y(ref) - 7 }, refLabel));
  const main = series[0];
  for (const m of marks) g.push(s('circle', { cx: x(m.t), cy: y(m.v), r: m.r || 4, fill: m.color || main.color, stroke: 'var(--surface)', 'stroke-width': 2 }));
  const last = main.pts.at(-1);
  if (tagText) g.push(s('line', { class: 'xh', x1: x(last.t), x2: pw + 4, y1: y(last.v), y2: y(last.v) }), tag(w, y(last.v), tagText(last), main.color));
  const xh = s('line', { class: 'xh', y1: PT, y2: hgt - PB, visibility: 'hidden' });
  const dot = s('circle', { r: 5, fill: main.color, stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' });
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), t = t0 + (t1 - t0) * (e.clientX - r.left) / (pw - 4);
    let best = main.pts[0];
    for (const p of main.pts) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    for (const el of [xh, dot]) el.setAttribute('visibility', 'visible');
    xh.setAttribute('x1', x(best.t)); xh.setAttribute('x2', x(best.t));
    dot.setAttribute('cx', x(best.t)); dot.setAttribute('cy', y(best.v));
    tip(e, tipOf(best));
  };
  const leave = () => { for (const el of [xh, dot]) el.setAttribute('visibility', 'hidden'); hideTip(); };
  g.unshift(defs);
  g.push(xh, dot, s('rect', { class: 'hit', x: 0, y: 0, width: pw, height: hgt, on: { pointermove: move, pointerdown: move, pointerleave: leave } }));
  return frame(w, hgt, g);
}

const meter = (label, value, frac, color) => h('div.meter', { style: { '--m': color } },
  h('div.meter-h', h('span', label), h('b', value)),
  h('div.meter-t', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(frac * 100), 'aria-label': label }, h('i', { style: { width: `${Math.min(100, Math.max(0, frac * 100))}%` } })));
const key = (items) => h('div.legend', items.map(([kind, c, label]) => h('span.lg', h(`i.lg-${kind}`, { style: { '--c': c }, 'aria-hidden': 'true' }), label)));
const monthTicks = (t0, t1) => { const out = [], d = new Date(t0); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); while (d.getTime() <= t1) { d.setUTCMonth(d.getUTCMonth() + 1); out.push(d.getTime()); } return out; };
const weekTicks = (t0, t1) => { const out = []; for (let t = Math.ceil(t0 / 6048e5) * 6048e5; t <= t1; t += 6048e5) out.push(t); return out; };


/* ---------- data ---------- */
const get = (path) => fetch(API + path, { signal: AbortSignal.timeout(40000) }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
const ymd = (t) => new Date(t).toISOString().slice(0, 10);
const builderOf = (m) => m?.ens_domain_name || m?.metadata?.tags?.find((t) => t.tagType === 'name')?.name || (m?.hash ? `${m.hash.slice(0, 6)}…${m.hash.slice(-4)}` : '');

// Block data comes from a public JSON-RPC node: consecutive blocks, the true latest, quick.
// Only blocks not seen yet are fetched; headers carry everything the panels need.
const rpc = (calls) => fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10000),
  body: JSON.stringify(calls.map(([method, ...params], id) => ({ jsonrpc: '2.0', id, method, params }))) })
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((a) => { const out = []; for (const x of a) { if (!x.result) throw new Error('rpc'); out[x.id] = x.result; } return out; });
const hx = (n) => `0x${n.toString(16)}`;
// builders sign their blocks in extraData, e.g. "Titan (titanbuilder.xyz)"; a node's default is not text
function builderName(extra, miner) {
  let s = '';
  for (let i = 2; i < extra.length; i += 2) { const c = parseInt(extra.slice(i, i + 2), 16); if (c >= 32 && c < 127) s += String.fromCharCode(c); else if (c < 32) { s = ''; break; } }
  s = s.replace(/\s*\(.*$/, '').trim();
  return /^[\w .@-]{3,32}$/.test(s) && /[a-z]{3}/i.test(s) ? s : `${miner.slice(0, 6)}…${miner.slice(-4)}`;
}
async function chainBlocks(old = []) {
  const tip = Number((await rpc([['eth_blockNumber']]))[0]);
  const have = new Map(old.filter((b) => b[10]).map((b) => [b[0], b]));
  const want = [];
  for (let n = tip; n > tip - 50; n--) if (!have.has(n)) want.push(n);
  const counted = want.filter((n) => n > tip - 8);
  const res = want.length ? await rpc([...want.map((n) => ['eth_getHeaderByNumber', hx(n)]), ...counted.map((n) => ['eth_getBlockTransactionCountByNumber', hx(n)])]) : [];
  want.forEach((n, i) => {
    const b = res[i], at = counted.indexOf(n), base = Number(b.baseFeePerGas), used = Number(b.gasUsed);
    have.set(n, [n, Number(b.timestamp), used, Number(b.gasLimit), base, Math.round((base * used) / 1e9), null, at < 0 ? null : Number(res[want.length + at]),
      Math.round(Number(b.blobGasUsed || 0) / Number(GAS_PER_BLOB)), builderName(b.extraData, b.miner), 1]);
  });
  const out = [];
  for (let n = tip; n > tip - 50; n--) if (have.has(n)) out.push(have.get(n));
  return out;
}

// Blockscout can take 20 s or more per request. Every request is on its own: each one that
// arrives is saved and painted at once, so a slow or failed one never holds back the rest.
async function load(onPart) {
  const d = { ...(store.get()[KEY] || {}) };
  const part = (p, apply) => p.then((v) => { apply(v); store.set({ [KEY]: d }); onPart?.(); return true; }, () => false);
  const jobs = [part(get('/api/v2/stats'), (v) => {
    d.usd = +v.coin_price; d.chg = v.coin_price_change_percentage; d.gp = v.gas_prices; d.txToday = +v.transactions_today;
  })];
  const blocks = part(chainBlocks(d.blocks), (v) => { d.blocks = v; d.at = Date.now(); }).then((ok) => ok || part(get('/api/v2/blocks?type=block'), (v) => {
    if (!v.items?.length) return;
    // [number, time (s), gas used, gas limit, base fee (wei), burned (gwei), tips (gwei), txs, blobs, builder]
    d.blocks = v.items.map((b) => [b.height, Math.floor(Date.parse(b.timestamp) / 1000), +b.gas_used, +b.gas_limit, +b.base_fee_per_gas,
      Math.round(+b.burnt_fees / 1e9), Math.round(+b.priority_fee / 1e9), b.transactions_count, Math.round(+(b.blob_gas_used || 0) / Number(GAS_PER_BLOB)), builderOf(b.miner)]);
    d.at = Date.now();
  }));
  if (!d.slowAt || !d.price || Date.now() - d.slowAt > SLOW) {
    const to = ymd(Date.now()), from = ymd(Date.now() - 365 * 864e5);
    const line = (name, res) => get(`/stats-service/api/v1/lines/${name}?resolution=${res}&from=${from}&to=${to}`);
    const slow = [part(get('/api/v2/stats/charts/market'), (v) => { d.price = v.chart_data.map((p) => [Date.parse(p.date), Math.round(+p.closing_price * 100) / 100]).reverse(); }),
      part(line('newTxns', 'DAY'), (v) => { d.txs = v.chart.slice(0, -1).map((p) => [Date.parse(p.date), +p.value]); }), // today is still counting
      part(line('averageGasPrice', 'WEEK'), (v) => { d.gas = v.chart.map((p) => [Date.parse(p.date), Math.round(+p.value * 1000) / 1000]); })];
    jobs.push(Promise.all(slow).then((ok) => { if (ok.every(Boolean)) { d.slowAt = Date.now(); store.set({ [KEY]: d }); } }));
  }
  const ok = await blocks;
  await Promise.all(jobs);
  return ok;
}

/* ---------- view ---------- */
export function dashboard() {
  let failed = false, slowNote = false, prevTip = store.get()[KEY]?.blocks?.[0]?.[0], lastTry = 0, timer = 0;
  const stateEl = h('span.dash-state', { 'aria-live': 'polite' });
  const kpis = h('div.kpis'), panels = h('div.panels'), row = h('div.chain-row');
  const el = h('section.dash', { 'aria-label': 'Ethereum right now' },
    h('div.dash-head', h('h1', 'Ethereum right now'), stateEl),
    kpis, panels,
    h('div.chain-h', h('h2', 'Latest blocks'), h('a', { href: '#/block' }, 'Open the block explorer →')),
    h('div.chain', row));

  const kpi = (k, color, v, sub, href) => h('a.kpi', { href, style: { '--k': color } }, h('span.kpi-k', h('i'), k), h('span.kpi-v', v), h('span.kpi-s', sub));
  // panel: title, one figure, chart (drawn at its real width), link to the lesson
  const panel = (cls, t, v, hgt, draw, lesson, label) => {
    const box = h('div.ch', { style: { minHeight: `${hgt}px` } });
    box.draw = (w) => draw(w, hgt);
    return h(`section.pn${cls}`, h('div.pn-h', h('h3.pn-t', t), h('span.pn-v', v)), box, h('a.pn-l', { href: `#/learn/${lesson}` }, `${label} →`));
  };

  function paint(fresh = false) {
    const d = store.get()[KEY] || {};
    const B = (d.blocks || []).map(([n, t, used, limit, base, burn, tips, txs, blobs, builder]) => ({ n, t, used, limit, base, burn, tips, txs, blobs, builder }));
    const txs = (b) => (b.txs == null ? '' : ` · ${n0(b.txs)} txs`);
    const tipB = B[0], L = '…';
    const next = tipB ? Number(nextBaseFee({ baseFee: tipB.base, gasUsed: tipB.used, gasLimit: tipB.limit })) : null;
    const used = B.length ? B.reduce((a, b) => a + b.used, 0) / B.reduce((a, b) => a + b.limit, 0) : null;
    kpis.replaceChildren(
      kpi('Price', 'var(--c2)', d.usd ? `$${n0(d.usd)}` : L, d.chg == null ? '' : h('span', { class: d.chg >= 0 ? 'up' : 'down' }, `${d.chg >= 0 ? '▲' : '▼'} ${Math.abs(d.chg).toFixed(2)}% in 24 h`), '#/learn/what-is-ethereum'),
      kpi('Block', 'var(--c1)', tipB ? n0(tipB.n) : L, tipB ? `${ago(tipB.t)}${txs(tipB)}` : '', '#/learn/blocks-basics'),
      kpi('Base fee', 'var(--c3)', tipB ? [gw(tipB.base / 1e9), h('small', 'gwei')] : L, next != null ? `next block ${gw(next / 1e9)}` : '', '#/learn/fee-market'),
      kpi('Gas used', 'var(--c1)', used != null ? [`${(used * 100).toFixed(0)}%`, h('small', 'of the limit')] : L, used != null ? `target 50% · ${B.length} recent blocks` : '', '#/learn/gas'));

    const pr = (d.price || []).map(([t, v]) => ({ t, v }));
    if (pr.length && d.usd) pr.push({ t: Date.now(), v: d.usd });
    const pm = pr.length > 1 ? (pr.at(-1).v / pr[0].v - 1) * 100 : null;
    const td = (d.txs || []).map(([t, v]) => ({ t, v }));
    const ma = td.map((p, i) => ({ t: p.t, v: td.slice(Math.max(0, i - 6), i + 1).reduce((a, q) => a + q.v, 0) / Math.min(7, i + 1) }));
    const gy = (d.gas || []).map(([t, v]) => ({ t, v }));
    const old = B.slice().reverse(); // oldest first for charts
    const recent = old.slice(-24);
    const burn = B.reduce((a, b) => a + b.burn, 0) / 1e9, tips = B.some((b) => b.tips == null) ? null : B.reduce((a, b) => a + b.tips, 0) / 1e9;
    const blobAvg = B.length ? B.reduce((a, b) => a + b.blobs, 0) / B.length : null;
    const blockTip = (b, extra) => `<b>Block ${n0(b.n)}</b><br>${extra}<br>${ago(b.t)}${txs(b)}`;
    const dayLabel = (t) => day(t, { day: 'numeric', month: 'short' });

    // most important first: reading order is top-left → bottom-right
    panels.replaceChildren(
      panel('.w2', 'Price, past 30 days', d.usd ? [`$${n0(d.usd)}`, pm != null && h('small', `${pm >= 0 ? '▲' : '▼'} ${Math.abs(pm).toFixed(1)}% in 30 d`)] : L, 260,
        (w, hgt) => pr.length > 1 && lines(w, hgt, [{ pts: pr, color: 'var(--c2)', width: 2.25, wash: true }],
          { fmtY: usdK, xTicks: weekTicks, fmtX: dayLabel, tagText: (p) => `$${n0(p.v)}`, tipOf: (p) => `<b>${day(p.t)}</b><br>$${n0(p.v)}` }),
        'what-is-ethereum', 'What is Ethereum?'),
      panel('', 'Base fee, recent blocks', tipB ? [gw(tipB.base / 1e9), h('small', 'gwei')] : L, 260,
        (w, hgt) => old.length > 1 && lines(w, hgt, [{ pts: old.map((b) => ({ t: b.n, v: b.base / 1e9, b })), color: 'var(--c3)', width: 2.25, wash: true }],
          { fmtY: gw, yMin: 0, xTicks: (a, z) => ticks(a, z, 3).filter((t) => t >= a && t <= z), fmtX: (t) => `…${String(t).slice(-3)}`, tagText: (p) => gw(p.v),
            tipOf: (p) => blockTip(p.b, `base fee ${gw(p.v)} gwei`) }),
        'fee-market', 'The fee market'),
      panel('.w2', 'Transactions per day, past year', td.length ? [mil(ma.at(-1).v), h('small', '7-day average')] : L, 260,
        (w, hgt) => td.length > 1 && [lines(w, hgt, [{ pts: ma, color: 'var(--c1)', width: 2.25, wash: true }, { pts: td, color: 'var(--c1)', width: 1, opacity: 0.35 }],
          { fmtY: mil, yMin: 0, xTicks: monthTicks, fmtX: (t) => day(t, { month: 'short' }), tagText: (p) => mil(p.v),
            tipOf: (p) => { const raw = td.find((q) => q.t === p.t); return `<b>${day(p.t)}</b><br>7-day avg ${n0(p.v)}<br>That day ${n0(raw?.v)}`; } }),
        key([['line', 'var(--c1)', '7-day average'], ['line', 'color-mix(in srgb, var(--c1) 40%, transparent)', 'Daily']])],
        'transactions-basics', 'Transactions & gas'),
      panel('', 'Gas used per block', tipB ? [`${(tipB.used / 1e6).toFixed(1)}M`, h('small', `of ${(tipB.limit / 1e6).toFixed(0)}M`)] : L, 260,
        (w, hgt) => recent.length && columns(w, hgt, recent.map((b, i) => ({ v: b.used / 1e6, label: i % 6 === 5 ? `…${String(b.n).slice(-3)}` : null, tip: blockTip(b, `${(b.used / 1e6).toFixed(1)}M gas, ${((b.used / b.limit) * 100).toFixed(0)}% of the limit`) })),
          { color: 'var(--c1)', ref: tipB.limit / 2e6, refLabel: 'target', fmtY: (t) => `${t}M` }),
        'fee-market', 'Why the target is half'),
      panel('', 'Gas price, past year', d.gp ? [gw(d.gp.average), h('small', 'gwei now')] : L, 210,
        (w, hgt) => gy.length > 1 && lines(w, hgt, [{ pts: gy, color: 'var(--c3)', width: 2.25, wash: true }],
          { fmtY: gw, yMin: 0, xTicks: monthTicks, fmtX: (t) => day(t, { month: 'short' }), tipOf: (p) => `<b>Week of ${day(p.t)}</b><br>average ${gw(p.v)} gwei` }),
        'gas', 'Gas'),
      panel('', 'Blobs per block', blobAvg != null ? [blobAvg.toFixed(1), h('small', 'average')] : L, 210,
        (w, hgt) => recent.length && columns(w, hgt, recent.map((b, i) => ({ v: b.blobs, label: i % 6 === 5 ? `…${String(b.n).slice(-3)}` : null, tip: blockTip(b, `${b.blobs} blob${b.blobs === 1 ? '' : 's'} (max ${BLOBS.max})`) })),
          { color: 'var(--c2)', ref: Number(BLOBS.target), refLabel: 'target', fmtY: (t) => String(t) }),
        'blobs', 'Blobs & data availability'),
      panel('', 'Who built recent blocks', B.length ? [burn.toFixed(3), h('small', 'ETH burned')] : L, 0,
        () => {
          if (!B.length) return null;
          const by = new Map(); for (const b of B) by.set(b.builder || 'unknown', (by.get(b.builder || 'unknown') || 0) + 1);
          const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 5), rest = B.length - top.reduce((a, [, c]) => a + c, 0);
          const rows = rest ? [...top, ['Others', rest]] : top, mx = Math.max(...rows.map(([, c]) => c));
          return [h('div.bars', rows.map(([n, c]) => h('div.bar-r', { title: `${n}: ${c} blocks` }, h('span', n),
            h('span.bar-t', h('i', { style: { width: `${(c / mx) * 100}%`, background: n === 'Others' ? 'var(--border-2)' : 'var(--c1)' } })), h('b', `${Math.round((c / B.length) * 100)}%`)))),
          tips != null && meter('Burned vs tipped', `${burn.toFixed(3)} : ${tips.toFixed(3)} ETH`, burn / (burn + tips || 1), 'var(--c3)')];
        }, 'mempool-mev', 'Mempool, builders & MEV'));
    drawCharts();

    row.replaceChildren(
      h('div.blk.next', h('b', 'Next block'), tipB ? [h('span', `#${n0(tipB.n + 1)}`), h('span', `base fee ${gw(next / 1e9)} gwei`), h('span', next > tipB.base ? 'rising' : next < tipB.base ? 'falling' : 'steady')] : h('span', L)),
      ...B.slice(0, 7).map((b, i) => h(`a.blk${fresh && i === 0 && b.n !== prevTip ? '.fresh' : ''}`, { href: `#/block/${b.n}`, title: `Open block ${n0(b.n)}` },
        h('b', `#${n0(b.n)}`), h('span', ago(b.t)),
        h('span.full', { title: `${Math.round((b.used / b.limit) * 100)}% of the gas limit` }, h('i', { style: { width: `${Math.min(100, (b.used / b.limit) * 100)}%` } })),
        h('span', b.txs == null ? ' ' : `${n0(b.txs)} txs`), h('span.pool', b.builder || ' '))));
    if (fresh) prevTip = B[0]?.n;
    paintState();
  }

  function drawCharts() {
    for (const box of el.querySelectorAll('.ch')) {
      const w = Math.max(260, box.clientWidth || 600);
      box.replaceChildren(...[box.draw?.(w)].flat().filter(Boolean));
    }
  }
  let rw = 0;
  const ro = new ResizeObserver(() => { if (Math.abs(panels.clientWidth - rw) > 4) { rw = panels.clientWidth; drawCharts(); } });
  ro.observe(panels);

  function paintState() {
    const at = store.get()[KEY]?.at;
    stateEl.classList.toggle('bad', failed);
    stateEl.textContent = !at ? (failed ? 'Blockscout did not answer. Trying again…' : slowNote ? 'Blockscout is slow. Still loading…' : 'Loading…') : `${failed ? 'Offline · ' : ''}Updated ${ago(at / 1000)}`;
  }

  paint();
  const tick = async () => {
    if (!el.isConnected) { ro.disconnect(); hideTip(); return; }
    if (document.visibilityState === 'visible' && Date.now() - lastTry > EVERY - 1000) {
      lastTry = Date.now();
      slowNote = false;
      const slowTimer = setTimeout(() => { slowNote = true; paintState(); }, 6000);
      failed = !(await load(() => paint(true)).catch(() => false));
      clearTimeout(slowTimer);
      paint(true);
    } else paintState();
    timer = setTimeout(tick, document.visibilityState === 'visible' ? 10_000 : 30_000);
  };
  setTimeout(tick, 0);
  return el;
}
