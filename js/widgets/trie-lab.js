// Trie lab: insert and delete key → value pairs and watch the Merkle Patricia trie rebuild.
// Branch, extension and leaf nodes are drawn differently; nodes rehashed by the last edit are outlined;
// click a node to read its RLP bytes.
import { h, s, frame, css, btn, legend, flash } from '../ui/dom.js?v=99d03820';
import { hexView } from '../ui/hexview.js?v=99d03820';
import { Trie, toNibbles } from '../lib/trie.js?v=99d03820';
import { decodeNode } from '../lib/rlp.js?v=99d03820';
import { utf8, fromUtf8, bytesToHex } from '../lib/bytes.js?v=99d03820';

css('trie-lab', `
.tl-form { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 8px; align-items: end; }
@media (max-width: 560px) { .tl-form { grid-template-columns: 1fr 1fr; } .tl-form .btn { grid-column: 1 / -1; } }
.tl-form .input { font-family: var(--mono); min-height: 44px; }
.tl-form .btn { min-height: 44px; }
.tl-nib { min-height: 22px; margin: 6px 0 10px; font-size: 14px; color: var(--muted); }
.tl-nib b { font: 600 14px var(--mono); color: var(--text); letter-spacing: 2px; }
.tl-nib.bad { color: var(--bad); }
.tl-keys { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
.tl-key { display: inline-flex; align-items: center; gap: 8px; padding: 2px 2px 2px 10px; border: 1px solid var(--border-2); border-radius: var(--r); font: 14px var(--mono); color: var(--text); }
.tl-key span { color: var(--muted); }
.tl-key .btn { min-height: 32px; min-width: 32px; padding: 4px; }
.tl-scroll { overflow-x: auto; padding: 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); min-height: 120px; }
.tl-scroll svg { display: block; max-width: none; }
.tl-empty { color: var(--muted); font-size: 14px; padding: 36px 4px; }
.tl-edge { fill: none; stroke: var(--border-2); stroke-width: 1.5; }
.tl-node { cursor: pointer; outline: none; }
.tl-node .box { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 1.2; }
.tl-node.extension .box { fill: color-mix(in srgb, var(--info) 10%, var(--surface)); stroke: var(--info); }
.tl-node.leaf .box { fill: color-mix(in srgb, var(--pink) 10%, var(--surface)); stroke: var(--pink); }
.tl-node.chg .box { stroke: var(--accent); stroke-width: 3; }
.tl-node:hover .box, .tl-node:focus-visible .box, .tl-node.sel .box { fill: var(--accent-soft); }
.tl-node:focus-visible .box { stroke-dasharray: 5 3; }
.tl-node text { font: 14px var(--sans); fill: var(--text-2); pointer-events: none; }
.tl-node .m { font-family: var(--mono); fill: var(--text); }
.tl-node .cell { fill: var(--surface); stroke: var(--border); }
.tl-node .cell.on { fill: var(--text-2); stroke: var(--text-2); }
.tl-node .d { font-family: var(--mono); fill: var(--muted); text-anchor: middle; }
.tl-node .d.on { fill: var(--bg); font-weight: 600; }
.tl-ref { font: 14px var(--mono); fill: var(--muted); }
.tl-root { margin: 14px 0 0; }
.tl-detail { margin-top: 14px; }
.tl-detail .hex { padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); max-height: 220px; overflow-y: auto; }
.tl-note { font-size: 14px; color: var(--muted); margin-top: 8px; word-break: break-all; }
.tl-note b { font: 600 14px var(--mono); color: var(--text); }
`);

const CLASSIC = [['do', 'verb'], ['dog', 'puppy'], ['doge', 'coin'], ['horse', 'stallion']];
const MAX = 10, CW = 17, NW = 164, BW = CW * 16 + 16, NH = 48, LBL = 22, STEP = 94, GX = 16;
const nib = (a) => a.map((x) => x.toString(16)).join('');
const quote = (b) => `“${fromUtf8(b)}”`;
const hx = (i) => i.toString(16);

