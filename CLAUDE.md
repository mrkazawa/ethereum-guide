# Ethereum, Byte by Byte (ethereum-guide)

An interactive course that teaches how Ethereum works: 45 short lessons, each with something to click, change and break. Sister site of Bitcoin, Byte by Byte (bitcoin-guide, local folder `../uco-bitcoin`): same layout, same rules, same standards. A change to the shared shell or rules should be made in both.

- Live site: https://mrkazawa.github.io/ethereum-guide/
- Repo: github.com/mrkazawa/ethereum-guide · Docker image: `yoktian/ethereum-guide`
- Markup reference and quiz rules: [AUTHORING.md](AUTHORING.md). Read it before editing a lesson or widget.

These rules are the project's philosophy. Every change must follow them. If a change can't, ask first.

## 1. Writing: no yapping

- **Concise and easy, both.** Short is not enough; a student new to the topic must understand it on first read.
- One idea per paragraph, 1-3 sentences. Plain words. Define a term the first time it appears (`<g-t>`).
- **Complex topics get smaller steps, not more words.** Split into numbered steps, use a concrete example with real numbers, then show it in a widget or figure. Never a wall of text.
- Show, then tell: the visual or widget comes right after the idea, with one line saying what to try.
- Cut: history lessons, hype, "In this lesson we will…", "It's important to note…", repeated summaries, filler adjectives, rhetorical questions.
- Every number, byte and claim must be exact. Compute with `site/js/lib/`, don't guess.
- UI text: verbs that say what happens ("Mine block", "Flip a bit"), not "Get started", "Learn more", "Submit".

## 2. Every concept is something you can see or touch

- Each lesson has at least one interactive widget (simulation, playground, step-through) and, where the idea has a shape (a structure, a flow, a layout of bytes), a figure.
- A figure is inline SVG in the lesson (`<figure class="fig">`, see AUTHORING.md). No raster images, no stock art, no decoration. A figure must explain something the text and widget don't already show.
- Widgets use real Ethereum data (`site/js/lib/data.js`: the genesis header, a real 2026 block, the first transaction ever, real ERC-20, blob and set-code transactions) and the tested library. They react instantly to input.
- Animation exists only to show cause and effect (bits flipping, a hash changing, the stack moving, blocks linking). Never decorative.

## 2b. Why learners come back (keep these working)

