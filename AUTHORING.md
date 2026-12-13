# Authoring guide

How lessons and widgets are written. Keep to this so the site feels like one voice.

## Lesson shape

Philosophy, writing and design rules are in [CLAUDE.md](CLAUDE.md). In short: no yapping, concise yet easy, show then tell.

- Start with **one sentence** in `<p class="tldr">`: the whole lesson in one line.
- Short sections (`<h2>`). At most 2-3 short paragraphs before a figure or widget, with one line saying what to try (or a `<div class="tip">`).
- End with `<div class="key"><ul>…</ul></div>` (3-5 bullets), then the quiz.
- 350-700 words of prose. Longer means cut.
- Link lessons with `<a data-l="lesson-id"></a>` (title fills in) or `<a data-l="id">custom text</a>`.
- English, US spelling.

## Lesson file

`site/lessons/<id>.html` is an HTML fragment (no `<html>`, no `<h1>`; the app adds the title and chapter). The id must exist in `site/js/lessons.js`.

Available blocks:

| Markup | What it is |
|---|---|
| `<p class="tldr">` | One-line summary (required, first) |
| `<div class="key">`, `.note`, `.tip`, `.warn` | Callouts |
| `<ol class="steps">` | Numbered steps |
| `<figure class="fig"><svg …>…</svg><figcaption>…</figcaption></figure>` | Illustration (see "Figures") |
| `<table>` | Styled table |
| `<g-t>EVM</g-t>`, `<g-t k="private key">keys</g-t>` | Glossary term, key from `site/js/glossary.js` (core) or `site/js/glossary/<chapter>.js` |
| `<div data-widget="name" data-opts='{"x":1}'></div>` | Interactive widget |
| `<div data-widget="quiz"><script type="application/json">[{"q":"…","a":["correct","wrong","wrong","wrong"],"why":"…"}, {"q":"…","input":["42"],"hint":"…","why":"…"}]</script></div>` | Quiz pool; for choice questions the first answer is the correct one (shuffled on screen). `q`/`a` may contain inline HTML |

## Quiz rules

A lesson is marked complete **only** when the student passes its quiz: 5 questions drawn at random from the lesson's pool, all 5 answered correctly (`DRAW` and `PASS_RATIO` in `js/widgets/quiz.js`). A failed attempt shows the explanations and draws a new set. So the pool must make "passed" mean "understood":

- **8-10 questions per lesson**, each able to stand alone (any 5 can be drawn).
- **Test understanding, not recall.** Most questions are scenarios: "what happens if…", "which input would…", "why does…", "predict the result", "spot the mistake". At most 2 pure definition questions.
- **At least 2 typed-answer questions** (`"input": ["answer", "other accepted form"]`, optional `"hint"`): a small calculation or a value read from a widget, so guessing doesn't work. Answers are compared after lower-casing and removing spaces, commas, underscores and `0x`. Keep answers short and unambiguous; list every reasonable form.
- **Multiple choice: exactly 4 options**, all plausible to someone who skimmed, similar length and style. Each distractor is a real misconception. No "all/none of the above", no joke options, and the correct one shouldn't stand out (e.g. by always being the longest).
- **Cover the whole lesson**, not just the first section; include the main widget's behaviour.
- **Everything must be answerable from the lesson** (plus earlier lessons) and technically exact. Compute numbers with the library, don't guess.
- **`why`** says why the right answer is right and why the tempting wrong answer is wrong, in 1-2 sentences.

`tests/quiz.test.mjs` checks the structure.

## Figures

Inline SVG inside `<figure class="fig">`, with a one-sentence `<figcaption>` saying what to notice.

- `viewBox` width 320-480, text 14 (`.sm` = 13, the minimum), so labels stay readable on a 360 px phone. Set `role="img"` and an `aria-label`.
- No hard-coded colors. Classes from `components.css`: text `.t` `.t2` `.mut` `.tac` (accent) `.mono` `.sm` `.b` (bold); shapes `.bx` `.bx2` (boxes), `.ln` (line, no fill), `.dash`, `.ac` (accent stroke), `.acf` / `.acs` (accent fill / soft fill), `.good` `.bad` `.info` (fill), `.sgood` `.sbad` `.sinfo` (stroke), `.goods` `.bads` `.infos` (soft fill). Arrowheads: a `<marker>` whose path has class `ah`.
- Flat: no gradients, shadows, filters or decoration. Hairline strokes (1-1.5).
- Animate only to show a process, with CSS in the figure, and wrap it in `@media (prefers-reduced-motion: no-preference)`.

## Widget file

`site/js/widgets/<name>.js` exports a default function `(el, opts, ctx)`:

- `el` is the placeholder div. `opts` = parsed `data-opts` plus other `data-*` attributes. `ctx.lesson` is the current lesson; `ctx.markDone(id)` completes it.
- Optional return value: a cleanup function (stop timers and animation loops).
- Use `frame(el, { title, sub, tag })` from `ui/dom.js` for the standard panel. `sub` is one short instruction (what to try), or nothing. It returns `{ body, setFoot }`.
- Style with `css('<name>', \`…\`)` (injected once). Prefix classes with a short widget prefix. Use the CSS variables from `css/base.css` only; never hard-code colours, so light and dark themes both work.
- Reuse shared pieces: `h()`, `s()` (SVG), `btn()`, `seg()`, `out()/setOut()`, `status()`, `icon()`, `legend()` (swatch colour key), `scramble()`, `countTo()`, `onVisible()`, `toast()` from `ui/dom.js`; `hexView()` and its chip `legend()` from `ui/hexview.js` (colour groups: type, hash, len, id, gas, addr, value, data, sig); `txFields()`, `TX_FIELD`, `fmtField()` from `ui/txview.js` for anything that shows a transaction.
- Everything Ethereum comes from `site/js/lib/` (all tested in `tests/`): `keccak.js`, `rlp.js`, `secp256k1.js`, `eth.js`, `abi.js`, `evm.js`, `trie.js`, `fees.js`, `hd.js`, `data.js` (real mainnet fixtures). Don’t reimplement it. New rules or math go into a lib module with a test, not into a widget.
- Design rules (colors, radius, no shadows/gradients/glow, no bounce) are in CLAUDE.md §5.
- Animations: CSS transitions or `requestAnimationFrame`. Respect `reducedMotion()`. Start heavy loops only when visible (`onVisible`) and stop them in the cleanup.
- Must work at 360 px wide and in both themes. No network requests, no external libraries.

## Checks

```bash
# library tests (no local Node needed)
docker run --rm -v "$PWD":/w -w /w node:24-alpine node tests/lib.test.mjs
docker run --rm -v "$PWD":/w -w /w node:24-alpine node tests/hd.test.mjs
# preview with live files
docker run --rm -p 8891:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.31.10-alpine
```
