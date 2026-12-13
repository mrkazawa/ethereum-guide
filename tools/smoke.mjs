// Dev-only smoke test: mounts every widget of the given lessons in jsdom, clicks around, reports errors.
// Needs jsdom, which is NOT part of the site. Install it once in any folder and mount that folder at /ref:
//   docker run --rm -v "<folder>:/ref" -w /ref node:24-alpine npm i jsdom
//   docker run --rm -v "$PWD":/w -v "<folder>:/ref" -w /w node:24-alpine node tools/smoke.mjs [lesson-id ...]
//   (no ids = every lesson; "tool:<widget>" mounts one widget with no options)
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const { JSDOM } = createRequire('/ref/')('jsdom');
const root = new URL('../site/', import.meta.url);
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="app"></div></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
const w = dom.window;
for (const k of Object.getOwnPropertyNames(w)) if (!(k in globalThis)) try { globalThis[k] = w[k]; } catch {}
for (const k of ['navigator', 'document', 'window', 'localStorage', 'sessionStorage', 'location', 'Node', 'Event', 'CustomEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle'])
  try { Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true }); } catch {}
const mm = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
globalThis.matchMedia = w.matchMedia = mm;
globalThis.IntersectionObserver = w.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe(el) { queueMicrotask(() => this.cb([{ isIntersecting: true, target: el, intersectionRatio: 1 }], this)); } disconnect() {} unobserve() {} };
globalThis.ResizeObserver = w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
globalThis.innerWidth = 1280; globalThis.innerHeight = 800;
globalThis.scrollTo = w.scrollTo = () => {};
w.Element.prototype.scrollIntoView = () => {};
w.Element.prototype.animate = () => ({ finished: Promise.resolve(), cancel() {}, onfinish: null });
w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
w.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 100, height: 20 });
w.SVGElement.prototype.getTotalLength = () => 100;
w.SVGElement.prototype.getPointAtLength = () => ({ x: 0, y: 0 });
w.SVGElement.prototype.getComputedTextLength = () => 50;
w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, k) => (k === 'canvas' ? { width: 300, height: 150 } : k === 'measureText' ? () => ({ width: 10 }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
globalThis.fetch = async (url) => {
  const p = new URL(String(url).replace(/^https?:\/\/localhost\//, ''), root);
  if (!existsSync(p)) return { ok: false, status: 404, text: async () => '', json: async () => ({}) };
  const t = readFileSync(p, 'utf8');
  return { ok: true, status: 200, text: async () => t, json: async () => JSON.parse(t) };
};

const errors = [];
const note = (where, e) => errors.push(`${where}: ${e?.stack?.split('\n').slice(0, 3).join(' | ') || e}`);
process.on('unhandledRejection', (e) => note(current + ' (async)', e));
process.on('uncaughtException', (e) => note(current + ' (uncaught)', e));
w.addEventListener('error', (e) => note(current + ' (window)', e.error || e.message));
let current = '';

const { readOpts } = await import(new URL('js/ui/dom.js', root));
const { lookup } = await import(new URL('js/glossary.js', root));
const { lessonById, LESSONS } = await import(new URL('js/lessons.js', root));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function poke(el, where) {
  // click every button a few rounds, type into inputs, move sliders
  for (let round = 0; round < 2; round++) {
    for (const b of [...el.querySelectorAll('button, [role=button], .seg button, summary')].slice(0, 60)) {
      if (b.disabled || !b.isConnected) continue;
      try { b.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); } catch (e) { note(`${where} click "${b.textContent.trim().slice(0, 24)}"`, e); }
    }
    for (const i of [...el.querySelectorAll('input, textarea, select')].slice(0, 30)) {
      if (!i.isConnected) continue;
      try {
        if (i.type === 'range') i.value = String((Number(i.min || 0) + Number(i.max || 100)) / 2);
        else if (i.type === 'checkbox') i.checked = !i.checked;
        else if (i.tagName === 'SELECT') i.selectedIndex = Math.min(1, i.options.length - 1);
        else if (round === 1) i.value = 'zz not valid';
        for (const ev of ['input', 'change']) i.dispatchEvent(new w.Event(ev, { bubbles: true }));
      } catch (e) { note(`${where} input`, e); }
    }
    await sleep(30);
  }
}

async function mount(name, el, where) {
  current = where;
  let mod;
  try { mod = await import(new URL(`js/widgets/${name}.js`, root)); } catch (e) { note(`${where} import`, e); return; }
  let cleanup;
  try { cleanup = mod.default(el, readOpts(el), { lesson: null, markDone: () => true }); } catch (e) { note(`${where} mount`, e); return; }
  await sleep(40);
  if (!el.textContent.trim() && !el.querySelector('svg, canvas, input')) note(where, 'rendered nothing');
  await poke(el, where);
  await sleep(60);
  try { if (typeof cleanup === 'function') cleanup(); } catch (e) { note(`${where} cleanup`, e); }
}

const args = process.argv.slice(2);
const ids = args.length ? args : readdirSync(new URL('lessons/', root)).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5));
let widgets = 0;
for (const id of ids) {
  if (id.startsWith('tool:')) { const el = document.createElement('div'); document.body.append(el); await mount(id.slice(5), el, id); widgets++; el.remove(); continue; }
  if (!lessonById(id)) note(id, 'lesson id is not in js/lessons.js');
  const file = new URL(`lessons/${id}.html`, root);
  if (!existsSync(file)) { note(id, 'lesson file missing'); continue; }
  const art = document.createElement('article');
  art.innerHTML = readFileSync(file, 'utf8');
  document.body.append(art);
  if (!art.querySelector('p.tldr')) note(id, 'no <p class="tldr">');
  if (!art.querySelector('.key')) note(id, 'no <div class="key">');
  for (const t of art.querySelectorAll('g-t')) { const k = t.getAttribute('k') || t.textContent; if (!lookup(k)) note(id, `glossary term missing: "${k}"`); }
  for (const a of art.querySelectorAll('a[data-l]')) if (!lessonById(a.dataset.l)) note(id, `link to unknown lesson "${a.dataset.l}"`);
  for (const s of art.querySelectorAll('.fig svg')) { const vb = s.viewBox?.baseVal?.width || Number((s.getAttribute('viewBox') || '').split(/\s+/)[2]); if (!(vb >= 300 && vb <= 480)) note(id, `figure viewBox width ${vb} (want 320-480)`); if (!s.getAttribute('aria-label')) note(id, 'figure without aria-label'); }
  for (const el of art.querySelectorAll('[data-widget]')) { await mount(el.dataset.widget, el, `${id} › ${el.dataset.widget}`); widgets++; }
  art.remove();
}
await sleep(200);
for (const e of errors) console.log('  ' + e);
console.log(`smoke: ${ids.length} page(s), ${widgets} widget(s), ${errors.length} problem(s)`);
process.exit(errors.length ? 1 : 0);