- **Visible finish line**: per-chapter "2/5" and overall "N of 45 passed". No "Continue" button (user removed it): the top-bar "Learn" link reopens the last lesson opened.
- **Short lessons that end in a win**: 3-7 minutes, completed only by passing the quiz.
- **No review feature** (user decision): no spaced-review queue, no Review page. A missed quiz is retaken from the lesson.
- **Chapter milestone**: passing the last quiz of a chapter shows an inline completion panel (lesson list, date, next chapter, copy-as-text) and shows the chapter done in the sidebar count. No confetti, no modal, no points, streaks or leaderboards.
- **Home is only the live dashboard** (user decision): no lesson contents and no Continue button on home. Full screen width (max 1480 px), 3-column panel grid, panels in order of importance, top-left first. Four KPI tiles (ETH price + 24 h change, block height, base fee in gwei, gas used vs target), then chart panels: price (1 y, 2 cols) + gas price now (slow, average, fast); transactions per day (2 cols) + gas used per block against the target (the EIP-1559 picture); ether burned vs tips in recent blocks, blob space used per block against target and max, who built the last blocks. Latest blocks link to the explorer. Two-column screens use grid-auto-flow dense so no holes. Chart quality like an exchange or a journal: value axis on the right, last-value tag, crosshair tooltip, gradient area, hairline grid, thinned x labels. Every tile and panel links to its lesson. Panels are title + one figure + chart; detail lives in hover/tap tooltips, never in sub-sentences (user: "no yapping subtext"). Data: the public Blockscout API (eth.blockscout.com). Refresh every 30 s while visible; slow series every 10 min; fails soft to the last snapshot.
- **Block explorer** (`#/block/<number|hash>`): it is a tool, not a top-nav item (user decision). First entry on the Tools page, group "Live network"; same "Tools · Live network" breadcrumb as tool pages; Tools is the active top link. A real block from Blockscout; its header as RLP in the colour-coded hex view; "Hash the header" proves the block hash with our own Keccak-256 and RLP; "Rebuild the transactions root" re-encodes every transaction and builds the Merkle Patricia trie in the browser. Transactions are one-line rows (#, hash, from → to, value, type, fee; 25 per page), never expanding in place (user: long collapse areas are bad UX). A row opens the transaction window (native `<dialog>`, quiz-window frame, full screen on phones; ←/→ step through, the phone Back button closes it): stats, raw bytes rebuilt from the fields in a scroll box, "Compute the hash", "Recover the sender", decoded calldata for known selectors, and links to the lessons this tx touches. Byte fields explain themselves in a light popup (hover on desktop, tap on phones) with this tx's real value and a lesson link; no field table.

## 3. Fast and light

The site must feel instant on a cheap phone on a slow connection.

- No frameworks, no build step, no npm packages in the site, no web fonts, no images except inline SVG, no third-party requests except two hosts: the home dashboard and the block explorer read block data from the public JSON-RPC node ethereum-rpc.publicnode.com (fast, consecutive blocks) and price, history charts and extras from the public Blockscout API at eth.blockscout.com, which is also the fallback for block data and can be very slow (CSP `connect-src` allows only these two). Lessons, tools and quizzes never touch the network beyond this site.
- **Budgets** (uncompressed): first load (HTML + CSS + JS needed for the home page) ≤ 120 KB; fonts ≤ 40 KB (two Atkinson weights, preloaded); one widget ≤ 25 KB; one lesson HTML ≤ 25 KB. `tests/budget.test.mjs` enforces them.
- Widgets load lazily (`import()` when the lesson opens). Heavy loops start only when visible (`onVisible`) and stop in cleanup.
- Links prefetch the next page's files on hover/touch. A service worker caches what was visited for repeat visits and offline use (not registered on localhost). One cache per deploy, cached files are never swapped in the background (that mixed versions and broke phones); a new deploy reloads the page once. CI stamps every JS/CSS URL with `?v=<deploy id>` (publish.yml), so the HTTP cache cannot mix deploys either; keep imports as plain relative `.js` strings so the stamp finds them. Lazy modules load through `load()` in app.js: a failed import clears the caches and reloads once. - **Navigation** (user decision): top bar = Learn · Tools · Glossary. The lesson sidebar appears only on lesson pages; home, tools, explorer and glossary are full width. On phones the menu drawer opens on every page and starts with Home · Learn · Tools · Glossary (the top links are hidden there), then the lessons. The sidebar footer holds no links (they repeated the top bar). After a route change focus moves to the page, so no focus ring stays on the clicked link.
- Avoid layout shift: reserve widget height, no fonts that swap.
- Respect `prefers-reduced-motion`.

## 4. Mobile first

- Must work at 360 px wide with no horizontal scroll (wide hex/code scrolls inside its own box).
- Touch targets ≥ 44 px for primary controls (≥ 24 px minimum). Nothing important hidden behind hover. Inputs ≥ 16 px font (no iOS zoom).
- Test every change at 375 px and 1280 px, in both themes.

## 5. Design: must not look AI-made or templated

### Our look: white paper, black ink, Ethereum indigo

A clean technical book: white page, near-black text, gray hairlines, real data in monospace. One accent, **Ethereum indigo** (the blue-violet of the Ethereum mark; the pale brand tone #627EEA fails contrast as text, so darker shades of the hue are used; the Bitcoin sister site uses ledger green), marks only the thing that is active or actionable right now.

| Token | Rule |
|---|---|
| Color | White (`--bg`), ink (`--text`), grays (`--text-2`, `--muted`, `--border*`). **Ethereum indigo** `--accent` (#3948b8) / `--accent-fill` (#3f51c7; white `--accent-ink` on it) for: the primary button, the current step, the selected tab or item, links, changed bits. `--accent-soft` for selected rows. Semantic good/bad/info and byte-field colors only where they carry meaning, always paired with text or an icon. All colors are CSS variables in `css/base.css`; never hard-code colors in widgets. |
| Dark theme | Neutral graphite (#121416), not navy, not pure black. Lighter indigo. Same rules, no glow. |
| Type | **Atkinson Hyperlegible** (`--sans`, self-hosted in `site/fonts/`, 400 and 700 only), made by the Braille Institute for legibility: sturdy strokes, I/l/1 and O/0 always distinct. Never a thin or light weight; use 400 for text and 700 for headings, labels and emphasis (500/600 snap to these). Hex, code, protocol numbers, section numbers: `--mono`. `--serif` only to quote print (the Times headline). Sentence case everywhere. |
| Type size | **Body 17 px. Nothing below 14 px** (captions, labels, badges, hex, chart and figure labels included; the only exception is the 12 px `kbd` key cap). Smallest text ≥ 0.8 × body. De-emphasize with weight and color, never with tiny size. At most 3 sizes per component. Lesson figures never render below their viewBox width (they scroll sideways on phones), so their 14 px labels stay 14 px. The one exception: SVG text inside a widget drawing that scales with the panel may be set lower (never below 12) only if it renders ≥ 13 px at a 640 px panel; mark that line `/* svg-scaled */`. Full-width section dividers and table row lines are marked `/* divider */`. `tests/style.test.mjs` enforces all of this. |
| Shape | Hairline 1 px borders. Radius `--r` (3 px) controls, `--r-lg` (6 px) max panels. **No shadows** except one subtle shadow on floating layers (popover, search, toast). |
| Layout | Left-aligned reading column (~70ch). Content-led pages. Lists and tables before cards. |
| Motion | Short (120-250 ms), ease-out (`--ease`). No bounce or overshoot. Animate specific properties, never `all`. |

### Good UI/UX rules (researched; follow them)

Status and keys (learned the hard way)
- Lesson status has **two states only** (user decision): **empty gray ring** = not completed, **solid green circle with a check** = completed (quiz passed). No "read" or "in progress" state. Always with a text label (title/aria-label). **No legend** for it (user decision): the check mark explains itself. Never a ring with a center dot: it reads as a radio button.
- The current page is marked with a neutral highlight (gray fill + bold), never the same green as "passed".
- Show progress where it matters: "2/5" quizzes passed per chapter, "N of 45 passed" overall.
- **Data charts** (dashboard): follow the dataviz rules. Chart hues are `--c1` indigo, `--c2` teal, `--c3` amber; one hue per chart, never all three in one chart. Bars ≤ 24 px with a 4 px rounded end, square at the baseline; lines 2 px with a 10% area wash; hairline solid grid; reference lines 1.5 px dashed in text-2 with their label; values and labels in text colours, never the series colour. Charts draw at 1 SVG unit = 1 px so their text stays 14 px. Every chart has a hover/tap tooltip.
- Every chart or drawing that uses color has a **legend with real swatches** (`legend()` in `ui/dom.js`: box, line, dash, dot, ring, outline) right under it. Never explain colors in prose ("green line = ...").

Typography
- Body 16-18 px, line-height 1.5-1.7; headings 1.2-1.3; line length 45-90 characters, aim ~70 (Butterick).
- Weights: 400 body, 500-600 labels and buttons, 700 headings; no 300 or 800+ (Refactoring UI).
- Paragraphs separated by space, not indents. Bold only the one key term in a passage (NN/g).

Color and contrast
- Text ≥ 4.5:1 contrast, large text ≥ 3:1; borders of controls, icons, chart marks, focus rings ≥ 3:1 (WCAG 1.4.3, 1.4.11).
- Our targets are stricter, in both themes: body and secondary text ≥ 7:1, gray `--muted` ≥ 6:1 on the page, every other text color ≥ 4.5:1 on each surface it sits on, control borders ≥ 3:1. `tests/contrast.test.mjs` checks every token pair; change a color, run it.
- Never color alone for meaning: pair with text or an icon (WCAG 1.4.1). No gray text on colored backgrounds; use a shade of that background's hue.
- Palette is fixed: the grays, one accent, the semantic colors. No ad-hoc lighten/darken (Refactoring UI).

Layout and spacing
- Spacing from the scale 4, 8, 12, 16, 24, 32, 48, 64. Related things closer than unrelated ones (Law of Proximity).
- Hierarchy through weight and color before size. One primary element per view (Refactoring UI).
- Few borders: separate with spacing or a background shift first.
- Keep conventions: sidebar contents, prev/next, search (Jakob's Law, NN/g heuristic 4).
- Every popup window (quiz, search) is the same window: blurred backdrop, `--surface` panel, `--border-2` frame, `--r-lg`, one shadow, accent-soft selected row like the nav. Full screen on phones.

Interaction and feedback
- Every action shows a visible result within ~400 ms; longer work shows progress (NN/g heuristic 1, Doherty threshold).
- Every widget has a reset and never traps the user (NN/g heuristic 3).
- Few visible choices; advanced options behind a toggle (Hick's Law). Frequent controls large and next to what they change (Fitts's Law).
- Error text says what went wrong and how to fix it, in plain words (NN/g heuristic 9).

Mobile and accessibility
- Tap targets ≥ 44 × 44 px for primary controls, ≥ 24 px minimum, ≥ 8 px apart (WCAG 2.5.5/2.5.8, NN/g).
- No page-level horizontal scroll at 320 px (WCAG 1.4.10); wide code, hex, tables and figures scroll in their own box.
- Visible focus ring ≥ 2 px (WCAG 2.4.7); sticky header never hides the focused element (`scroll-padding-top`).
- Everything works by keyboard and has an accessible name (WCAG 2.1.1, 4.1.2). Respect `prefers-reduced-motion` in CSS and JS.

Content
- People scan: descriptive headings, short paragraphs, lists; key point first in headings, sentences and links (NN/g, How People Read Online).
- Learner's words, not jargon; help sits next to the thing it explains (NN/g heuristics 2, 10).

Sources: practicaltypography.com, nngroup.com (ten usability heuristics, how people read online, touch target size), lawsofux.com, w3.org/WAI/WCAG22 (contrast, target size, focus), refactoringui.com.

### Banned patterns (the common AI/template tells)

Layout
- Hero with giant headline + subtitle + two CTA buttons + floating mockup.
- Stats rows ("30+ widgets · 0 trackers"), "hero metric" layouts.
- Three (or N) identical cards with icon, heading and blurb ("Why this site" sections).
- Cards wrapping everything, cards inside cards. Use spacing and headings instead.
- Everything centered. Same spacing everywhere.

Color and effects
- **The Claude/Anthropic look**: cream or beige paper, serif headings, clay/terracotta/coral orange accent. It is the house style of AI products, so it reads as AI-made. Also avoid orange as the UI accent in general (we tried; it still read as Claude). No orange anywhere in the UI.
- Purple/indigo/violet-to-blue palettes and gradients; cyan or neon on black.
- Gradients on text, buttons or backgrounds; background patterns (dots, grids, noise).
- Glows, colored or soft drop shadows, `box-shadow` halos, blurred blobs, glassmorphism/`backdrop-filter`.
- Gray text on colored backgrounds with poor contrast.

Typography
- Text below 14 px next to 17 px body (tiny gray captions, 11-12 px labels and badges).
- Gradient or glowing headings; all-caps letter-spaced eyebrow labels ("CHAPTER 2 · CRYPTO TOOLKIT").
- Monospace for non-data text to look "techy". Default Inter look with no choice made.

Components and decoration
- **One-sided borders on any component**: a colored (or gray) `border-left`/`border-top` bar on a card, callout, list item, nav item, tab or row. Use a full 1 px border, a tinted background, or a small marker dot instead. (Full-width section dividers, table row lines and dividers inside one control are fine.)
- An icon above or beside every heading; generic line icons as decoration; emoji as icons.
- Pill badges everywhere; every button styled as primary.
- Decorative sparklines, fake charts, particles, confetti, sparkles.
- Modals for things that can be inline. The one exception is the lesson quiz: it runs in a focus window (native `<dialog>`: Esc and the ✕ close it, focus stays inside, full screen on phones) opened from a "Check yourself" card in the lesson, so the learner answers without the lesson text in view. Search (Ctrl K) uses the same window. Their backdrop blurs the page (`backdrop-filter`); that is the only allowed blur, never on panels or cards.

Motion
- Bounce/elastic/spring easing, hover-scale on every card, fade-up-on-scroll reveals, `transition: all`.

Copy
- Weightless slogans ("Learn smarter. Master Ethereum."), heading + subheading saying the same thing, generic CTAs, "Unlock", "Dive in", "Seamless", "Powerful", "Journey".
- Feature blurbs about the site itself. Let the content show it.

Before finishing any UI change, check the screen against these lists. Two or more banned hits means redo it.

## 6. Structure

```
site/            static site (served as-is, no build)
  index.html     shell; css/ base.css (tokens, layout) + components.css
  js/app.js      router (#/learn/<id>, #/block/<id>, #/tools, #/tool/<id>, #/glossary), sidebar, search, quiz gating, chapter milestone, home
  js/dashboard.js  home "Ethereum right now" (lazy): KPI tiles + SVG charts from Blockscout, tooltips; snapshot in localStorage (key ebb:dash)
  js/explorer.js   block explorer (lazy): header hex view, hash check, transactions root, tx window
  js/lessons.js  course outline · js/glossary.js core terms + js/glossary/<chapter>.js · js/ui/ shared DOM helpers (dom, hexview, txview)
  js/lib/        Ethereum from scratch (BigInt), fully tested: keccak, rlp, secp256k1 (+ recovery), eth (addresses, transactions, headers), abi, evm, trie, fees, hd, hash, data (real mainnet fixtures)
  js/widgets/    one file per widget, lazy-loaded
  lessons/*.html lesson fragments
  sw.js          service worker (version stamped in CI)
tests/           node tests: library vectors (real mainnet block and transactions in tests/fixtures), quiz pools, size budgets, style rules, contrast
tools/evm-diff.mjs  dev-only: compares lib/evm.js with @ethereumjs/evm (needs npm, never shipped)
```

- Progress lives in `localStorage` key `ebb:v1` (the Bitcoin site on the same origin uses `bbb:v1`; never share keys or caches with it). A lesson is complete only after its quiz is passed (all 5 drawn questions right).
- Never break the library: every crypto function has test vectors.

## 7. Commands

The host has no Node; run everything in Docker (Git Bash: prefix with `MSYS_NO_PATHCONV=1`).

```bash
# all tests (library, quiz pools, budgets, style rules, contrast)
docker run --rm -v "$PWD":/w -w /w node:24-alpine sh -c 'for t in tests/*.test.mjs; do node $t || exit 1; done'
# dev server with live files
docker run -d --rm --name ebb-dev -p 8891:80 -v "$PWD/site":/usr/share/nginx/html:ro -v "$PWD/nginx.conf":/etc/nginx/conf.d/default.conf:ro nginx:1.31.10-alpine
# image (runs the tests during build)
docker build -t yoktian/ethereum-guide .
```

CI (`.github/workflows/publish.yml`): tests → GitHub Pages (gh-pages branch) → Docker Hub (only if the `DOCKERHUB_USERNAME` variable is set).

Commit and push only when the user asks.
