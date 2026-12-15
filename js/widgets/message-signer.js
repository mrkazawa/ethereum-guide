// Message signer: personal_sign (prefixed text) and EIP-712 typed data (a token permit), with a toy key.
import { h, frame, css, btn, seg, out, setOut, icon, legend, debounce } from '../ui/dom.js?v=99d03820';
import { hexView } from '../ui/hexview.js?v=99d03820';
import { bytesToHex, utf8 } from '../lib/bytes.js?v=99d03820';
import { personalHash, signHash, sigToBytes, recoverAddress, addressFromPriv, toChecksum, isAddress } from '../lib/eth.js?v=99d03820';
import * as T from '../lib/eip712.js?v=99d03820';

css('message-signer', `
.ms-top { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.ms-who { font-size: 14px; color: var(--muted); margin: 0 0 12px; }
.ms-who code { font: 14px var(--mono); color: var(--text); word-break: break-all; }
.ms-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
.ms-card { padding: 12px; border-radius: var(--r); border: 1px solid var(--border-2); background: var(--surface); margin-bottom: 12px; }
.ms-card h5 { margin: 0 0 8px; font: 700 15px var(--sans); color: var(--text); }
.ms-bar { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0 16px; }
.ms-steps { display: grid; gap: 12px; }
.ms-steps .hexview { padding: 8px 10px; border-radius: var(--r); background: var(--bg); border: 1px solid var(--border); }
.ms-steps .legend { margin-top: 6px; }
.ms-type { font: 14px/1.5 var(--mono); color: var(--text-2); word-break: break-all; }
`);

const KEY = 1n; // toy key: everyone knows it
const SPENDER = '0x2B5AD5c4795c026514f8317c7a215E218DcCD6cF'; // address of private key 2
const TOKEN = '0xF2E246BB76DF876Cef8b38ae84130F4F55De395b'; // a made-up token contract (key 1, nonce 0)
const TYPES = { Permit: ['address owner', 'address spender', 'uint256 value', 'uint256 nonce', 'uint256 deadline'].map((x) => ({ type: x.split(' ')[0], name: x.split(' ')[1] })) };
const TEXT = 'Log in to example.org\nCode: 4821';
const PERMIT = { chainId: '1', spender: SPENDER, value: '1000000', deadline: '1800000000' };

