// HD wallet explorer: entropy → seed phrase (BIP 39) → seed (PBKDF2) → master key
// (BIP 32) → derivation tree m/44'/60'/0'/0/i → Ethereum accounts.
import { h, s, frame, btn, seg, css, out, icon, sleep, reducedMotion, legend } from '../ui/dom.js?v=99d03820';
import { bytesToHex, bigToHex, hexToBytes, randomBytes, concat, utf8 } from '../lib/bytes.js?v=99d03820';
import { hmacSha512 } from '../lib/hash.js?v=99d03820';
import * as hd from '../lib/hd.js?v=99d03820';
import { addressFromPub, toChecksum } from '../lib/eth.js?v=99d03820';

css('hd-tree', `
.hd-sec { padding: 16px 0; border-top: 1px solid var(--border); } /* divider */
.hd-sec:first-child { border-top: 0; padding-top: 0; }
.hd-sec h4 { margin: 0 0 10px; font: 700 15px var(--sans); display: flex; align-items: center; gap: 10px; color: var(--text); }
.hd-sec h4 .n { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font: 600 14px/1 var(--sans); border: 1px solid var(--border-2); color: var(--text-2); }
.hd-words { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 6px; }
.hd-word { padding: 7px 9px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); animation: fade .18s var(--ease) both; }
.hd-word .wb { font: 14px/1.3 var(--mono); color: var(--muted); }
.hd-word .wb i { font-style: normal; color: var(--pink); font-weight: 600; }
.hd-word .ww { font: 600 14px/1.3 var(--sans); color: var(--text); display: flex; justify-content: space-between; gap: 6px; }
.hd-word .ww span { font: 500 14px var(--mono); color: var(--muted); }
.hd-bar { height: 8px; border-radius: 2px; background: var(--surface-3); overflow: hidden; }
.hd-bar i { display: block; height: 100%; width: 0; background: var(--accent-fill); }
.hd-split { font: 14px/1.6 var(--mono); word-break: break-all; padding: 10px 12px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); }
.hd-split .k { color: var(--accent); } .hd-split .c { color: var(--violet); }
.hd-treebox { overflow-x: auto; border-radius: var(--r-lg); background: var(--bg-2); border: 1px solid var(--border); }
.hd-svg { min-width: 720px; width: 100%; height: auto; display: block; }
.hd-edge { fill: none; stroke: var(--border-2); stroke-width: 1.5; transition: stroke .2s var(--ease); }
.hd-edge.on { stroke: var(--accent); stroke-width: 2; }
@keyframes hd-draw { from { stroke-dashoffset: 400; } to { stroke-dashoffset: 0; } }
.hd-node { cursor: pointer; }
.hd-node rect { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 1.5; transition: fill .15s var(--ease), stroke .15s var(--ease); }
.hd-node.hard rect { stroke-dasharray: 0; stroke: color-mix(in srgb, var(--violet) 60%, var(--border-2)); }
.hd-node.on rect { stroke: var(--accent); fill: var(--accent-soft); }
.hd-node:hover rect { stroke: var(--accent); }
.hd-node:focus-visible { outline: none; }
.hd-node:focus-visible rect { stroke: var(--accent); stroke-width: 2.5; }
.hd-node text { font: 600 13px var(--mono); fill: var(--text); text-anchor: middle; pointer-events: none; } /* svg-scaled */
.hd-node text.sub { font: 500 13px var(--sans); fill: var(--muted); } /* svg-scaled */
.hd-path { font: 600 15px var(--mono); color: var(--text); }
.hd-path span { color: var(--muted); }
.hd-path b { color: var(--violet); }
.hd-xp { display: grid; gap: 6px; }
.hd-xp button { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 10px; align-items: center; text-align: left; min-height: 44px; font: 14px var(--mono); padding: 6px 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); color: var(--text); cursor: pointer; animation: rise .2s var(--ease) both; }
.hd-xp button span:first-child { color: var(--muted); font-family: var(--sans); }
.hd-xp button span:nth-child(2) { word-break: break-all; }
.hd-xp button.on { background: var(--accent-soft); border-color: var(--accent); }
.hd-known { margin-top: 10px; }
`);

const COIN = "m/44'/60'/0'"; // BIP 44, coin type 60 = Ethereum, account 0
const addr = (n) => toChecksum(addressFromPub(n.publicKey));
// The default phrase of local development chains (Hardhat, Anvil). Everyone knows it.
const DEV = 'test test test test test test test test test test test junk';
const DEV_ENT = 'df9bf37e6fcdf9bf37e6fcdf9bf37e3c';
const DEV_SEED = '9dfc3c64c2f8bede1533b6a79f8570e5943e0b8fd1cf77107adf7b72cef42185d564a3aee24cab43f80e3c4538087d70fc824eabbad596a23c97b6ee8322ccc0';