// one hexView field list for a node's RLP
function nodeFields(n) {
  const root = decodeNode(n.rlp);
  const F = [{ key: 'l', label: 'List prefix', start: 0, end: root.dataStart, group: 'len', value: `${root.items.length} items, ${root.end - root.dataStart} bytes` }];
  const add = (it, key, label, group, value) => {
    const whole = it.list || it.dataStart === it.start;
    if (!whole) F.push({ key: key + 'p', label, start: it.start, end: it.dataStart, group: 'len', skip: true });
    F.push({ key, label, start: whole ? it.start : it.dataStart, end: it.end, group, value });
  };
  const child = (it, key, name) => (it.list
    ? add(it, key, `${name}: child stored whole`, 'data', `${it.end - it.start} bytes: shorter than a hash, so no hash is used`)
    : add(it, key, `${name}: hash of the child`, 'hash'));
  if (n.type === 'branch') {
    root.items.forEach((it, i) => {
      if (!it.list && it.end === it.dataStart) F.push({ key: 's' + i, label: i < 16 ? `Slot ${hx(i)}: empty` : 'Value: empty', start: it.start, end: it.end, group: 'len', skip: true });
      else if (i === 16) add(it, 'v', 'Value', 'value', quote(n.value));
      else child(it, 's' + i, `Slot ${hx(i)}`);
    });
  } else {
    const p = root.items[0], flag = n.rlp[p.dataStart] >> 4;
    add(p, 'k', 'Path, hex-prefix encoded', 'id', `first nibble ${flag} = ${flag >= 2 ? 'leaf' : 'extension'}, ${flag & 1 ? 'odd' : 'even'} count; then ${nib(n.path) || 'nothing'}`);
    if (n.type === 'leaf') add(root.items[1], 'v', 'Value', 'value', quote(n.value));
    else child(root.items[1], 'c', 'Child');
  }
  return F;
}