export default function messageSigner(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Message signer', sub: 'Sign, then edit the message and watch the recovered address' });
  const signer = toChecksum(addressFromPriv(KEY));
  let tab = opts.tab === 'typed' ? 'typed' : 'text';
  const signed = { text: null, typed: null }; // the signature stays as it was until Sign is pressed again
  const permit = { ...PERMIT };

  const msg = h('textarea.textarea', { rows: 2, spellcheck: false, 'aria-label': 'Message' }, TEXT);
  msg.value = TEXT;
  const field = (label, key, mode = 'numeric') => {
    const i = h('input.input.mono', { inputmode: mode, autocomplete: 'off', spellcheck: false, value: permit[key], 'aria-label': label });
    i.addEventListener('input', debounce(() => { permit[key] = i.value.trim(); render(); }, 80));
    return [h('div.field', h('label', label), i), i];
  };
  const [fChain, iChain] = field('Chain ID (domain)', 'chainId');
  const [fSpender, iSpender] = field('spender: who may move the tokens', 'spender', 'text');
  const [fValue, iValue] = field('value: how many token units', 'value');
  const [fDeadline, iDeadline] = field('deadline: Unix time', 'deadline');
  const form = h('div');
  const err = h('div.w-error');
  const steps = h('div.ms-steps');
  const sigBox = h('div'), recOut = out(''), verdict = h('div');

  // What gets hashed, for the current inputs: { bytes, fields, colours, hash, extra rows }
  const current = () => {
    if (tab === 'text') {
      const m = utf8(msg.value), head = utf8('\x19Ethereum Signed Message:\n'), len = utf8(String(m.length));
      const bytes = new Uint8Array([...head, ...len, ...m]);
      return {
        bytes, hash: personalHash(m), rows: [],
        fields: [
          { key: 'p', label: 'Byte 0x19', start: 0, end: 1, group: 'type' },
          { key: 't', label: '“Ethereum Signed Message:” and a line break', start: 1, end: head.length, group: 'id' },
          { key: 'l', label: `Length of the message: “${m.length}” as text`, start: head.length, end: head.length + len.length, group: 'gas' },
          { key: 'm', label: 'The message', start: head.length + len.length, end: bytes.length, group: 'data' }],
        legend: [['box', 'var(--f-type)', 'Byte 0x19'], ['box', 'var(--f-id)', 'Fixed text'], ['box', 'var(--f-gas)', 'Message length'], ['box', 'var(--f-data)', 'Message']],
      };
    }
    if (!/^\d+$/.test(permit.chainId) || !/^\d+$/.test(permit.value) || !/^\d+$/.test(permit.deadline)) throw new Error('Chain ID, value and deadline are whole numbers.');
    if (!isAddress(permit.spender)) throw new Error('The spender is an address: 0x and 40 hex characters.');
    const domain = { name: 'Toy Dollar', version: '1', chainId: BigInt(permit.chainId), verifyingContract: TOKEN };
    const data = { owner: signer, spender: permit.spender, value: BigInt(permit.value), nonce: 0n, deadline: BigInt(permit.deadline) };
    const bytes = T.signingBytes(domain, 'Permit', data, TYPES);
    return {
      bytes, hash: T.digest(domain, 'Permit', data, TYPES),
      rows: [['Type of the message', h('div.ms-type', T.encodeType('Permit', TYPES))]],
      fields: [
        { key: 'p', label: 'Bytes 0x19 0x01', start: 0, end: 2, group: 'type' },
        { key: 'd', label: 'Domain separator: hash of name, version, chain ID, contract', start: 2, end: 34, group: 'id' },
        { key: 's', label: 'Struct hash: hash of the type and the five values', start: 34, end: 66, group: 'data' }],
      legend: [['box', 'var(--f-type)', 'Bytes 0x19 0x01'], ['box', 'var(--f-id)', 'Domain separator'], ['box', 'var(--f-data)', 'Struct hash']],
    };
  };

  const row = (label, ...kids) => h('div.field', h('label', label), ...kids);
  const render = () => {
    let c;
    try { c = current(); err.textContent = ''; } catch (e) { err.textContent = e.message; return; }
    if (!signed[tab]) signed[tab] = signHash(c.hash, KEY);
    const sig = signed[tab], sb = sigToBytes(sig);
    const hashOut = out('0x' + bytesToHex(c.hash));
    sigBox.replaceChildren(hexView(sb, [
      { key: 'r', label: 'r, 32 bytes', start: 0, end: 32, group: 'sig' },
      { key: 's', label: 's, 32 bytes', start: 32, end: 64, group: 'value' },
      { key: 'v', label: 'v, 1 byte: 27 or 28', start: 64, end: 65, group: 'addr' }], { showTable: false }),
    legend([['box', 'var(--f-sig)', 'r'], ['box', 'var(--f-value)', 's'], ['box', 'var(--f-addr)', 'v']]));
    const rec = toChecksum(recoverAddress(c.hash, sig)), ok = rec === signer;
    setOut(recOut, rec);
    verdict.replaceChildren(h(`div.status.${ok ? 'good' : 'bad'}`, icon(ok ? 'check' : 'x'), h('span', ok
      ? 'Recovers the signer’s address: the signature proves control of that account.'
      : 'Recovers some other address. This signature was made for different bytes; press Sign to sign the new ones.')));
    steps.replaceChildren(
      ...c.rows.map(([l, k]) => row(l, k)),
      row(`Bytes the wallet hashes (${c.bytes.length})`, hexView(c.bytes, c.fields, { showTable: false }), legend(c.legend)),
      row('Keccak-256 of those bytes: the hash that is signed', hashOut),
      row('Signature, 65 bytes', sigBox),
      row('Address recovered from hash + signature', recOut), verdict);
  };

  const show = () => {
    form.replaceChildren(tab === 'text'
      ? row('Message', msg)
      : h('div.ms-card', h('h5', 'Permit for Toy Dollar'), h('p.ms-who', 'owner: the signer · nonce: 0 · token contract: ', h('code', TOKEN)), h('div.ms-form', fSpender, fValue, fDeadline, fChain)));
    render();
  };
  const tabs = seg([['text', 'Text (personal_sign)'], ['typed', 'Typed data (EIP-712)']], tab, (v) => { tab = v; show(); });
  msg.addEventListener('input', debounce(render, 80));

  const reset = () => {
    signed.text = signed.typed = null;
    msg.value = TEXT; Object.assign(permit, PERMIT);
    iChain.value = permit.chainId; iSpender.value = permit.spender; iValue.value = permit.value; iDeadline.value = permit.deadline;
    show();
  };
  body.append(
    h('div.ms-top', tabs),
    h('p.ms-who', 'Signer: toy private key 1, address ', h('code', signer)),
    form, err,
    h('div.ms-bar', btn('Sign', () => { signed[tab] = null; render(); }, { cls: 'btn-primary', icon: 'pen' }), btn('Reset', reset, { icon: 'reset' })),
    steps);
  setFoot(h('span', 'Teaching code. Key 1 is public: never use it, and never paste a real key here.'));
  show();
}
