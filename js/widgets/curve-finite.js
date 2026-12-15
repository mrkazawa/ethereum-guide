// y² = x³ + 7 (mod p) on a small prime. Points become a scatter. k·G hops around
// unpredictably: easy to compute forward, hard to undo. Includes a guess-k challenge.
import { h, s, frame, css, seg, btn, legend, reducedMotion } from '../ui/dom.js?v=99d03820';

css('curve-finite', `
.cf-wrap { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 16px; align-items: start; }
@media (max-width: 760px) { .cf-wrap { grid-template-columns: 1fr; } }
.cf-svg { width: 100%; height: auto; background: var(--bg-2); border: 1px solid var(--border); border-radius: var(--r-lg); }
.cf-grid { stroke: var(--border); stroke-width: .5; }
.cf-pt { fill: var(--border-2); transition: fill .2s var(--ease); cursor: pointer; }
.cf-pt:hover { fill: var(--text-2); }
.cf-pt.seen { fill: color-mix(in srgb, var(--accent-fill) 45%, var(--border-2)); }
.cf-pt.g { fill: var(--info); }
.cf-pt.cur { fill: var(--accent-fill); }
.cf-pt.target { fill: var(--bad); }
.cf-hop { fill: none; stroke: var(--accent); stroke-width: 1.2; opacity: .5; }
.cf-ring { fill: none; stroke: var(--accent); stroke-width: 1.5; }
.cf-tag { font: 600 14px var(--sans); fill: var(--text); paint-order: stroke; stroke: var(--bg-2); stroke-width: 4px; pointer-events: none; }
.cf-ax { font: 13px var(--mono); fill: var(--muted); } /* svg-scaled */
.cf-side { display: grid; gap: 0; }
.cf-box { padding: 12px 0; border-top: 1px solid var(--border); font-size: 14px; color: var(--text-2); } /* divider */
.cf-box:first-child { border-top: 0; padding-top: 0; }
.cf-box h5 { margin: 0 0 8px; font-size: 14px; font-weight: 600; color: var(--muted); }
.cf-big { font: 600 20px/1.2 var(--mono); color: var(--accent); }
.cf-hist { font: 14px/1.6 var(--mono); color: var(--muted); max-height: 110px; overflow-y: auto; }
.cf-hist b { color: var(--text-2); font-weight: 500; }
.cf-msg { font-size: 14px; min-height: 2.6em; }
`);

const p = 97;
const mod = (a, m = p) => ((a % m) + m) % m;
const inv = (a) => { let r = 1, b = mod(a), e = p - 2; while (e) { if (e & 1) r = (r * b) % p; b = (b * b) % p; e >>= 1; } return r; };
const add = (A, B) => {
  if (!A) return B; if (!B) return A;
  if (A.x === B.x && mod(A.y + B.y) === 0) return null;
  const m = A.x === B.x ? mod(3 * A.x * A.x * inv(2 * A.y)) : mod((B.y - A.y) * inv(B.x - A.x));
  const x = mod(m * m - A.x - B.x);
  return { x, y: mod(m * (A.x - x) - A.y) };
};

// enumerate the curve and pick a generator with the largest order
const POINTS = [];
for (let x = 0; x < p; x++) for (let y = 0; y < p; y++) if (mod(y * y - x * x * x - 7) === 0) POINTS.push({ x, y });
const orderOf = (G) => { let k = 1, Pt = G; while (Pt) { Pt = add(Pt, G); k++; } return k; };
let G = POINTS[0], N = 0;
for (const pt of POINTS) { const o = orderOf(pt); if (o > N) { N = o; G = pt; } }
const MULT = [null]; // MULT[k] = k·G
for (let k = 1, Pt = G; k < N; k++, Pt = add(Pt, G)) MULT[k] = Pt;
const key = (pt) => `${pt.x},${pt.y}`;
const KOF = new Map(MULT.slice(1).map((pt, k) => [key(pt), k + 1]));

