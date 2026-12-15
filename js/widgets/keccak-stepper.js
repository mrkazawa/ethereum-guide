// Keccak-256 step by step: pad the message, absorb each block into the 5×5 state,
// run 24 rounds of θ, ρ+π, χ, ι, then squeeze the first 32 bytes.
// Every state comes from the tested library (lib/keccak.js) through its trace hooks.
import { h, frame, css, btn, legend, out, setOut, status, debounce } from '../ui/dom.js?v=99d03820';
import { keccak256, keccakPad, stateBytes, RC, RATE } from '../lib/keccak.js?v=99d03820';
import { utf8, bytesToHex } from '../lib/bytes.js?v=99d03820';

css('keccak-stepper', `
.ks-block { font: 14px/1.9 var(--mono); word-break: break-all; padding: 8px 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); max-height: 132px; overflow-y: auto; }
.ks-block span { padding: 2px 0; }
.ks-block .m { color: var(--f-data); background: color-mix(in srgb, var(--f-data) 12%, transparent); }
.ks-block .p { color: var(--bg); background: var(--f-sig); font-weight: 600; }
.ks-block .z { color: var(--muted); }
.ks-block .off { opacity: .45; }
.ks-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 14px 0 8px; }
.ks-bar .btn { min-height: 44px; }
.ks-range { width: 100%; margin: 4px 0 10px; accent-color: var(--accent-fill); min-height: 24px; }
.ks-where { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 14px; color: var(--text-2); }
.ks-where b { font-family: var(--mono); color: var(--text); }
.ks-flow { display: flex; flex-wrap: wrap; gap: 4px; margin-left: auto; }
.ks-flow span { font: 14px/1 var(--sans); padding: 5px 8px; border-radius: var(--r); border: 1px solid var(--border); color: var(--muted); }
.ks-flow span.on { background: var(--accent-fill); border-color: var(--accent-fill); color: var(--accent-ink); font-weight: 600; }
.ks-say { font-size: 15px; color: var(--text); margin: 8px 0 12px; min-height: 48px; }
.ks-say code { font: 14px var(--mono); }
.ks-scroll { overflow-x: auto; padding-bottom: 4px; }
.ks-grid { display: grid; grid-template-columns: repeat(5, minmax(84px, 1fr)); gap: 5px; min-width: 448px; }
.ks-lane { font: 14px/1.35 var(--mono); text-align: center; padding: 5px 2px; border-radius: var(--r); border: 1px solid var(--border); background: var(--surface); color: var(--text-2); transition: background-color .2s var(--ease), border-color .2s var(--ease); }
.ks-lane.cap { background: var(--surface-2); border-style: dashed; border-color: var(--border-2); }
.ks-lane.zero { color: var(--muted); }
.ks-lane.chg { background: var(--accent-soft); border-color: var(--accent); border-style: solid; color: var(--text); }
.ks-lane.dig { background: var(--accent-fill); border-color: var(--accent-fill); border-style: solid; color: var(--accent-ink); font-weight: 600; }
.ks-sw { box-sizing: border-box; width: 16px; height: 14px; border-radius: 2px; border: 1px solid var(--border-2); }
.ks-sec { margin-top: 14px; }
.ks-sec > .label { display: block; margin-bottom: 6px; }
`);

const STEPS = {
  start: ['start', 'The state starts as 1,600 zero bits: 25 lanes of 8 bytes each.'],
  absorb: ['absorb', 'Absorb: the 136-byte block is XORed into the first 17 lanes. The last 8 lanes (the capacity) are never touched directly.'],
  theta: ['θ', 'θ (theta) mixes columns: every lane is XORed with a summary of two neighboring columns, so each bit spreads to others.'],
  'rho-pi': ['ρ+π', 'ρ+π (rho, pi) rotate each lane’s bits by a fixed amount and move the lane to a new position. Lane 0,0 stays in place.'],
  chi: ['χ', 'χ (chi) is the only non-linear step: each lane is XORed with (NOT the next lane in its row) AND (the one after that).'],
  iota: ['ι', 'ι (iota) XORs a round constant into lane 0,0 only. Each round has a different constant, which breaks the symmetry.'],
  squeeze: ['squeeze', 'Squeeze: the first 4 lanes, 32 bytes, are the digest. The rest of the state is thrown away.'],
};
const FLOW = ['absorb', 'theta', 'rho-pi', 'chi', 'iota', 'squeeze'];
const sw = (label, style) => h('span.lg', h('i.ks-sw', { style, 'aria-hidden': 'true' }), label);
const laneHex = (bytes, i) => bytesToHex(bytes.subarray(i * 8, i * 8 + 8));

