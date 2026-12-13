// Size budgets (CLAUDE.md §3). Uncompressed bytes.
import { readFileSync, readdirSync, statSync } from 'node:fs';

const KB = 1024;
const BUDGET = { firstLoad: 120 * KB, fonts: 40 * KB, widget: 25 * KB, lesson: 25 * KB };
const root = new URL('../site/', import.meta.url);
const size = (p) => statSync(new URL(p, root)).size;
let fails = 0;
const check = (name, n, max) => { if (n > max) { fails++; console.log(`OVER  ${name}: ${(n / KB).toFixed(1)} KB > ${max / KB} KB`); } };

// First load: index.html, its stylesheets, app.js and everything app.js imports statically.
const seen = new Set();
const walk = (p) => {
  if (seen.has(p)) return;
  seen.add(p);
  const src = readFileSync(new URL(p, root), 'utf8');
  for (const [, dep] of src.matchAll(/^\s*import\s[^'"]*['"](\.[^'"]+)['"]/gm)) walk(new URL(dep, new URL(p, root)).pathname.split('/site/')[1]);
};
walk('js/app.js');
const html = readFileSync(new URL('index.html', root), 'utf8');
const css = [...html.matchAll(/href="(css\/[^"]+)"/g)].map((m) => m[1]);
const first = ['index.html', ...css, ...seen].reduce((s, p) => s + size(p), 0);
check('first load (' + ['index.html', ...css, ...seen].join(', ') + ')', first, BUDGET.firstLoad);

for (const f of readdirSync(new URL('js/widgets/', root))) check('widget ' + f, size('js/widgets/' + f), BUDGET.widget);
for (const f of readdirSync(new URL('lessons/', root))) check('lesson ' + f, size('lessons/' + f), BUDGET.lesson);

const fonts = readdirSync(new URL("fonts/", root)).filter((f) => f.endsWith(".woff2")).reduce((a, f) => a + size("fonts/" + f), 0);
check("fonts", fonts, BUDGET.fonts);
console.log(`fonts ${(fonts / KB).toFixed(1)} KB of ${BUDGET.fonts / KB} KB`);
console.log(`first load ${(first / KB).toFixed(1)} KB of ${BUDGET.firstLoad / KB} KB; ${fails} over budget`);
if (fails) process.exit(1);
