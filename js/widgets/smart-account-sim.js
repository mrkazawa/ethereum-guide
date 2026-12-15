// One task, three kinds of account: who signs what, and who pays. Ends with a real EIP-7702 authorization.
import { h, frame, css, btn, seg, status } from '../ui/dom.js?v=99d03820';
import { authHash, authSigner, delegation } from '../lib/contracts.js?v=99d03820';
import { toChecksum, txSender, txFromRpc } from '../lib/eth.js?v=99d03820';
import { TX_SETCODE } from '../lib/data.js?v=99d03820';
import { bytesToHex } from '../lib/bytes.js?v=99d03820';

css('smart-account-sim', `
.sa-opts { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 12px 0; min-height: 30px; font-size: 15px; }
.sa-opts label { display: inline-flex; align-items: center; gap: 8px; min-height: 30px; cursor: pointer; }
.sa-opts input { width: 18px; height: 18px; accent-color: var(--accent-fill); }
.sa-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; min-height: 330px; align-content: start; }
.sa-steps li { display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 2px 10px; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); font-size: 15px; }
.sa-steps li > i { grid-row: span 2; font: 700 15px var(--mono); color: var(--muted); font-style: normal; }
.sa-steps b { color: var(--text); }
.sa-steps .tags { display: flex; flex-wrap: wrap; gap: 6px; }
.sa-sum { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
@media (max-width: 640px) { .sa-sum { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.sa-sum div { padding: 8px 10px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--surface-2); font-size: 14px; color: var(--text-2); }
.sa-sum b { display: block; font: 700 17px var(--sans); color: var(--text); }
.sa-h { font: 700 15px var(--sans); color: var(--text); margin: 22px 0 8px; }
.sa-auth { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 14px; font-size: 14px; margin: 0 0 10px; }
.sa-auth dt { color: var(--muted); }
.sa-auth dd { margin: 0; font-family: var(--mono); overflow-wrap: anywhere; color: var(--text); }
.sa-rec { min-height: 150px; display: grid; gap: 8px; align-content: start; margin-top: 10px; }
`);

// [actor, what happens, tags]; tags: s = signs, p = pays gas, c = on chain
const WAYS = {
  key: ({}) => ({
    steps: [
      ['You', 'sign transaction 1: approve(exchange, amount), sent to the token contract', 'sp'],
      ['Network', 'includes transaction 1 in a block', 'c'],
      ['You', 'sign transaction 2: swap(…), sent to the exchange contract', 'sp'],
      ['Network', 'includes transaction 2 in a block. If it fails, the approval from transaction 1 stays', 'c'],
    ],
    sum: ['2', '2', 'You, in ETH', 'No: a pause between the two'],
  }),
  aa: ({ sponsor }) => ({
    steps: [
      ['You', 'sign one UserOperation holding both calls. It is a message, not a transaction', 's'],
      ['Bundler', 'collects UserOperations and sends them in one ordinary transaction to the EntryPoint contract', 'sp'],
      ['EntryPoint', 'calls your account contract, which checks your signature by its own rule', 'c'],
      sponsor ? ['Paymaster', 'is asked by the EntryPoint and agrees to pay for this operation', 'c'] : null,
      ['Your account', 'is called by the EntryPoint and runs approve, then swap. Both happen or neither', 'c'],
      ['EntryPoint', `repays the bundler from ${sponsor ? 'the paymaster’s' : 'your account’s'} deposit`, 'c'],
    ],
    sum: ['1', '1 (the bundler’s)', sponsor ? 'The paymaster' : 'Your account contract, in ETH', 'Yes'],
  }),
  set: ({ sponsor }) => ({
    steps: [
      ['You', 'sign an authorization: chain ID, the delegate contract’s address, your nonce', 's'],
      sponsor ? ['You', 'sign the batch of two calls, for the delegate’s code to check', 's'] : null,
      [sponsor ? 'Sponsor' : 'You', 'sign and send one type-4 transaction that carries the authorization and the batch', 'sp'],
      ['Protocol', 'checks the authorization and sets your account’s code to 0xef0100 ‖ delegate address', 'c'],
      ['Your account', 'now runs the delegate’s code at your own address: approve, then swap. Both happen or neither', 'c'],
    ],
    sum: [sponsor ? '2' : '2 (authorization + transaction)', '1', sponsor ? 'The sponsor' : 'You, in ETH', 'Yes'],
  }),
};
const TAG = { s: ['signs', 'accent'], p: ['pays the gas', ''], c: ['on chain', ''] };

export default function smartAccountSim(el) {
  const { body } = frame(el, { title: 'Approve a token, then swap it', sub: 'Do the same task with three kinds of account' });
  let way = 'key', sponsor = false;
  const steps = h('ol.sa-steps'), sum = h('div.sa-sum'), opts = h('div.sa-opts');
  const box = h('input', { type: 'checkbox', on: { change: () => { sponsor = box.checked; paint(); } } });
  const optLabel = h('span');

  function paint() {
    const can = way !== 'key';
    opts.replaceChildren(can ? h('label', box, optLabel) : h('span', { style: { color: 'var(--muted)' } }, 'A key account must pay its own gas in ETH: nobody else can.'));
    optLabel.textContent = way === 'aa' ? 'A paymaster pays the gas' : 'A sponsor sends the transaction and pays the gas';
    const r = WAYS[way]({ sponsor: can && sponsor });
    steps.replaceChildren(...r.steps.filter(Boolean).map(([who, what, tags], i) => h('li', h('i', String(i + 1)), h('div', h('b', who), ' ', what),
      h('div.tags', [...tags].map((t) => h(`span.chip${TAG[t][1] ? '.' + TAG[t][1] : ''}`, TAG[t][0]))))));
    sum.replaceChildren(...['Signatures from you', 'Transactions on chain', 'Gas paid by', 'All or nothing'].map((k, i) => h('div', k, h('b', r.sum[i]))));
  }

  // the real authorization
  const a = TX_SETCODE.authorizationList[0], rec = h('div.sa-rec');
  const row = (k, v) => [h('dt', k), h('dd', v)];
  const auth = h('dl.sa-auth', ...[
    row('chain ID', String(BigInt(a.chainId))), row('delegate', toChecksum(a.address)), row('nonce', String(BigInt(a.nonce))),
    row('y parity', String(BigInt(a.yParity))), row('r', a.r), row('s', a.s),
  ].flat());
  const recover = () => {
    const signer = authSigner(a), sender = txSender(txFromRpc(TX_SETCODE));
    rec.replaceChildren(
      h('dl.sa-auth', ...[
        row('signed hash', '0x' + bytesToHex(authHash(a))),
        row('recovered account', toChecksum(signer)),
        row('its code after this', delegation(a.address)),
        row('transaction sender', toChecksum(sender)),
      ].flat()),
      status(true, signer === sender ? 'The account sent its own authorization.' : 'The signature recovers a different account than the sender: a sponsor sent this transaction and paid its gas.'));
  };

  body.append(
    h('div.row', seg([['key', 'Key account'], ['aa', 'ERC-4337'], ['set', 'EIP-7702']], way, (v) => { way = v; paint(); }), h('span.grow'),
      btn('Reset', () => { way = 'key'; sponsor = false; box.checked = false; body.querySelector('.seg').set('key'); rec.replaceChildren(); paint(); }, { cls: 'btn-sm', icon: 'reset' })),
    opts, steps, sum,
    h('div.sa-h', `A real authorization, from mainnet transaction ${TX_SETCODE.hash.slice(0, 10)}…`),
    auth,
    btn('Recover the account that signed', recover, { cls: 'btn-primary' }),
    rec);
  paint();
}
