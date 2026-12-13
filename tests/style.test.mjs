// Style rules from CLAUDE.md §5: no text below 14px, no one-sided component borders, no orange UI accent.
import { readFileSync, readdirSync } from 'node:fs';

const files = [
  'site/css/base.css', 'site/css/components.css', 'site/js/app.js', 'site/js/dashboard.js', 'site/js/explorer.js', ...readdirSync('site/js/ui').map((f) => 'site/js/ui/' + f),
  ...readdirSync('site/js/widgets').filter((f) => f.endsWith('.js')).map((f) => 'site/js/widgets/' + f),
];
// one-sided borders allowed only on these structural/divider selectors
const BORDER_OK = /^(hr|\.spinner|\.article table|\.top|\.side|\.side-foot|\.article t[hdr]|\.article tr|\.w-head|\.w-foot|\.quiz-head|\.pager|\.toc-ch|\.home-foot|\.tools-list|\.gloss-item|\.fields|\.palette input|\.seg button|\.dot\.done::after|g-t)/;
const problems = [];
for (const f of files) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    const at = `${f}:${i + 1}`;
    if (/^\s*kbd\b/.test(line)) return; // key caps are 12px on purpose
    const svgScaled = /svg-scaled/.test(line); // SVG text in a scaled viewBox: must render >= 13px at 640px wide
    for (const m of line.matchAll(/font(?:-size|Size)?['"]?\s*:\s*['"`]?[^;'"`}\n]*?\b(\d+(?:\.\d+)?)px/g)) {
      if (+m[1] < (svgScaled ? 12 : 14)) problems.push(`${at} text ${m[1]}px < 14px`);
    }
    if (/border-?(left|right|top|bottom)(-?(width|color|style))?['"]?\s*:/i.test(line) && !/:\s*['"]?0['"]?\s*[;,}]/.test(line)) {
      const sel = line.trim();
      if (f.endsWith('.css') && BORDER_OK.test(sel)) return;
      if (/\/\/ divider|\/\* divider/.test(line)) return;
      problems.push(`${at} one-sided border: ${sel.slice(0, 80)}`);
    }
    if (/#f7931a|#f2911b|\borange\b/i.test(line) && !/^\s*(\/\/|\/\*)/.test(line)) problems.push(`${at} orange in UI`);
  });
}
for (const p of problems) console.log('  ' + p);
console.log(`style: ${files.length} files, ${problems.length} problems`);
if (problems.length) process.exit(1);