export default function trieLab(el) {
  const { body, setFoot } = frame(el, { title: 'Trie builder', sub: 'Insert a key, then click a node.' });
  let entries = new Map(CLASSIC), prev = null, trie, picked = null;
  const groups = new Map();

  const keyIn = h('input.input', { 'aria-label': 'Key', placeholder: 'key', maxlength: 8, spellcheck: false, autocapitalize: 'off' });
  const valIn = h('input.input', { 'aria-label': 'Value', placeholder: 'value', maxlength: 16, spellcheck: false, autocapitalize: 'off' });
  const nibEl = h('div.tl-nib', { role: 'status' });
  const keysEl = h('div.tl-keys'), scroll = h('div.tl-scroll'), detail = h('div.tl-detail');
  const rootOut = h('div.out.big'), rootLabel = h('div.label', { style: { marginBottom: '6px' } });

  const say = (msg, bad) => { nibEl.classList.toggle('bad', !!bad); nibEl.replaceChildren(...[].concat(msg)); };
  const showNibbles = () => {
    const k = utf8(keyIn.value);
    if (!k.length) say('A key is split into nibbles: one hex digit each.');
    else if (k.length > 8) say('Keep the key to 8 bytes so the tree stays readable.', true);
    else say(['Nibbles of this key: ', h('b', nib(toNibbles(k)))]);
  };
  const insert = () => {
    const k = keyIn.value, v = valIn.value;
    if (!k || utf8(k).length > 8) return say('Type a key of 1 to 8 bytes.', true);
    if (!v || utf8(v).length > 16) return say('Type a value of 1 to 16 bytes. To remove a key, press its ✕.', true);
    if (!entries.has(k) && entries.size >= MAX) return say(`${MAX} keys is the limit here. Remove one first.`, true);
    entries.set(k, v); keyIn.value = valIn.value = '';
    rebuild(true); showNibbles();
  };
  keyIn.addEventListener('input', showNibbles);
  for (const i of [keyIn, valIn]) i.addEventListener('keydown', (e) => e.key === 'Enter' && insert());

  body.append(
    h('div.tl-form', h('div.field', h('label', 'Key (text)'), keyIn), h('div.field', h('label', 'Value (text)'), valIn), btn('Insert', insert, { cls: 'btn-primary', icon: 'plus' })),
    nibEl, keysEl, scroll,
    legend([['box', 'var(--border-2)', 'Branch: 16 slots and a value'], ['box', 'var(--info)', 'Extension: shared nibbles'], ['box', 'var(--pink)', 'Leaf: rest of the key, value'], ['line', 'var(--accent)', 'Rehashed by the last edit']]),
    h('div.tl-root', rootLabel, rootOut), detail);

  function rebuild(mark) {
    const old = trie?.rootHash;
    trie = new Trie();
    for (const [k, v] of entries) trie.put(utf8(k), utf8(v));
    keysEl.replaceChildren(...[...entries].map(([k, v]) => h('span.tl-key', k, h('span', `→ ${v}`),
      btn('', () => { entries.delete(k); rebuild(true); }, { cls: 'btn-sm btn-ghost', icon: 'x', title: `Remove ${k}` }))));
    picked = null;
    draw(mark ? prev : null);
    rootLabel.textContent = trie.tree ? 'Root hash = Keccak-256 of the root node' : 'Root hash of the empty trie = Keccak-256 of 0x80';
    const r = bytesToHex(trie.rootHash);
    if (rootOut.dataset.v !== r) { rootOut.dataset.v = r; rootOut.textContent = r; if (old) flash(rootOut); }
    resetB.disabled = entries.size === CLASSIC.length && CLASSIC.every(([k, v]) => entries.get(k) === v);
    showDetail();
  }

  function draw(before) {
    groups.clear();
    const seen = new Set();
    const top = trie.tree;
    if (!top) { prev = seen; scroll.replaceChildren(h('div.tl-empty', 'No keys, no nodes. Insert a key to grow the first leaf.')); return; }
    const lay = (n) => {
      const kids = n.type === 'extension' ? [[-1, lay(n.child)]] : n.type === 'branch' ? n.children.map((c, i) => c && [i, lay(c)]).filter(Boolean) : [];
      const w = n.type === 'branch' ? BW : NW, inner = kids.reduce((a, [, k]) => a + k.sw, 0) + GX * Math.max(0, kids.length - 1);
      return { n, w, kids, inner, sw: Math.max(w, inner) };
    };
    const gE = s('g'), gN = s('g');
    let depth = 0;
    const place = (L, x0, d, px, py) => {
      const { n } = L, x = x0 + (L.sw - L.w) / 2, y = d * STEP + LBL, cx = x + L.w / 2, id = bytesToHex(n.hash);
      depth = Math.max(depth, d); seen.add(id);
      if (px != null) gE.append(s('path', { class: 'tl-edge', d: `M${px},${py}C${px},${(py + y) / 2} ${cx},${(py + y) / 2} ${cx},${y}` }));
      gE.append(s('text', { class: 'tl-ref', x, y: y - 6 }, n === top ? `root ${id.slice(0, 8)}…` : n.embedded ? `inline ${n.rlp.length} B` : `${id.slice(0, 6)}…`));
      const g = s('g', { class: `tl-node ${n.type}${before && !before.has(id) ? ' chg' : ''}`, tabindex: 0, role: 'button',
        'aria-label': `${n.type} node${n.path ? ' ' + nib(n.path) : ''}${n.value ? ', value ' + fromUtf8(n.value) : ''}. Show its bytes` },
        s('rect', { class: 'box', x, y, width: L.w, height: NH, rx: 3 }));
      const t = (dy, ...k) => g.append(s('text', { x: x + 8, y: y + dy }, ...k));
      if (n.type === 'leaf') { t(19, 'leaf ', s('tspan', { class: 'm' }, nib(n.path) || '·')); t(39, s('tspan', { class: 'm' }, quote(n.value))); }
      else if (n.type === 'extension') { t(19, 'extension'); t(39, s('tspan', { class: 'm' }, nib(n.path))); }
      else {
        t(18, 'branch', n.value && ' · value ', n.value && s('tspan', { class: 'm' }, quote(n.value)));
        n.children.forEach((c, i) => g.append(
          s('rect', { class: `cell${c ? ' on' : ''}`, x: x + 8 + i * CW, y: y + 24, width: CW, height: 18 }),
          s('text', { class: `d${c ? ' on' : ''}`, x: x + 8 + i * CW + CW / 2, y: y + 38 }, hx(i))));
      }
      const pick = () => { picked = picked === n ? null : n; showDetail(); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      gN.append(g); groups.set(n, g);
      let kx = x0 + (L.sw - L.inner) / 2;
      for (const [slot, k] of L.kids) { place(k, kx, d + 1, slot < 0 ? cx : x + 8 + slot * CW + CW / 2, slot < 0 ? y + NH : y + 42); kx += k.sw + GX; }
    };
    const L = lay(top);
    place(L, 1, 0);
    const W = Math.ceil(L.sw) + 2, H = depth * STEP + LBL + NH + 2;
    scroll.replaceChildren(s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'The trie, root at the top' }, gE, gN));
    prev = seen;
  }

  function showDetail() {
    for (const [n, g] of groups) g.classList.toggle('sel', n === picked);
    const n = picked;
    if (!n) { detail.replaceChildren(h('div.tl-note', trie.tree ? 'Click a node to see the bytes that get hashed.' : '')); return; }
    const F = nodeFields(n), view = hexView(n.rlp, F);
    [...view.querySelector('.fields').children].forEach((row, i) => F[i].skip && row.remove());
    detail.replaceChildren(
      h('div.label', { style: { marginBottom: '6px' } }, `${n.type[0].toUpperCase()}${n.type.slice(1)} node: ${n.rlp.length} bytes of RLP`), view,
      h('div.tl-note', n === trie.tree ? ['Keccak-256 of these bytes is the root hash: ', h('b', bytesToHex(n.hash))]
        : n.embedded ? `Under 32 bytes, so the parent stores these ${n.rlp.length} bytes as they are instead of a hash.`
          : ['The parent stores Keccak-256 of these bytes: ', h('b', bytesToHex(n.hash))]));
  }

  const resetB = btn('Classic example', () => { entries = new Map(CLASSIC); rebuild(false); showNibbles(); }, { icon: 'reset' });
  setFoot(resetB, btn('Empty the trie', () => { entries = new Map(); rebuild(false); showNibbles(); }), h('span.grow'), h('span', 'Same keys and values, same root, in any order of insertion.'));
  rebuild(false); showNibbles();
}