export default function keccakStepper(el, opts = {}) {
  const { body } = frame(el, { title: 'Keccak-256, step by step', sub: 'Press Step and watch the lanes change' });
  const startMsg = opts.message ?? 'abc';
  const msgIn = h('input.input', { value: startMsg, maxlength: 300, spellcheck: false, 'aria-label': 'Message' });
  const meta = h('div.label');
  const block = h('div.ks-block');
  const where = h('div.ks-where', { 'aria-live': 'polite' });
  const flow = h('div.ks-flow', FLOW.map((k) => h('span', { 'data-k': k }, STEPS[k][0])));
  const say = h('div.ks-say');
  const grid = h('div.ks-grid', Array.from({ length: 25 }, (_, i) => h(`div.ks-lane${i >= RATE / 8 ? '.cap' : ''}`, { title: `lane x=${i % 5}, y=${(i / 5) | 0}` })));
  const range = h('input.ks-range', { type: 'range', min: 0, max: 1, step: 1, value: 0, 'aria-label': 'Position in the computation' });
  const digest = out('');
  const verdict = h('div', { style: { marginTop: '8px' } });

  let frames = [], padded = new Uint8Array(RATE), msgLen = 0, pos = 0, want = '';

  const build = () => {
    const msg = utf8(msgIn.value);
    msgLen = msg.length;
    padded = keccakPad(msg);
    frames = [{ kind: 'start', blk: 0, round: -1, bytes: new Uint8Array(200) }];
    const digestBytes = keccak256(msg, {
      absorb: (blk, A) => frames.push({ kind: 'absorb', blk, round: -1, bytes: stateBytes(A) }),
      step: (blk, round, name, A) => frames.push({ kind: name, blk, round, bytes: stateBytes(A) }),
    });
    const last = frames[frames.length - 1];
    frames.push({ kind: 'squeeze', blk: last.blk, round: 23, bytes: last.bytes });
    want = bytesToHex(digestBytes);
    range.max = frames.length - 1;
    const blocks = padded.length / RATE, pad = padded.length - msgLen;
    meta.textContent = `${msgLen} message byte${msgLen === 1 ? '' : 's'} + ${pad} padding byte${pad === 1 ? '' : 's'} = ${padded.length} bytes = ${blocks} block${blocks > 1 ? 's' : ''} of 136`;
    go(0);
  };

  const paintBlock = (cur) => {
    const kids = [];
    for (let i = 0; i < padded.length; i++) {
      const cls = i < msgLen ? 'm' : (i === msgLen || i === padded.length - 1) ? 'p' : 'z';
      const off = padded.length > RATE && ((i / RATE) | 0) !== cur ? '.off' : '';
      kids.push(h(`span.${cls}${off}`, padded[i].toString(16).padStart(2, '0')), i % RATE === RATE - 1 ? h('br') : ' ');
    }
    block.replaceChildren(...kids);
  };

  let shownBlk = -1;
  const go = (n) => {
    pos = Math.max(0, Math.min(frames.length - 1, n));
    const f = frames[pos], prev = frames[pos - 1];
    const end = f.kind === 'squeeze';
    if (f.blk !== shownBlk || pos === 0) { paintBlock(f.blk); shownBlk = f.blk; }
    [...grid.children].forEach((c, i) => {
      const hx = laneHex(f.bytes, i);
      c.replaceChildren(hx.slice(0, 8), h('br'), hx.slice(8));
      c.classList.toggle('zero', /^0+$/.test(hx));
      c.classList.toggle('chg', !end && !!prev && hx !== laneHex(prev.bytes, i));
      c.classList.toggle('dig', end && i < 4);
    });
    const blocks = padded.length / RATE;
    where.replaceChildren(
      h('span', 'Block ', h('b', f.blk + 1), ` of ${blocks}`), '·',
      h('span', 'Round ', h('b', f.round < 0 ? '–' : f.round + 1), ' of 24'), flow);
    for (const s of flow.children) s.classList.toggle('on', s.dataset.k === f.kind);
    const changed = prev ? [...grid.children].filter((c) => c.classList.contains('chg')).length : 0;
    say.replaceChildren(STEPS[f.kind][1],
      f.kind === 'iota' ? h('span', ' Constant for round ', f.round + 1, ': ', h('code', bytesToHex(stateBytes([RC[f.round]]).subarray(0, 8))), '.') : '',
      prev && !end ? ` ${changed} of 25 lanes changed.` : '');
    range.value = pos;
    back.disabled = pos === 0;
    for (const b of [stepB, roundB, endB]) b.disabled = end;
    if (end) {
      const got = bytesToHex(f.bytes.subarray(0, 32));
      setOut(digest, '0x' + got, true);
      verdict.replaceChildren(status(got === want, got === want ? 'Equal to keccak256(message) from the library.' : 'Mismatch with the library.'));
    } else {
      setOut(digest, 'Step to the end to read the digest from the first 4 lanes.');
      verdict.replaceChildren();
    }
    digest.style.color = end ? '' : 'var(--muted)';
  };

  const back = btn('Back', () => go(pos - 1), { icon: 'back' });
  const stepB = btn('Step', () => go(pos + 1), { cls: 'btn-primary', icon: 'step' });
  const roundB = btn('Next round', () => {
    // run on to the end of the current (or next) round: its ι step
    let n = pos + 1;
    while (n < frames.length - 1 && frames[n].kind !== 'iota') n++;
    go(n);
  });
  const endB = btn('Jump to the end', () => go(frames.length - 1));
  const resetB = btn('Reset', () => { msgIn.value = startMsg; build(); }, { cls: 'btn-ghost', icon: 'reset' });
  range.addEventListener('input', () => go(Number(range.value)));
  msgIn.addEventListener('input', debounce(build, 120));

  body.append(
    h('div.field', h('label', 'Message (text)'), msgIn),
    h('div.ks-sec', meta, block,
      legend([['box', 'var(--f-data)', 'message'], ['box', 'var(--f-sig)', 'padding marks: 01 first, 80 last'], ['box', 'var(--muted)', 'zero bytes']])),
    h('div.ks-bar', back, stepB, roundB, endB, resetB),
    range, where, say,
    h('div.ks-scroll', grid),
    h('div.legend',
      sw('changed in this step', { background: 'var(--accent-soft)', borderColor: 'var(--accent)' }),
      sw('rate: 17 lanes that take input', { background: 'var(--surface)', borderColor: 'var(--border)' }),
      sw('capacity: 8 lanes', { background: 'var(--surface-2)', borderStyle: 'dashed' }),
      sw('digest', { background: 'var(--accent-fill)', borderColor: 'var(--accent-fill)' })),
    h('div.ks-sec', h('span.label', 'Digest'), digest, verdict),
  );
  build();
}
