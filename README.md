# Alignment Visualizer

[![CI](https://github.com/vikasdev07123/alignment-visualizer/actions/workflows/ci.yml/badge.svg)](https://github.com/vikasdev07123/alignment-visualizer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Live demo](https://img.shields.io/badge/Live%20demo-Vercel-1D4ED8)](https://alignment-visualizer.vercel.app)

An interactive sequence alignment visualizer for Needleman-Wunsch (global) and Smith-Waterman (local) dynamic programming built with plain HTML, CSS, vanilla JavaScript, and Vite.

## Live demo

[https://alignment-visualizer.vercel.app](https://alignment-visualizer.vercel.app)

## Features

- **Needleman-Wunsch global alignment and Smith-Waterman local alignment** with customizable scoring, 0-floor local scoring, max-score cell highlighting, and aligned sequence positions.
- **Compare mode with coverage bars**: side-by-side global vs local comparison with dynamic summary text, horizontal local-region coverage bars, glowing traceback paths, and **Open in step player** buttons.
- **DNA, RNA, and protein with BLOSUM62**: segmented **Auto / DNA / RNA / Protein** type selector, BLOSUM62 scoring matrix (expandable heat-colored 20×20 table), residue group colors, similar-column markers (`:`), and protein similarity stat cards.
- **Interactive step player with per-cell explanations**: Play / Pause / Replay, Previous, Next, Reset, Skip, speed slider (`0.25×`–`4×`), scrubber, pulsing active cell, dashed source outlines, and readable calculations on hover, tap, and keyboard arrow-key navigation.
- **FASTA upload**: browser-only `.fasta`, `.fa`, `.fna`, and `.txt` file upload, drag-and-drop, paste header detection, `>1 MB` rejection, multi-record picker `<dialog>`, and wrapped 60-column alignment view for long sequences.
- **Export as text report and CSV**: dated downloads for aligned report (`.txt`), summary metrics (`.csv`), and scoring matrix (`.csv`) with spreadsheet formula-injection protection.
- **Sample Library** (`#library`): 14 curated DNA, RNA, and protein examples in a 3D depth carousel with pointer-event drag/lift, velocity snapping, arrow buttons, dots, keyboard navigation, and live computed scores.
- **Recent analyses saved in the browser**: stores up to 20 deduplicated single alignments in `localStorage` (`av.history.v1`) with mini colored tiles, relative timestamps, delete collapse, pointer swipe-to-delete, and 5-second undo.
- **Learn page** (`#learn`): six interactive sections covering placing a gap by hand, a compact `GAT` vs `GT` step player, a live scoring experiment, a BLOSUM62 substitution explorer, a 10-term glossary, and a 5-question quiz computed from the live algorithms.
- **Light and dark themes with 7 accent colors**: refined light and navy dark palettes, pre-paint no-flash theme/accent script, View Transitions circular wipe, 7 WCAG AA accents (`Blue`, `Violet`, `Teal`, `Emerald`, `Amber`, `Rose`, `Graphite`), and reactive canvas orbs.
- **Responsive and keyboard accessible**: scales cleanly from `360px` phones to desktop, `>= 44px` touch targets, skip-to-content link, semantic landmarks, roving `tabindex` matrix grid, visible focus rings, and `prefers-reduced-motion` support.

## Screenshots

_Screenshots pending local capture (`docs/screenshots/` and `public/og-image.png` are reserved for the desktop/mobile captures taken after running a headless Chromium browser locally)._

## How the algorithms work

Both algorithms build an `(m + 1) × (n + 1)` dynamic programming matrix $H$ for sequences of lengths $m$ and $n$, with scoring function $s(a_i, b_j)$ (either `match`/`mismatch` for nucleotides or `BLOSUM62` for proteins) and a linear `gap` penalty.

### Needleman-Wunsch (global alignment)

Aligns both sequences end to end. The first row and column are initialized with cumulative gap penalties ($H[i,0] = i \cdot \text{gap}$, $H[0,j] = j \cdot \text{gap}$). Every inner cell uses:

$$
H[i, j] = \max \begin{cases}
H[i-1, j-1] + s(a_i, b_j) \\
H[i-1, j] + \text{gap} \\
H[i, j-1] + \text{gap}
\end{cases}
$$

Traceback starts at $(m, n)$ and walks back to $(0, 0)$ with priority: **diagonal → up → left**.

### Smith-Waterman (local alignment)

Finds the highest-scoring conserved region inside the sequences. The first row and column are initialized to `0`, and every inner cell is clamped at `0`:

$$
H[i, j] = \max \begin{cases}
0 \\
H[i-1, j-1] + s(a_i, b_j) \\
H[i-1, j] + \text{gap} \\
H[i, j-1] + \text{gap}
\end{cases}
$$

Traceback starts at the highest-scoring cell (`endCell`) and stops when a cell reaches `0`.

## Tech stack

- Plain **HTML5**
- Modern **CSS3** (custom properties, `color-mix()`, Grid, Flexbox, View Transitions API, CSS animations)
- Vanilla **JavaScript** (ES modules, HTML5 Canvas 2D, Pointer Events, Web Storage API)
- **Vite** for development server and production bundling
- **Self-hosted Inter Variable** (`@fontsource-variable/inter`, latin subset only)
- **Node.js built-in test runner** (`node --test`)
- No UI framework or animation library

## Getting started

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Build for production
npm run build

# Preview the production build locally
npm run preview

# Run unit tests
npm test
```

Open the local URL printed by Vite (typically `http://localhost:5173/`). Do **not** open `index.html` directly via `file://`, as browsers block ES modules on `file://` URLs.

## Project structure

- `index.html` — Semantic shell, pre-paint theme/accent script, `<noscript>`, metadata, skip link, sticky nav with accent popover and theme toggle, and all four route sections (`#home`, `#learn`, `#library`, `#analysis`).
- `style.css` — Self-hosted Inter `@font-face`, light/dark theme tokens, 7 accent definitions, responsive layouts, matrix/player/carousel/Learn/toast/popover styles, and `prefers-reduced-motion` rules.
- `main.js` — App controller: hash router, theme & accent switchers with circular wipe, previews, FASTA handling, validation, step player, hover/keyboard inspection, compare mode, coverage bars, exports, and history UI.
- `alignment.js` — Pure alignment algorithms: `needlemanWunsch`, `smithWaterman`, `needlemanWunschWith`, `smithWatermanWith`, `classifyColumn`, `explainCell`, and `compareAlignments`.
- `blosum62.js` — Exact BLOSUM62 substitution matrix (20 standard amino acids plus `X`) and `blosum62Score(a, b)`.
- `colors.js` — Kind-aware sequence letter color helper (`getLetterClass`, `getLetterColorVar`) keeping nucleotide and protein colors distinct.
- `accents.js` — Definitions for the 7 accent color palettes (`Blue`, `Violet`, `Teal`, `Emerald`, `Amber`, `Rose`, `Graphite`).
- `color-utils.js` — WCAG 2.1 relative luminance and `contrastRatio(hexA, hexB)` utility.
- `sequences.js` — FASTA parser, type detector, DNA/RNA converters, and alignment validator (`MAX_LENGTH = 2000`).
- `export.js` — Pure text report and CSV builders with formula-injection escaping (`csvEscape`).
- `samples.js` — Single source of truth for the 14 curated DNA, RNA, and protein examples.
- `carousel.js` — Sample Library 3D depth carousel with live metrics, keyboard controls, and drag-with-lift.
- `preview.js` — Home hero live looping Needleman-Wunsch preview card (`GATTACA` vs `GATACA`).
- `history.js` — Storage-injected `localStorage` persistence (`av.history.v1`) with deduplication, 20-item cap, and in-memory fallback.
- `toast.js` — Accessible max-3 stacked toast notifications with SVG draw icons and undo actions.
- `matrix-scale.js` — `ResizeObserver`-powered matrix cell scaling (`26px`–`56px`).
- `learn.js` / `learn-ui.js` — Pure logic and interactive DOM widgets for the 6-section Learn page.
- `background.js` — Ambient and sequence-reactive HTML5 `<canvas>` orb animation.
- `public/favicon.svg` — DNA double-helix SVG favicon.
- `vercel.json` — Security and immutable asset cache headers.
- `.github/workflows/ci.yml` — GitHub Actions CI running `npm ci`, `npm test`, and `npm run build` on Node 20.
- `scripts/check-overflow.mjs` — Dev-only Playwright horizontal overflow checker.
- `tests/` — Unit tests (`alignment`, `blosum62`, `accents`, `export`, `history`, `learn`, `samples`, `sequences`).
- `PROGRESS.md` — Development log and motion checklist.

## Testing

Run the automated unit test suite with:

```bash
npm test
```

This runs Node's built-in test runner (`node --test`) across 8 test files (**57 passing tests**) covering algorithms, BLOSUM62, accent contrast ratios, CSV/text exports, history persistence, Learn page logic/quiz, sample validation, and FASTA/sequence validation.

## Accessibility and motion

- **Reduced motion**: honors `prefers-reduced-motion: reduce` across all animations (card entrance, tile pop, odometer, text decode, step player, carousel depth, coverage bars, toast slides, SVG draws, canvas orbs, pill scrolling, and circular wipes).
- **Keyboard support**: skip-to-content link, visible focus rings in both themes and all 7 accents, `role="grid"` matrix with roving `tabindex`, arrow-key navigation in the segmented control, accent picker, and carousel, and `Esc` closing dialogs/popovers.
- **Screen reader notes**: unique page titles per route, focus moves to the active page `<h1>` on hash navigation, rolling odometer digits and scrambling decode tiles are hidden with `aria-hidden="true"` and paired with `.sr-only` final text, and error toasts use `role="alert"`.

## Mobile checks

With Playwright installed locally (`npm install -D playwright && npx playwright install chromium`), run:

```bash
npm run check:mobile
```

This starts `vite preview` and asserts header visibility, brand text, horizontal overflow, `>= 44px` drawer touch targets, drawer keyboard/theme behavior, popover lockout under `900px`, and zero console errors at `360`, `412`, `899`, and `900px`.

## Install and offline

Alignment Visualizer is an installable Progressive Web App (PWA). On desktop or Android browsers that support installation, open the menu (or browser address bar icon) and click **Install app**. On iPhone Safari, tap **Share** → **Add to Home Screen**. Once loaded, the app shell and assets are cached locally so alignments, the Sample Library, and the Learn page continue to work offline.

## Privacy

- Everything runs 100% in your browser.
- FASTA files are read locally with the File API and are **never uploaded** to any server.
- Recent analyses, theme, and accent preferences are stored only in your browser's `localStorage`.
- No analytics, trackers, or third-party font requests.

## Limits

- Supports nucleotides (`A`, `T`, `G`, `C`, `U`) and the 20 standard amino acids plus `X`.
- Maximum **2,000 letters** per sequence.
- Linear gap penalty only (no affine gap open/extend penalties).
- Protein alignments use **BLOSUM62** only.

## Roadmap

- More substitution matrices (e.g. PAM250, BLOSUM45)
- Affine gap penalties (gap open + gap extend)
- IUPAC nucleotide ambiguity codes

## Author

**Vikas** — frontend developer from India.  
Portfolio: _link coming soon_
