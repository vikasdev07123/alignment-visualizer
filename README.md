# Alignment Visualizer

An interactive sequence alignment visualizer for Needleman-Wunsch (global) and Smith-Waterman (local) dynamic programming built with plain HTML, CSS, vanilla JavaScript, and Vite.

## Live demo

Link coming after deployment.

## Features

- **Needleman-Wunsch global alignment** with customizable match, mismatch, and gap penalties.
- **Smith-Waterman local alignment** with 0-floor scoring, max-score cell highlight, aligned sequence positions, and graceful handling when no local similarity exists.
- **Compare mode (global vs local)** showing a dynamic summary card, local region coverage bars, side-by-side panels with stats and glowing traceback paths, and **Open in step player** buttons (hiding matrices automatically for very long pairs where `len1 × len2 > 2500`).
- **Step player with explanations**: Play / Pause / Replay, Previous, Next, Reset, Skip, speed slider (`0.25×`–`4×`), scrubber, pulsing active cell, dashed source cell outlines, and readable calculation explanations (also on hover, tap, and keyboard arrow-key navigation).
- **Color-coded base previews** for DNA (`A`, `T`, `G`, `C`) and RNA (`A`, `U`, `G`, `C`) with live cleaning and invalid-character warnings.
- **Results stat cards and polished motion**: odometer final score, identity %, alignment length, matches, mismatches, gaps, text-decode aligned reveal, copy-to-clipboard button, and stacked toast notifications with SVG draw icons and undo actions.
- **Sample Library** (`#library`): 9 curated DNA and RNA examples in a 3D depth carousel with pointer-event drag/lift, velocity snapping, arrow buttons, dots, keyboard navigation, and live computed scores.
- **Recent analyses**: saves single global/local alignments in `localStorage` (`av.history.v1`, up to 20 deduplicated items) with mini colored base tiles, relative timestamps, delete collapse, pointer swipe-to-delete, and 5-second undo.
- **Light and dark themes** with a refined navy dark palette, pre-paint no-flash script, `prefers-color-scheme` fallback, View Transitions circular wipe, and reactive canvas background orbs.
- **Accessibility**: skip-to-content link, semantic landmarks, one `<h1>` per page, unique route titles, WCAG AA contrast in both themes, `role="grid"` with roving `tabindex`, `aria-live` announcements, and full `prefers-reduced-motion` support.

## How the algorithms work

Both algorithms build a `(m + 1) × (n + 1)` dynamic programming matrix $H$ for sequences of lengths $m$ and $n$, with scoring parameters `match`, `mismatch`, and `gap`.

### Needleman-Wunsch (global alignment)

Aligns both sequences end to end. The first row and column are initialized with cumulative gap penalties ($H[i,0] = i \cdot \text{gap}$, $H[0,j] = j \cdot \text{gap}$). Every inner cell uses:

$$
H[i, j] = \max \begin{cases}
H[i-1, j-1] + s(a_i, b_j) \\
H[i-1, j] + \text{gap} \\
H[i, j-1] + \text{gap}
\end{cases}
$$

Traceback starts at the bottom-right cell $(m, n)$ and walks back to $(0, 0)$ with tie-breaking priority: **diagonal → up → left**.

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

Traceback starts at the highest-scoring cell in the matrix (`endCell`) and stops as soon as a cell value reaches `0` (`startCell` is the last positive cell before `0`).

## Tech stack

- Plain **HTML5**
- Modern **CSS3** (custom properties, Grid, Flexbox, View Transitions API, CSS animations)
- Vanilla **JavaScript** (ES modules, HTML5 Canvas 2D, Pointer Events, Web Storage API)
- **Vite** for development server and production bundling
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

- `index.html` — Semantic page shell, pre-paint theme script, metadata, skip link, sticky nav, Home (`#home`), Sample Library (`#library`), and New Analysis (`#analysis`) views.
- `style.css` — Light and dark theme CSS variables, responsive layouts, components, matrices, carousel depth, toast stack, animations, and reduced-motion rules.
- `main.js` — App controller: hash router, theme toggle with circular wipe, sequence previews, step player, hover/keyboard inspection, compare mode UI, coverage bars, and recent analyses integration.
- `alignment.js` — Pure alignment algorithms: `needlemanWunsch`, `smithWaterman`, `explainCell`, and `compareAlignments`.
- `samples.js` — Single source of truth for the 9 curated DNA and RNA alignment samples.
- `carousel.js` — Sample Library 3D depth carousel with live metrics, keyboard controls, and drag-with-lift.
- `preview.js` — Home hero live looping Needleman-Wunsch preview card (`GATTACA` vs `GATACA`).
- `history.js` — Storage-injected `localStorage` persistence (`av.history.v1`) with deduplication, 20-item cap, and in-memory fallback.
- `toast.js` — Accessible max-3 stacked toast notifications with SVG stroke-draw icons and optional action buttons.
- `background.js` — Ambient and sequence-reactive HTML5 `<canvas>` orb animation.
- `public/favicon.svg` — DNA double-helix SVG favicon.
- `tests/` — Unit tests for algorithms (`alignment.test.js`), history (`history.test.js`), and samples (`samples.test.js`).
- `PROGRESS.md` — Development log, motion checklist, and roadmap.
- `src/main.js`, `src/style.css` — Unused starter files from the initial Vite scaffold.

## Testing

Run the automated test suite with:

```bash
npm test
```

This runs Node's built-in test runner (`node --test`) against `tests/alignment.test.js`, `tests/history.test.js`, and `tests/samples.test.js` (24 tests covering Needleman-Wunsch, Smith-Waterman, `explainCell`, `compareAlignments`, history rules and corrupted storage fallback, and sample integrity).

## Accessibility and motion

- **Reduced motion**: honors `prefers-reduced-motion: reduce` across all animations (card entrance, tile pop, odometer, text decode, step player, carousel depth, coverage bars, toast slides, SVG draws, canvas orbs, and theme wipe).
- **Keyboard support**: skip-to-content link, visible focus rings in both themes, `role="grid"` matrix with roving `tabindex` and arrow-key navigation, carousel arrow keys, focusable buttons on every control, and keyboard-accessible history deletion.
- **Screen reader notes**: unique page titles per route, focus moves to the active page `<h1>` on hash navigation, rolling odometer digits and scrambling decode tiles are hidden with `aria-hidden="true"` and paired with `.sr-only` final text, `aria-live="polite"` is active on the explanation panel only when paused, and error toasts use `role="alert"`.

## Roadmap

- FASTA file upload and alignment export
- Protein sequences and BLOSUM62 substitution matrix
- Learn Algorithms page

## Author

**Vikas** — frontend developer from India.  
Portfolio: _link coming soon_
