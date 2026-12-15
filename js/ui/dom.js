// Small DOM toolkit shared by the app and every widget.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// h('div.cls#id', {attrs, on:{click}}, ...children)
export function h(tag, attrs, ...kids) {
  if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) { kids.unshift(attrs); attrs = {}; }
  const m = tag.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement(m[1] || 'div');
  for (const part of m[2].match(/[.#][\w-]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1);
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, x) : (el.style[p] = x);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'class') el.className = [el.className, v].filter(Boolean).join(' ');
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

const SVGNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

const injected = new Set();
export function css(id, text) {
  if (injected.has(id)) return;
  injected.add(id);
  document.head.append(h('style', { 'data-w': id }, text));
}

/* ---------- icons (24px stroke icons) ---------- */
const P = {
  hash: 'M4 9h16M4 15h16M10 3 8 21M16 3l-2 18',
  key: 'M15.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM12 11v10m0-4h3m-3 3h2',
  block: 'M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5 9-5M12 13v8',
  chain: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  play: 'M7 4v16l13-8L7 4Z',
  pause: 'M7 4h3v16H7zM14 4h3v16h-3z',
  step: 'M5 4v16l10-8L5 4ZM19 4v16',
  back: 'M19 20V4L9 12l10 8ZM5 4v16',
  reset: 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5',
  shuffle: 'M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M4 12.5 9 17.5 20 6.5',
  x: 'M6 6l12 12M18 6 6 18',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM21 21l-4.3-4.3',
  menu: 'M4 6h16M4 12h16M4 18h16',
  chev: 'M6 9l6 6 6-6',
  right: 'M5 12h14M13 6l6 6-6 6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8',
  network: 'M12 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM19 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 5v6m0 0-6 6m6-6 6 6',
  pick: 'M14 10 4 20M14.5 4.5c3 0 5 2 5 5M9 4c4.5-2 9 0 11 4M18 9l-3 3-3-3 3-3 3 3Z',
  coins: 'M9 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM15.5 9.6A6 6 0 1 1 9.6 15.5',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.8-1.2',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  tree: 'M12 3v6M12 9 6 15M12 9l6 6M6 15v4M18 15v4M4 21h4M16 21h4M10 3h4',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 0V6a2 2 0 0 1 2-2h11M16 14h2',
  zap: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  code: 'M8 7 3 12l5 5M16 7l5 5-5 5M14 4l-4 16',
  layers: 'M12 3 2 8l10 5 10-5-10-5ZM2 13l10 5 10-5M2 17l10 5 10-5',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 12h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z',
  tool: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z',
  book: 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17ZM4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5',
  curve: 'M3 20c4-1 5-6 6-9s2-7 6-7M15 4c2 0 4 1 6 3M9 11c-2 0-4-2-6-6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  bolt: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  dice: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 15.5h.01M15.5 8.5h.01M8.5 15.5h.01M12 12h.01',
  flame: 'M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-2 2-2 5-2 8 0 4 3 7 7 7Z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
  alert: 'M12 3 2 20h20L12 3ZM12 10v4M12 17h.01',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  github: 'M9 19c-4 1.5-4-2-6-2.5M15 22v-3.9a3.4 3.4 0 0 0-1-2.6c3.2-.4 6.5-1.6 6.5-7a5.4 5.4 0 0 0-1.5-3.8 5 5 0 0 0-.1-3.8s-1.2-.4-3.9 1.5a13.4 13.4 0 0 0-7 0C5.3 1.5 4.1 1.9 4.1 1.9a5 5 0 0 0-.1 3.8A5.4 5.4 0 0 0 2.5 9.5c0 5.4 3.3 6.6 6.5 7a3.4 3.4 0 0 0-1 2.6V22',
};
export function icon(name, size) {
  const el = s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
    s('path', { d: P[name] || P.spark }));
  if (size) { el.setAttribute('width', size); el.setAttribute('height', size); }
  return el;
}
export const iconHTML = (name) => icon(name).outerHTML;

/* ---------- widget frame ---------- */
export function frame(el, { title, sub, tag, actions = [] } = {}) {
  el.classList.add('w');
  const body = h('div.w-body');
  const foot = h('div.w-foot');
  foot.hidden = true;
  el.replaceChildren(
    h('div.w-head', h('div.w-title', title), sub && h('div.w-sub', sub),
      h('div.w-actions', tag && h('span.w-tag', tag), ...actions)),
    body, foot,
  );
  return { body, foot, setFoot(...k) { foot.replaceChildren(...k.flat()); foot.hidden = !k.length; } };
}

export function btn(label, onClick, { cls = '', icon: ic, title, disabled } = {}) {
  return h(`button.btn${cls ? '.' + cls.split(' ').join('.') : ''}`, { type: 'button', title, disabled, on: { click: onClick } }, ic && icon(ic), label);
}

