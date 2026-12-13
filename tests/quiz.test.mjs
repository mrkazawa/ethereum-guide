// Every lesson must have a good quiz pool. Run with node.
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../site/lessons/', import.meta.url);
const POOL_MIN = 8, DRAW = 5;
let fail = 0, total = 0;
const bad = (f, m) => { fail++; console.log(`FAIL ${f}: ${m}`); };
for (const f of readdirSync(dir).filter((x) => x.endsWith('.html'))) {
  const html = readFileSync(new URL(f, dir), 'utf8');
  const m = html.match(/data-widget="quiz"><script type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) { bad(f, 'no quiz'); continue; }
  let pool;
  try { pool = JSON.parse(m[1]); } catch (e) { bad(f, 'quiz JSON does not parse: ' + e.message); continue; }
  if (pool.length < POOL_MIN) bad(f, `only ${pool.length} questions (need ${POOL_MIN}+)`);
  const inputs = pool.filter((q) => q.input).length;
  if (inputs < 2) bad(f, 'needs at least 2 typed-answer questions');
  const seen = new Set();
  pool.forEach((q, i) => {
    total++;
    const tag = `${f} #${i + 1}`;
    if (!q.q || !q.why) bad(tag, 'missing q or why');
    if (seen.has(q.q)) bad(tag, 'duplicate question');
    seen.add(q.q);
    if (q.input) {
      const a = [].concat(q.input);
      if (!a.length || a.some((x) => !String(x).trim())) bad(tag, 'empty input answer');
    } else {
      if (!Array.isArray(q.a) || q.a.length !== 4) bad(tag, 'choice questions need exactly 4 answers');
      else if (new Set(q.a).size !== 4) bad(tag, 'duplicate answers');
      else if (q.a.some((x) => /all of the above|none of the above/i.test(x))) bad(tag, '"all/none of the above" not allowed');
    }
  });
  if (pool.length < DRAW) bad(f, 'pool smaller than draw size');
  // the right answer must not give itself away by being the longest option
  const choice = pool.filter((q) => Array.isArray(q.a) && q.a.length === 4);
  const plain = (x) => x.replace(/<[^>]+>/g, '').length;
  const longest = choice.filter((q) => plain(q.a[0]) > Math.max(...q.a.slice(1).map(plain))).length;
  if (choice.length && longest / choice.length > 0.5) bad(f, `correct answer is the longest option in ${longest}/${choice.length} choice questions (max half)`);
}
console.log(`${total} questions checked, ${fail} problems`);
process.exit(fail ? 1 : 0);
