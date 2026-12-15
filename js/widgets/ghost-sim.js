// LMD-GHOST on a small block tree: move votes, add blocks, watch subtree weights and the head. Rules from lib/pos.js.
import { h, s, frame, css, btn, seg, legend } from '../ui/dom.js?v=99d03820';
import { eth, toEth, subtreeWeights, ghostHead, proposerBoost } from '../lib/pos.js?v=99d03820';

css('ghost-sim', `
.gh-row { display: flex; gap: 8px 12px; flex-wrap: wrap; align-items: center; margin-bottom: 10px; }
.gh-vals { display: flex; gap: 4px; flex-wrap: wrap; }
.gh-vals button { width: 40px; min-height: 40px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface); font: 700 15px var(--mono); color: var(--text); cursor: pointer; }
.gh-vals button:hover { background: var(--surface-2); }
.gh-vals button.on { background: var(--accent-fill); border-color: var(--accent-fill); color: var(--accent-ink); }
.gh-scroll { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
.gh-svg { display: block; max-width: none; }
.gh-svg text { font: 14px var(--sans); fill: var(--text-2); }
.gh-svg .id { font: 700 15px var(--mono); fill: var(--text); }
.gh-svg .edge { stroke: var(--border-2); stroke-width: 1.4; fill: none; }
.gh-svg .edge.on { stroke: var(--accent); stroke-width: 2.5; }
.gh-svg .blk { cursor: pointer; }
.gh-svg .blk rect { fill: var(--surface); stroke: var(--border-2); stroke-width: 1.2; }
.gh-svg .blk:hover rect, .gh-svg .blk:focus-visible rect { stroke: var(--text); }
.gh-svg .blk:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.gh-svg .blk.path rect { stroke: var(--accent); stroke-width: 2; }
.gh-svg .blk.root rect { fill: var(--surface-3); }
.gh-svg .blk.head rect { fill: var(--accent-soft); stroke: var(--accent); stroke-width: 2; }
.gh-svg .bst { fill: none; stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 4 3; }
.gh-svg .vote circle { fill: var(--text-2); }
.gh-svg .vote.sel circle { fill: var(--accent-fill); }
.gh-svg .vote text { fill: var(--bg); font: 700 14px var(--mono); }
.gh-svg .vote.sel text { fill: var(--accent-ink); }
.gh-out { margin: 12px 0 0; font-size: 15px; color: var(--text-2); min-height: 3em; }
.gh-out b { font-family: var(--mono); color: var(--text); }
`);

const STAKE = eth(32), NV = 8, ROOT = 'J';
const BOOST = proposerBoost(STAKE * BigInt(NV)); // the 8 validators stand for one slot's committee
const INIT = () => ({ blocks: { J: null, A: 'J', B: 'A', C: 'A', D: 'B' }, votes: ['B', 'B', 'D', 'D', 'C', 'C', 'C', 'A'], boost: null });
const BW = 76, BH = 40, DX = 110, DY = 104, MAX_BLOCKS = 10, MAX_DEPTH = 4, MAX_LEAVES = 5;
const e1 = (g) => toEth(g).toLocaleString('en-US', { maximumFractionDigits: 1 });