// PBKDF2-HMAC-SHA512, one block, run in slices so we can draw progress
async function pbkdf2Progress(pass, salt, iters, onProgress, isAlive) {
  const P = utf8(pass);
  let u = hmacSha512(P, concat(utf8(salt), Uint8Array.of(0, 0, 0, 1)));
  const t = u.slice();
  for (let i = 1; i < iters; i++) {
    u = hmacSha512(P, u);
    for (let j = 0; j < 64; j++) t[j] ^= u[j];
    if (i % 64 === 0) { onProgress(i / iters); if (!reducedMotion()) await sleep(0); if (!isAlive()) return null; }
  }
  onProgress(1);
  return t;
}

export default function hdTree(el) {
  const { body, setFoot } = frame(el, { title: 'HD wallet explorer', sub: 'Add a passphrase, make the seed, and watch every account change', tag: 'BIP 39 · 32 · 44' });
  let alive = true, words = null;
  let strength = 16, master = null, selected = null;

  /* ---- 1. entropy → words ---- */
  const wordsBox = h('div.hd-words');
  const wlNote = h('div');
  const mnemo = h('textarea.textarea.mono', { rows: 2, spellcheck: false, 'aria-label': 'Seed phrase' });
  const mnStatus = h('div');
  const showEntropy = (ent) => {
    const r = hd.entropyToMnemonic(ent);
    const ENT = r.ENT;
    wordsBox.replaceChildren(...r.groups.map((g, i) => {
      const startBit = i * 11;
      let bitsHTML = '';
      for (let k = 0; k < 11; k++) bitsHTML += startBit + k >= ENT ? `<i>${g[k]}</i>` : g[k];
      return h('div.hd-word', { style: { animationDelay: `${i * 30}ms` } },
        h('div.wb', { html: bitsHTML }),
        h('div.ww', r.words ? r.words[i] : `#${r.indexes[i]}`, h('span', r.indexes[i])));
    }));
    if (r.words) { mnemo.value = r.words.join(' '); checkMnemonic(); }
    stale();
    note1.textContent = `${ENT} bits of entropy + ${r.CS} checksum bits = ${ENT + r.CS} bits = ${r.groups.length} groups of 11 bits. Each group picks one of 2048 words.`;
  };
  const note1 = h('p', { style: { fontSize: '14px', margin: '10px 0 0' } });
  const checkMnemonic = () => {
    if (!words) return;
    try {
      const { valid } = hd.mnemonicToEntropy(mnemo.value);
      known.hidden = mnemo.value.trim().toLowerCase().split(/\s+/).join(' ') !== DEV;
      mnStatus.replaceChildren(h(`div.status.${valid ? 'good' : 'bad'}`, icon(valid ? 'check' : 'x'), h('span', valid ? 'Valid phrase: the last word’s checksum bits match.' : 'All words exist, but the checksum is wrong.')));
      seedBtn.disabled = !valid;
    } catch (e) { mnStatus.replaceChildren(h('div.status.bad', icon('x'), h('span', e.message))); seedBtn.disabled = true; }
  };
  const known = h('div.status.bad.hd-known', icon('alert'), h('span', 'Everyone knows this phrase: it is the default of development tools. It is a preset, never a wallet: anyone can spend from its accounts.'));
  const staleNote = h('div', { style: { fontSize: '14px', color: 'var(--muted)', marginTop: '8px' } });
  const stale = () => { staleNote.textContent = master ? 'Steps 3 to 5 still show the previous seed. Make the seed to update them.' : ''; };
  mnemo.addEventListener('input', () => { checkMnemonic(); stale(); });
  const strengthSeg = seg([[16, '12 words'], [32, '24 words']], strength, (v) => { strength = Number(v); showEntropy(randomBytes(strength)); });

  /* ---- 2. words → seed ---- */
  const pass = h('input.input', { placeholder: 'optional passphrase', 'aria-label': 'Passphrase', autocomplete: 'off', on: { input: () => stale() } });
  const bar = h('i');
  const barText = h('span', { style: { fontSize: '14px', color: 'var(--muted)', fontVariantNumeric: 'tabular-nums', minWidth: '120px' } }, '');
  const seedBtn = btn('Make seed: PBKDF2 × 2048', async () => {
    seedBtn.disabled = true;
    const m = mnemo.value.trim().toLowerCase().split(/\s+/).join(' ');
    const seed = await pbkdf2Progress(m.normalize('NFKD'), ('mnemonic' + pass.value).normalize('NFKD'), 2048,
      (p) => { bar.style.width = p * 100 + '%'; barText.textContent = `round ${Math.round(p * 2048)} / 2048`; }, () => alive);
    seedBtn.disabled = false;
    if (seed) { seedInp.value = bytesToHex(seed); loadSeed(); staleNote.textContent = ''; }
  }, { cls: 'btn-primary' });

  /* ---- 3. seed → master ---- */
  const seedInp = h('input.input.mono', { spellcheck: false, value: DEV_SEED, 'aria-label': 'Seed hex' });
  const seedErr = h('div.w-error');
  const split = h('div.hd-split');
  const loadSeed = () => {
    try {
      const seed = hexToBytes(seedInp.value.trim());
      if (seed.length < 16 || seed.length > 64) throw new Error('Seed must be 16-64 bytes');
      const I = hmacSha512('Bitcoin seed', seed);
      master = hd.masterFromSeed(seed);
      split.replaceChildren(h('span.k', bytesToHex(I.subarray(0, 32))), h('span.c', bytesToHex(I.subarray(32))));
      seedErr.textContent = ''; seedInp.classList.remove('bad');
      drawTree(true);
    } catch (e) { seedErr.textContent = e.message; seedInp.classList.add('bad'); }
  };
  seedInp.addEventListener('input', () => { clearTimeout(seedInp._t); seedInp._t = setTimeout(loadSeed, 300); });

  /* ---- 4. tree ---- */
  const svg = s('svg', { viewBox: '0 0 720 300', class: 'hd-svg' });
  const detail = h('div.stack', { style: { marginTop: '14px' } });
  const xpBox = h('div.hd-xp');
  const X = [44, 160, 276, 392, 512, 640];
  const nodeAt = (path) => hd.derivePath(master, path).at(-1);
  const pos = [
    { d: 0, y: 150, label: 'm', sub: 'master', path: 'm' },
    { d: 1, y: 150, label: "44'", sub: 'purpose', path: "m/44'", hard: true },
    { d: 2, y: 150, label: "60'", sub: 'coin: ether', path: "m/44'/60'", hard: true },
    { d: 3, y: 150, label: "0'", sub: 'account', path: COIN, hard: true },
    { d: 4, y: 150, label: '0', sub: 'change', path: COIN + '/0' },
    ...[0, 1, 2, 3, 4].map((i) => ({ d: 5, y: 38 + i * 56, label: String(i), sub: `index ${i}`, path: `${COIN}/0/${i}` })),
  ];
  const drawTree = (animate) => {
    if (!master) return;
    if (!selected) selected = pos[5].path;
    svg.replaceChildren();
    const onPath = (p) => selected === p.path || selected.startsWith(p.path + '/');
    pos.forEach((p, k) => {
      if (!p.d) return;
      const par = pos[Math.min(p.d - 1, 4)];
      const x1 = X[par.d] + 42, y1 = par.y, x2 = X[p.d] - 42, y2 = p.y, mx = (x1 + x2) / 2;
      const path = s('path', { class: `hd-edge${onPath(p) ? ' on' : ''}`, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` });
      svg.append(path);
      if (animate && !reducedMotion()) {
        path.style.strokeDasharray = 400;
        path.style.animation = `hd-draw .3s ${k * 60}ms var(--ease) both`;
      }
    });
    for (const p of pos) {
      const g = s('g', { class: `hd-node${p.hard ? ' hard' : ''}${selected === p.path ? ' on' : ''}`, tabindex: 0, role: 'button', 'aria-label': p.path },
        s('rect', { x: X[p.d] - 42, y: p.y - 18, width: 84, height: 36, rx: 3 }),
        s('text', { x: X[p.d], y: p.y - 1 }, p.label),
        s('text', { class: 'sub', x: X[p.d], y: p.y + 13 }, p.sub));
      const pick = () => { selected = p.path; drawTree(false); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      if (animate && !reducedMotion()) g.style.animation = `fade .2s ${p.d * 90}ms var(--ease) both`;
      svg.append(g);
    }
    if (animate) {
      // on narrow screens, scroll the selected node into view
      const box = svg.parentElement, sel = pos.find((p) => p.path === selected);
      if (box && sel) requestAnimationFrame(() => { box.scrollLeft = (X[sel.d] / 720) * svg.clientWidth - box.clientWidth / 2; });
    }
    showDetail();
    showAccounts();
  };

  const showDetail = () => {
    const n = nodeAt(selected);
    const parts = selected.split('/');
    detail.replaceChildren(
      h('div.hd-path', ...parts.flatMap((p, i) => [i ? h('span', ' / ') : null, p.endsWith("'") ? h('b', p) : p])),
      h('div', { style: { fontSize: '14px', color: 'var(--muted)' } }, n.depth === 0 ? 'The root of the tree.' : n.index >= hd.HARD ? 'Hardened (′): can only be derived with the parent’s private key.' : 'Normal: can also be derived from the parent’s public key and chain code.'),
      h('dl.kv',
        h('dt', 'Address'), h('dd', out(addr(n), 'accent')),
        h('dt', 'Private key'), h('dd', out(bigToHex(n.key))),
        h('dt', 'Public key'), h('dd', out(bytesToHex(n.publicKey))),
        h('dt', 'Chain code'), h('dd', out(bytesToHex(n.chainCode)))),
      legend([['outline', 'var(--violet)', 'Hardened step (′)'], ['box', 'var(--accent)', 'Selected path']]));
  };

  // The account list a wallet shows: m/44'/60'/0'/0/i for i = 0, 1, 2, …
  const showAccounts = () => {
    xpBox.replaceChildren(...[0, 1, 2, 3, 4].map((i) => {
      const path = `${COIN}/0/${i}`;
      return h(`button${selected === path ? '.on' : ''}`, { type: 'button', style: { animationDelay: `${i * 50}ms` }, on: { click: () => { selected = path; drawTree(false); } } }, h('span', `Index ${i}`), h('span', addr(nodeAt(path))));
    }));
  };

  const sec = (n, title, ...kids) => h('div.hd-sec', h('h4', h('span.n', n), title), ...kids);
  const sec1 = sec(1, 'Random entropy → seed phrase',
    h('div.row', { style: { marginBottom: '10px' } }, strengthSeg, btn('New random', () => showEntropy(randomBytes(strength)), { cls: 'btn-sm' }),
      btn('Known phrase “test … junk”', () => { pass.value = ''; showEntropy(hexToBytes(DEV_ENT)); seedInp.value = DEV_SEED; loadSeed(); staleNote.textContent = ''; }, { cls: 'btn-sm', icon: 'reset' })),
    wordsBox, legend([['box', 'var(--muted)', 'Entropy bits'], ['box', 'var(--pink)', 'Checksum bits']]), note1, wlNote);
  const sec2 = sec(2, 'Seed phrase → 64-byte seed',
    h('div.field', h('label', 'Seed phrase (you can edit it)'), mnemo), mnStatus, known,
    h('div.row', { style: { marginTop: '10px' } }, h('div.grow', pass), seedBtn),
    h('div.row', { style: { marginTop: '10px' } }, h('div.hd-bar.grow', bar), barText), staleNote);
  const sec3 = sec(3, 'Seed → master key',
    h('div.field', h('label', 'Seed (hex)'), seedInp), seedErr,
    h('p', { style: { fontSize: '14px', margin: '10px 0 6px' } }, 'HMAC-SHA512(“Bitcoin seed”, seed) gives 64 bytes (Ethereum reuses Bitcoin’s standard, key text included): the left half is the master private key, the right half is the chain code.'),
    split, legend([['box', 'var(--accent)', 'Master private key'], ['box', 'var(--violet)', 'Chain code']]));
  const sec4 = sec(4, 'Derive the tree: click any node', h('div.hd-treebox', svg), detail);
  const sec5 = sec(5, 'The accounts a wallet shows',
    h('p', { style: { fontSize: '14px', margin: '0 0 8px' } }, 'One address per index at the end of the path. Wallets name them Account 1, Account 2, … and every wallet that follows this path lists the same ones for the same seed.'), xpBox);
  body.append(sec1, sec2, sec3, sec4, sec5);
  setFoot(h('span', 'Teaching code. Never type a real seed phrase into a website, including this one.'));

  const first = () => { showEntropy(hexToBytes(DEV_ENT)); staleNote.textContent = ''; };
  loadSeed();
  hd.loadWordlist().then((w) => { words = w; first(); })
    .catch(() => {
      wlNote.replaceChildren(h('div.note', h('p', 'The word list did not load, so word numbers (0-2047) are shown instead. Steps 3 to 5 use the seed of the known phrase.')));
      seedBtn.disabled = true; mnemo.disabled = true; mnemo.placeholder = 'Needs the BIP 39 word list';
      first();
    });
  return () => { alive = false; };
}
