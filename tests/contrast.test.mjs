// Contrast check for both themes (CLAUDE.md §5): text pairs >= 4.5:1 (body text >= 7:1), UI marks >= 3:1.
import { readFileSync } from 'node:fs';

const css = readFileSync('site/css/base.css', 'utf8');
const block = (sel) => {
  const i = css.indexOf(sel + ' {');
  return css.slice(i, css.indexOf('\n}', i));
};
const parse = (txt) => Object.fromEntries([...txt.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const light = parse(block(':root'));
const dark = { ...light, ...parse(block(":root[data-theme='dark']")) };

const hex = (v, t) => {
  while (v.startsWith('var(')) v = t[v.slice(6, -1)];
  return v;
};
const rgb = (v, t, under) => {
  v = hex(v, t);
  const m = v.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
  if (m) { // composite over the background it sits on
    const b = rgb(under, t), a = +m[4];
    return [1, 2, 3].map((k, i) => +m[k] * a + b[i] * (1 - a));
  }
  return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
};
const lum = (c) => {
  const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground, background, minimum]
const PAIRS = [
  ['text', 'bg', 7], ['text', 'surface', 7], ['text', 'surface-2', 7], ['text', 'surface-3', 7],
  ['text-2', 'bg', 7], ['text-2', 'surface-2', 7],
  ['muted', 'bg', 6], ['muted', 'surface', 4.5], ['muted', 'surface-2', 4.5], ['muted', 'surface-3', 4.5],
  ['link', 'bg', 4.5], ['accent', 'bg', 4.5], ['accent', 'surface-2', 4.5], ['accent', 'accent-soft', 4.5],
  ['accent-ink', 'accent-fill', 4.5],
  ['good', 'bg', 4.5], ['good', 'good-soft', 4.5], ['bad', 'bg', 4.5], ['bad', 'bad-soft', 4.5], ['info', 'bg', 4.5], ['info', 'info-soft', 4.5],
  ['amber', 'bg', 4.5], ['violet', 'bg', 4.5], ['pink', 'bg', 4.5], ['teal', 'bg', 4.5], ['slate', 'bg', 4.5],
  ['on-good', 'good', 4.5],
  ['border-2', 'bg', 3], ['accent-fill', 'bg', 3],
];
let bad = 0;
for (const [name, t] of [['light', light], ['dark', dark]]) {
  for (const [fg, bg, min] of PAIRS) {
    const r = ratio(rgb(t[fg], t, t.bg), rgb(t[bg], t, t.bg));
    if (process.env.V) console.log(`  ${name} ${fg}/${bg} ${r.toFixed(2)}`);
    if (r < min) { bad++; console.log(`  ${name}: --${fg} on --${bg} = ${r.toFixed(2)}:1 (need ${min})`); }
  }
}
console.log(`contrast: ${PAIRS.length * 2} pairs, ${bad} below minimum`);
if (bad) process.exit(1);