export default function ghostSim(el) {
  const { body, setFoot } = frame(el, { title: 'Fork choice: LMD-GHOST', sub: 'Pick a validator, then click a block to move its vote.' });
  let { blocks, votes, boost } = INIT(), sel = 0, mode = 'vote', note = '';

  const valsEl = h('div.gh-vals', { role: 'group', 'aria-label': 'Validator' });
  const valBtns = votes.map((_, i) => { const b = h('button', { type: 'button', on: { click: () => { sel = i; modeSeg.set('vote'); mode = 'vote'; paint(); } } }, String(i + 1)); valsEl.append(b); return b; });
  const modeSeg = seg([['vote', 'Move a vote'], ['add', 'Add a block']], mode, (v) => { mode = v; paint(); });
  const endB = btn('End the slot', () => { note = `The slot is over: block ${boost.block} loses its boost.`; boost = null; paint(); });
  const resetB = btn('Reset', () => { ({ blocks, votes, boost } = INIT()); sel = 0; note = ''; mode = 'vote'; modeSeg.set('vote'); paint(); }, { icon: 'reset' });
  const box = h('div.gh-scroll'), outEl = h('p.gh-out', { 'aria-live': 'polite' });

  const kids = (id) => Object.keys(blocks).filter((k) => blocks[k] === id).sort();
  const depth = (id) => { let d = 0; for (let b = blocks[id]; b != null; b = blocks[b]) d++; return d; };
  function act(id) {
    if (mode === 'vote') {
      const old = votes[sel];
      note = old === id ? `Validator ${sel + 1} already votes for ${id}.` : `Validator ${sel + 1} now votes for ${id}. Its older vote for ${old} no longer counts.`;
      votes[sel] = id;
    } else {
      const ids = Object.keys(blocks), leaves = ids.filter((k) => !kids(k).length).length + (kids(id).length ? 1 : 0);
      if (ids.length >= MAX_BLOCKS || leaves > MAX_LEAVES) note = 'The demo tree is full. Press Reset to start again.';
      else if (depth(id) >= MAX_DEPTH) note = 'The demo tree is only five blocks deep. Add the block further left.';
      else {
        const nid = String.fromCharCode(Math.max(...ids.filter((k) => k !== ROOT).map((k) => k.charCodeAt(0))) + 1); // E, F, ... (at most I)
        blocks[nid] = id; boost = { block: nid, weight: BOOST };
        note = `Block ${nid} arrives on time on top of ${id}: it has no votes yet, but gets the proposer boost of ${e1(BOOST)} ETH for this slot.`;
      }
    }
    paint();
  }
  function paint() {
    valBtns.forEach((b, i) => { b.classList.toggle('on', i === sel); b.setAttribute('aria-pressed', String(i === sel)); b.setAttribute('aria-label', `Validator ${i + 1}, votes for ${votes[i]}`); });
    endB.disabled = !boost;
    const vs = votes.map((block) => ({ block, weight: STAKE }));
    const w = subtreeWeights(blocks, vs, boost), path = ghostHead(blocks, vs, ROOT, boost), head = path[path.length - 1];
    // layout: leaves get rows in depth-first order; a parent sits in the middle of its children
    const pos = {}; let row = 0;
    const place = (id) => { const c = kids(id); const ys = c.map(place); return (pos[id] = { x: 14 + depth(id) * DX, y: c.length ? (ys[0] + ys[ys.length - 1]) / 2 : 24 + row++ * DY }).y; };
    place(ROOT);
    const W = 14 + MAX_DEPTH * DX + BW + 14, H = row * DY + 8;
    const svg = s('svg', { class: 'gh-svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    for (const id of Object.keys(blocks)) if (blocks[id]) {
      const a = pos[blocks[id]], b = pos[id], on = path.includes(id);
      svg.append(s('path', { class: `edge${on ? ' on' : ''}`, d: `M${a.x + BW} ${a.y + BH / 2}C${a.x + BW + 17} ${a.y + BH / 2} ${b.x - 17} ${b.y + BH / 2} ${b.x} ${b.y + BH / 2}` }));
    }
    for (const id of Object.keys(blocks)) {
      const p = pos[id], cls = `blk${id === ROOT ? ' root' : ''}${path.includes(id) ? ' path' : ''}${id === head ? ' head' : ''}`;
      const tag = id === head ? 'head' : id === ROOT ? 'justified' : '';
      const g = s('g', { class: cls, role: 'button', tabindex: 0, 'aria-label': `Block ${id}, subtree weight ${e1(w[id])} ETH${tag ? ', ' + tag : ''}. ${mode === 'vote' ? `Move validator ${sel + 1}’s vote here` : 'Add a block on top'}`,
        on: { click: () => act(id), keydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(id); } } } },
        s('rect', { x: p.x, y: p.y, width: BW, height: BH, rx: 3 }),
        s('text', { class: 'id', x: p.x + BW / 2, y: p.y + (tag ? 17 : 26), 'text-anchor': 'middle' }, id),
        tag && s('text', { x: p.x + BW / 2, y: p.y + 34, 'text-anchor': 'middle' }, tag));
      svg.append(g, s('text', { x: p.x, y: p.y - 6 }, `${e1(w[id])} ETH`));
      if (boost && boost.block === id) svg.append(s('rect', { class: 'bst', x: p.x - 4, y: p.y - 4, width: BW + 8, height: BH + 8, rx: 5 }));
      votes.forEach((b, i) => b === id && svg.append(((n) => s('g', { class: `vote${i === sel ? ' sel' : ''}` },
        s('circle', { cx: p.x + 10 + (n % 4) * 22, cy: p.y + BH + 14 + Math.floor(n / 4) * 22, r: 10 }),
        s('text', { x: p.x + 10 + (n % 4) * 22, y: p.y + BH + 19 + Math.floor(n / 4) * 22, 'text-anchor': 'middle' }, String(i + 1))))(votes.slice(0, i).filter((x) => x === id).length)));
    }
    box.replaceChildren(svg);
    const forks = path.slice(0, -1).map((id) => [id, kids(id)]).filter(([, c]) => c.length > 1).map(([id, c]) => {
      const win = path[path.indexOf(id) + 1], top = c.filter((k) => w[k] === w[win]).length > 1;
      return `at ${id}, ${c.map((k) => `${k} has ${e1(w[k])}`).join(' and ')} ETH${top ? ': a tie, so the later letter wins' : ''}`;
    });
    outEl.replaceChildren(h('span', 'Head: '), h('b', head), h('span', ` · path ${path.join(' → ')}${forks.length ? ' · ' + forks.join('; ') : ''}.`), note && h('span', ' ' + note));
  }

  body.append(
    h('div.gh-row', h('span.label', 'Validator'), valsEl),
    h('div.gh-row', h('span.label', 'A click on a block will'), modeSeg, endB, resetB),
    box,
    legend([['box', 'var(--accent-soft)', 'Head'], ['line', 'var(--accent)', 'Path the rule follows'], ['box', 'var(--surface-3)', 'Last justified checkpoint'],
      ['dot', 'var(--text-2)', 'A validator’s latest vote'], ['dot', 'var(--accent-fill)', 'Selected validator'], ['outline', 'var(--accent)', 'Proposer boost']]),
    outEl);
  setFoot(h('span', `Eight validators of 32 ETH each. The number over a block is its subtree weight. Boost = 40% of their combined weight = ${e1(BOOST)} ETH.`));
  paint();
}
