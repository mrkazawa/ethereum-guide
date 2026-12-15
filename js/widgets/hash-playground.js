// Hash playground: Keccak-256 (Ethereum), SHA3-256 and SHA-256 of text or hex,
// plus an avalanche mode comparing two inputs bit by bit.
import { h, frame, css, seg, btn, legend, scramble, debounce } from '../ui/dom.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import { sha3_256 } from '../lib/sha3.js?v=99d03820';
import { sha256 } from '../lib/hash.js?v=99d03820';
import { utf8, hexToBytes, bytesToHex, bytesToBin } from '../lib/bytes.js?v=99d03820';

css('hash-playground', `
.hp-top { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.hp-io { display: grid; gap: 10px; }
.hp-arrow { display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 14px; font-weight: 500; }
.hp-arrow::before, .hp-arrow::after { content: ''; flex: 1; height: 1px; background: var(--border); }
.hp-arrow span { padding: 3px 9px; border-radius: var(--r); border: 1px solid var(--border-2); background: var(--surface); color: var(--text-2); }
.hp-digest { font: 600 15px/1.6 var(--mono); color: var(--accent); word-break: break-all; padding: 12px 14px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border-2); min-height: 74px; }
.hp-meta { display: flex; gap: 6px 14px; flex-wrap: wrap; font-size: 14px; color: var(--muted); margin-top: 6px; }
.hp-meta b { color: var(--text); font-family: var(--mono); }
.hp-av { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .hp-av { grid-template-columns: 1fr; } }
.hp-av .hp-digest { font-size: 14px; }
.hp-av .hp-digest .same { color: var(--good); background: var(--good-soft); border-radius: 2px; }
.hp-score { display: flex; align-items: center; gap: 16px; margin: 16px 0 10px; flex-wrap: wrap; }
.hp-score .big { font: 600 1.8rem/1 var(--sans); color: var(--text); font-variant-numeric: tabular-nums; }
.hp-score .bar { flex: 1; min-width: 160px; height: 8px; border-radius: 2px; background: var(--surface-3); position: relative; overflow: hidden; }
.hp-score .bar i { position: absolute; inset: 0 auto 0 0; background: var(--accent-fill); transition: width .25s var(--ease); }
.hp-score .bar::after { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: var(--text); }
.hp-score .txt { font-size: 14px; color: var(--muted); max-width: 260px; }
.hp-bits { margin-top: 4px; gap: 3px; }
.hp-foot { display: flex; justify-content: flex-end; margin-top: 12px; }
`);

const ALGOS = {
  keccak256: { name: 'Keccak-256', fn: keccak256, note: 'Ethereum’s hash' },
  sha3: { name: 'SHA3-256', fn: sha3_256, note: 'the NIST standard: one padding byte differs from Keccak-256' },
  sha256: { name: 'SHA-256', fn: sha256, note: 'a different design, used by Bitcoin' },
};
const BITS = 256;