export default function curveFinite(el) {
  const { body } = frame(el, { title: `y² = x³ + 7 (mod ${p})`, sub: 'Pick k and watch k·G hop around', tag: 'Finite field' });
  const S = 400, pad = 26, u = (S - pad - 6) / (p - 1);
  const X = (x) => pad + x * u, Y = (y) => S - pad - y * u;
  const svg = s('svg', { viewBox: `0 0 ${S} ${S}`, class: 'cf-svg' });
  for (let v = 0; v < p; v += 16) {
    svg.append(s('line', { class: 'cf-grid', x1: X(v), y1: Y(0), x2: X(v), y2: Y(p - 1) }), s('line', { class: 'cf-grid', x1: X(0), y1: Y(v), x2: X(p - 1), y2: Y(v) }),
      s('text', { class: 'cf-ax', x: X(v), y: S - 8, 'text-anchor': 'middle' }, v), s('text', { class: 'cf-ax', x: 4, y: Y(v) + 3 }, v));
  }
  const hops = s('g'), dots = s('g'), over = s('g');
  svg.append(hops, dots, over);
  const dotEl = new Map();
  for (const pt of POINTS) {
    const c = s('circle', { class: "cf-pt", cx: X(pt.x), cy: Y(pt.y), r: 4.2 }, s('title', {}, `(${pt.x}, ${pt.y})`));
    c.addEventListener('click', () => info(pt));
    dotEl.set(key(pt), c); dots.append(c);
  }
  dotEl.get(key(G)).classList.add('g');
  const ring = s('circle', { class: 'cf-ring', r: 9, cx: X(G.x), cy: Y(G.y) });
  const tag = s('text', { class: 'cf-tag' });
  over.append(ring, tag);
  const gTag = s('text', { class: 'cf-tag', x: X(G.x) + 8, y: Y(G.y) - 8 }, 'G');
  over.append(gTag);

  // side panel
  const kIn = h('input.input', { type: 'number', min: 1, max: N - 1, value: 7, style: { width: '90px' }, 'aria-label': 'k' });
  const big = h('div.cf-big');
  const hist = h('div.cf-hist');
  const msg = h('div.cf-msg');
  let mode = 'compute';
  const modeSeg = seg([['compute', 'Compute k·G'], ['guess', 'Find k']], mode, (v) => { mode = v; renderSide(); });
  const side = h('div.cf-side');
  body.append(h('div.row', { style: { marginBottom: '12px' } }, modeSeg), h('div.cf-wrap', h('div', svg, legend([['dot', 'var(--info)', 'G'], ['dot', 'var(--accent-fill)', 'k·G'], ['dot', 'color-mix(in srgb, var(--accent-fill) 45%, var(--border-2))', 'visited'], ['dot', 'var(--bad)', 'target Q']])), side));

  let running = null;
  const stop = () => { if (running) { clearTimeout(running); running = null; } };
  const reset = () => { stop(); hops.replaceChildren(); for (const c of dotEl.values()) c.classList.remove('seen', 'cur', 'target'); };
  const moveRing = (pt, label) => {
    ring.setAttribute('cx', X(pt.x)); ring.setAttribute('cy', Y(pt.y));
    tag.setAttribute('x', X(pt.x) + 9); tag.setAttribute('y', Y(pt.y) + 16); tag.textContent = label;
  };
  const hop = (a, b) => {
    const x1 = X(a.x), y1 = Y(a.y), x2 = X(b.x), y2 = Y(b.y);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
    const path = s('path', { class: 'cf-hop', d: `M${x1},${y1} Q${mx - dy * 0.2},${my + dx * 0.2} ${x2},${y2}` });
    hops.append(path);
    if (!reducedMotion()) {
      const len = path.getTotalLength();
      path.animate([{ strokeDasharray: len, strokeDashoffset: len }, { strokeDasharray: len, strokeDashoffset: 0 }], { duration: 260, easing: 'ease-out' });
    }
  };

  const walk = (k, onDone) => {
    reset();
    const lines = [];
    let i = 1;
    const step = () => {
      const pt = MULT[i];
      if (i > 1) hop(MULT[i - 1], pt);
      dotEl.get(key(pt)).classList.add('seen');
      moveRing(pt, `${i}G`);
      lines.unshift(`<b>${i}G</b> = (${pt.x}, ${pt.y})`);
      hist.innerHTML = lines.slice(0, 40).join('<br>');
      big.textContent = `${i}·G = (${pt.x}, ${pt.y})`;
      if (i >= k) { dotEl.get(key(pt)).classList.add('cur'); running = null; onDone?.(); return; }
      i++;
      running = setTimeout(step, reducedMotion() ? 0 : Math.max(60, 420 - k * 6));
    };
    step();
  };

  const info = (pt) => {
    if (mode === 'guess') return;
    const k = KOF.get(key(pt));
    msg.innerHTML = k ? `(${pt.x}, ${pt.y}) = <b>${k}·G</b>. Finding that k took a lookup table of all ${N - 1} multiples, which only works because this curve is tiny.` : `(${pt.x}, ${pt.y}) is not a multiple of this G.`;
  };

  let secret = 0, tries = 0;
  const renderSide = () => {
    reset();
    if (mode === 'compute') {
      side.replaceChildren(
        h('div.cf-box', h('h5', 'Private key k'), h('div.row', kIn, btn('Go', () => go(), { cls: 'btn-primary btn-sm' }), btn('Random k', () => { kIn.value = 2 + Math.floor(Math.random() * (N - 3)); go(); }, { cls: 'btn-sm' })),
          h('div', { style: { marginTop: '10px' } }, big)),
        h('div.cf-box', h('h5', 'Hops'), hist),
        h('div.cf-box', msg));
      msg.innerHTML = `G = (${G.x}, ${G.y}) generates <b>${N}</b> points (including “infinity”), so k runs from 1 to ${N - 1}. Each hop adds G once. Watch how random the path looks.`;
      big.textContent = '';
      hist.textContent = '';
      moveRing(G, 'G');
    } else {
      secret = 2 + Math.floor(Math.random() * (N - 3));
      tries = 0;
      const T = MULT[secret];
      dotEl.get(key(T)).classList.add('target');
      moveRing(T, 'Q = k·G');
      const guess = h('input.input', { type: 'number', min: 1, max: N - 1, placeholder: 'k = ?', style: { width: '90px' }, 'aria-label': 'Guess k' });
      const check = () => {
        const g = Number(guess.value);
        if (!(g >= 1 && g < N)) return;
        tries++;
        const pt = MULT[g];
        dotEl.get(key(pt)).classList.add('seen');
        if (g === secret) {
          msg.innerHTML = `<b style="color:var(--good)">Found it in ${tries} ${tries > 1 ? 'tries' : 'try'}!</b> k = ${secret}. With only ${N - 1} options you can just try them all. The real curve, secp256k1, has about 1.16 × 10<sup>77</sup>.`;

        } else {
          msg.innerHTML = `${g}·G = (${pt.x}, ${pt.y}). Not Q. <span style="color:var(--muted)">Tries: ${tries}. Notice: being “close” to k gives no hint where the point lands.</span>`;
          guess.classList.remove('shake'); void guess.offsetWidth; guess.classList.add('shake');
        }
      };
      guess.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
      side.replaceChildren(
        h('div.cf-box', h('h5', 'The challenge'), `Someone picked a secret k and published Q = k·G (red, at (${T.x}, ${T.y})). Find k.`),
        h('div.cf-box', h('div.row', guess, btn('Check', check, { cls: 'btn-primary btn-sm' }), btn('New secret', () => renderSide(), { cls: 'btn-sm btn-ghost' }))),
        h('div.cf-box', msg));
      msg.textContent = 'There is no formula to “divide” Q by G. You have to try values of k.';
    }
  };
  const go = () => {
    const k = Math.max(1, Math.min(N - 1, Math.floor(Number(kIn.value) || 1)));
    kIn.value = k;
    walk(k, () => { msg.innerHTML = `Done: <b>${k}·G = (${MULT[k].x}, ${MULT[k].y})</b>. That point is the public key for private key ${k}. Going forward is easy; going back means trying every k.`; });
  };
  renderSide();
  return stop;
}