export function seg(options, value, onChange) {
  const wrap = h('div.seg', { role: 'tablist' });
  const set = (v) => { value = v; for (const b of wrap.children) b.classList.toggle('on', b.dataset.v === String(v)); };
  for (const [v, label] of options) wrap.append(h('button', { type: 'button', 'data-v': v, on: { click: () => { set(v); onChange(v); } } }, label));
  set(value);
  wrap.set = set;
  return wrap;
}

export function out(text, cls = '') {
  const el = h(`div.out${cls ? '.' + cls.trim().split(/[\s.]+/).join('.') : ''}`);
  setOut(el, text);
  return el;
}
export function setOut(el, text, flashIt = false) {
  const copyBtn = h('button.btn.btn-sm.btn-ghost.copy', { type: 'button', title: 'Copy', on: { click: (e) => { e.stopPropagation(); copyText(el.dataset.v); } } }, icon('copy'));
  el.dataset.v = typeof text === 'string' ? text : el.textContent;
  if (text instanceof Node) el.replaceChildren(text, copyBtn);
  else el.replaceChildren(document.createTextNode(text), copyBtn);
  if (flashIt) flash(el);
}

export function flash(el, cls = 'flash') {
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
}

export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Copied'); }
  catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: 0 } }, t);
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Copied');
  }
}

let toastEl, toastT;
export function toast(msg) {
  if (!toastEl) { toastEl = h('div.toast', { role: 'status' }); document.body.append(toastEl); }
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('show'), 1600);
}

// Color key: legend([['line', 'var(--accent)', 'Total supply'], ['box', 'var(--violet)', 'Subsidy']]).
// kinds: box, line, dash, dot, outline. Use it instead of naming colors in prose.
export const legend = (items) => h('div.legend', items.map(([kind, c, label]) => h('span.lg', h(`i.lg-${kind}`, { style: { '--c': c }, 'aria-hidden': 'true' }), label)));
export const status = (ok, text) => h(`div.status.${ok ? 'good' : 'bad'}`, icon(ok ? 'check' : 'x'), h('span', text));

/* ---------- misc ---------- */
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const raf = () => new Promise((r) => requestAnimationFrame(r));
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function debounce(fn, ms = 150) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export const fmt = (n) => Number(n).toLocaleString('en-US');
export const fmtETH = (wei, digits = 6) => (Number(BigInt(wei) / 10n ** 9n) / 1e9).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits });
export const short = (hex, n = 8) => (hex.length > n * 2 + 1 ? `${hex.slice(0, n)}…${hex.slice(-n)}` : hex);

// Run fn when element first becomes visible (start animations lazily)
export function onVisible(el, fn, { once = true, threshold = 0.25 } = {}) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) { fn(true); if (once) io.disconnect(); }
      else if (!once) fn(false);
    }
  }, { threshold });
  io.observe(el);
  return () => io.disconnect();
}

// Animate a number counting up
export function countTo(el, to, { dur = 900, format = fmt } = {}) {
  const from = Number(el.dataset.n || 0);
  el.dataset.n = to;
  if (reducedMotion()) { el.textContent = format(to); return; }
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = format(Math.round(from + (to - from) * e));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// Scramble text into a target string (hacker-style reveal for hashes)
export function scramble(el, target, { dur = 600, chars = '0123456789abcdef' } = {}) {
  if (reducedMotion()) { el.textContent = target; return Promise.resolve(); }
  return new Promise((res) => {
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const n = Math.floor(target.length * p);
      let str = target.slice(0, n);
      for (let i = n; i < target.length; i++) str += target[i] === ' ' ? ' ' : chars[(Math.random() * chars.length) | 0];
      el.textContent = str;
      if (p < 1) requestAnimationFrame(tick); else res();
    };
    requestAnimationFrame(tick);
  });
}

/* ---------- persistent store ---------- */
const KEY = 'ebb:v1';
export const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  set(patch) { const v = { ...store.get(), ...patch }; localStorage.setItem(KEY, JSON.stringify(v)); return v; },
};

// Parse JSON options from data-opts or a child <script type="application/json">
export function readOpts(el) {
  let o = {};
  if (el.dataset.opts) try { o = JSON.parse(el.dataset.opts); } catch (e) { console.warn('bad data-opts', el, e); }
  const sc = el.querySelector(':scope > script[type="application/json"]');
  if (sc) try { o = { ...o, json: JSON.parse(sc.textContent) }; } catch (e) { console.warn('bad json', el, e); }
  for (const [k, v] of Object.entries(el.dataset)) if (k !== 'widget' && k !== 'opts' && !(k in o)) o[k] = v;
  return o;
}