export default function hashPlayground(el, opts = {}) {
  const { body } = frame(el, { title: 'Hash playground', sub: 'Change one letter and watch the digest change' });
  const init = { mode: opts.mode || 'single', algo: ALGOS[opts.algo] ? opts.algo : 'keccak256', input: opts.input ?? 'Hello, Ethereum!', a: opts.a ?? 'Ethereum', b: opts.b ?? 'ethereum' };
  let { mode, algo } = init, fmt = 'text';

  const modeSeg = seg([['single', 'Hash'], ['avalanche', 'Avalanche']], mode, (v) => { mode = v; render(); });
  const algoSeg = seg(Object.entries(ALGOS).map(([k, a]) => [k, a.name]), algo, (v) => { algo = v; update(true); });
  const fmtSeg = seg([['text', 'Text'], ['hex', 'Hex']], fmt, (v) => { fmt = v; update(true); });
  const content = h('div');
  body.append(h('div.hp-top', modeSeg, h('div.row.tight', fmtSeg, algoSeg)), content);

  const parse = (s) => {
    if (fmt === 'text') return utf8(s);
    s = s.replace(/\s+/g, '').replace(/^0x/i, '');
    if (!/^([0-9a-f]{2})*$/i.test(s)) throw new Error('Hex mode needs pairs of 0-9 and a-f. Switch to Text to hash these characters.');
    return hexToBytes(s);
  };

  const inA = h('textarea.textarea', { rows: 2, spellcheck: false, 'aria-label': 'Input' });
  const digest = h('div.hp-digest', { 'aria-live': 'polite' });
  const metaA = h('div.hp-meta');
  const av1 = h('input.input', { spellcheck: false, 'aria-label': 'Input A' });
  const av2 = h('input.input', { spellcheck: false, 'aria-label': 'Input B' });
  const d1 = h('div.hp-digest'), d2 = h('div.hp-digest');
  const big = h('div.big'), barFill = h('i'), scoreTxt = h('div.txt');
  const grid = h('div.bits.hp-bits', Array.from({ length: BITS }, () => h('i')));
  const reset = () => { inA.value = init.input; av1.value = init.a; av2.value = init.b; fmt = 'text'; fmtSeg.set(fmt); algo = init.algo; algoSeg.set(algo); update(true); };
  const foot = h('div.hp-foot', btn('Reset', reset, { cls: 'btn-sm', icon: 'reset' }));

  const render = () => {
    if (mode === 'single') content.replaceChildren(h('div.hp-io', inA, h('div.hp-arrow', h('span', 'hash function')), digest, metaA), foot);
    else content.replaceChildren(
      h('div.hp-av', h('div.stack', h('label.label', 'Input A'), av1, d1), h('div.stack', h('label.label', 'Input B'), av2, d2)),
      h('div.hp-score', big, h('div.bar', barFill), scoreTxt), grid,
      legend([['box', 'var(--accent-fill)', 'bit differs'], ['box', 'var(--text-2)', '1 in both'], ['box', 'var(--surface-3)', '0 in both'], ['box', 'var(--good)', 'hex digit equal by chance']]),
      foot);
    update(true);
  };

  let last = '';
  const update = (anim) => {
    const A = ALGOS[algo];
    const ins = mode === 'single' ? [inA] : [av1, av2];
    try {
      if (mode === 'single') {
        const bytes = parse(inA.value);
        const hx = bytesToHex(A.fn(bytes));
        if (hx !== last) { anim ? scramble(digest, hx, { dur: 450 }) : (digest.textContent = hx); last = hx; }
        metaA.replaceChildren(h('span', 'Input: ', h('b', bytes.length), bytes.length === 1 ? ' byte' : ' bytes'), h('span', 'Output: ', h('b', 32), ' bytes = ', h('b', BITS), ' bits'), h('span', `${A.name}: ${A.note}`));
      } else {
        const h1 = A.fn(parse(av1.value)), h2 = A.fn(parse(av2.value));
        const x1 = bytesToHex(h1), x2 = bytesToHex(h2);
        const mark = (box, a, b) => box.replaceChildren(...[...a].map((c, i) => (c === b[i] ? h('span.same', c) : c)));
        mark(d1, x1, x2); mark(d2, x2, x1);
        const s1 = bytesToBin(h1), s2 = bytesToBin(h2);
        let diff = 0;
        [...grid.children].forEach((c, i) => {
          const d = s1[i] !== s2[i];
          if (d) diff++;
          c.className = d ? 'diff' : s1[i] === '1' ? 'on' : '';
        });
        big.textContent = `${diff}/${BITS}`;
        barFill.style.width = `${(diff / BITS) * 100}%`;
        scoreTxt.textContent = x1 === x2 ? 'Identical inputs give identical hashes.' : `${Math.round((diff / BITS) * 100)}% of the bits flipped. For any change, expect about half (the line marks 50%).`;
      }
      ins.forEach((i) => i.classList.remove('bad'));
    } catch (e) {
      ins.forEach((i) => i.classList.add('bad'));
      if (mode === 'single') { digest.textContent = e.message; metaA.replaceChildren(); last = ''; }
      else { big.textContent = '–'; scoreTxt.textContent = e.message; }
    }
  };
  const deb = debounce(() => update(false), 60);
  [inA, av1, av2].forEach((i) => i.addEventListener('input', deb));
  inA.value = init.input; av1.value = init.a; av2.value = init.b;
  render();
}
