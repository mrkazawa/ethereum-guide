// EIP-55 checker: every character of an address next to the hash digit that decides its case.
import { h, frame, css, btn, out, setOut, icon, legend, debounce } from '../ui/dom.js?v=99d03820';
import { bytesToHex, utf8 } from '../lib/bytes.js?v=99d03820';
import { keccak256 } from '../lib/keccak.js?v=99d03820';
import { toChecksum, checksumState } from '../lib/eth.js?v=99d03820';

css('checksum-lab', `
.ck-bar { display: flex; gap: 8px; flex-wrap: wrap; margin: 10px 0 14px; }
.ck-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); gap: 4px; margin-top: 12px; }
.ck-c { display: grid; justify-items: center; padding: 4px 0 3px; border-radius: var(--r); border: 1px solid var(--border); background: var(--bg); font-family: var(--mono); line-height: 1.3; }
.ck-c b { font-size: 17px; font-weight: 700; color: var(--text); }
.ck-c span { font-size: 14px; color: var(--muted); }
.ck-c.up { background: var(--accent-soft); border-color: var(--accent); }
.ck-c.up span { color: var(--accent); font-weight: 700; }
.ck-c.num b { color: var(--muted); font-weight: 400; }
.ck-c.no { background: var(--bad-soft); border-color: var(--bad); }
.ck-c.no b { color: var(--bad); }
.ck-rows { font-size: 14px; color: var(--muted); margin-top: 12px; }
.ck-why { margin-top: 12px; font-size: 14px; color: var(--text-2); min-height: 3em; }
.ck-why code { font: 14px var(--mono); color: var(--text); }
.ck-neutral { color: var(--text-2); background: var(--surface-2); }
`);

const KEY1 = '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf';
const HEX = '0123456789abcdef';

export default function checksumLab(el, opts = {}) {
  const { body } = frame(el, { title: 'Checksum checker', sub: 'Change one character and see which capitals no longer fit' });
  const start = opts.address || KEY1;
  const inp = h('input.input.mono', { spellcheck: false, autocomplete: 'off', autocapitalize: 'off', value: start, 'aria-label': 'Address' });
  const state = h('div');
  const grid = h('div.ck-grid');
  const why = h('div.ck-why');
  const fixed = out('', 'accent');
  const fixedWrap = h('div.field', { style: { marginTop: '12px' } }, h('label', 'Checksum form of these 40 characters'), fixed);

  const say = (cls, ic, text) => state.replaceChildren(h(`div.status.${cls}`, icon(ic), h('span', text)));

  const render = () => {
    const raw = inp.value.trim();
    const a = raw.replace(/^0x/i, '');
    if (!/^[0-9a-fA-F]{40}$/.test(a)) {
      inp.classList.add('bad');
      const n = a.length;
      say('bad', 'x', /[^0-9a-fA-F]/.test(a) ? 'An address uses only 0-9 and a-f. Remove the other characters.' : `An address is 40 hex characters. This has ${n}: ${n < 40 ? `add ${40 - n}` : `remove ${n - 40}`}.`);
      grid.replaceChildren(); why.textContent = ''; fixedWrap.hidden = true;
      return;
    }
    inp.classList.remove('bad');
    const hash = bytesToHex(keccak256(utf8(a.toLowerCase())));
    const want = toChecksum(a).slice(2);
    let letters = 0, wrong = 0;
    grid.replaceChildren(...[...a].map((c, i) => {
      const isNum = c >= '0' && c <= '9', up = parseInt(hash[i], 16) >= 8, no = c !== want[i];
      if (!isNum) letters++;
      if (no) wrong++;
      const cell = h(`div.ck-c${isNum ? '.num' : up ? '.up' : ''}${no ? '.no' : ''}`, { tabindex: 0, title: `Character ${i + 1}` }, h('b', c), h('span', hash[i]));
      const tell = () => why.replaceChildren(`Character ${i + 1} is `, h('code', c), ', hash digit ', h('code', hash[i]), isNum ? ': a digit has no upper case, so it carries no check.' : `: ${hash[i]} is ${up ? '8 or more, so the letter must be upper case' : 'below 8, so the letter must be lower case'}${no ? ', but it is not.' : '.'}`);
      cell.addEventListener('mouseenter', tell); cell.addEventListener('focus', tell); cell.addEventListener('click', tell);
      return cell;
    }));
    const st = checksumState('0x' + a);
    if (st === 'ok') say('good', 'check', `Checksum passes: all ${letters} letters have the case the hash asks for.`);
    else if (st === 'none') state.replaceChildren(h('div.status.ck-neutral', icon('info'), h('span', letters ? 'All one case: no checksum to check. Any typo would go unnoticed.' : 'No letters at all, so there is nothing to check.')));
    else say('bad', 'x', `Checksum fails: ${wrong} of ${letters} letters have the wrong case. A wallet rejects this address.`);
    why.textContent = 'Top: the address. Bottom: the hash digit in the same position. Point at a character to see its rule.';
    fixedWrap.hidden = false;
    setOut(fixed, '0x' + want);
  };

  const typo = () => {
    const a = inp.value.trim().replace(/^0x/i, '');
    if (!/^[0-9a-fA-F]{40}$/.test(a)) return;
    const i = (Math.random() * 40) | 0;
    let c;
    do { c = HEX[(Math.random() * 16) | 0]; } while (c === a[i].toLowerCase());
    if (a[i] !== a[i].toLowerCase()) c = c.toUpperCase();
    inp.value = '0x' + a.slice(0, i) + c + a.slice(i + 1);
    render();
  };

  inp.addEventListener('input', debounce(render, 60));
  body.append(
    h('div.field', h('label', 'Address'), inp),
    h('div.ck-bar',
      btn('Change one character', typo, { cls: 'btn-primary' }),
      btn('Make lower case', () => { inp.value = inp.value.trim().toLowerCase(); render(); }),
      btn('Address of key 1', () => { inp.value = start; render(); }, { icon: 'reset' })),
    state, grid,
    legend([['box', 'var(--accent)', 'Hash digit 8 or more: upper case'], ['outline', 'var(--muted)', 'Hash digit below 8: lower case'], ['box', 'var(--bad)', 'Wrong case']]),
    why, fixedWrap);
  render();
}
