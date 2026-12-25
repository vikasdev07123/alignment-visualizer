# Sequence Alignment Visualizer — Progress

## Project

A browser-based sequence alignment visualizer for learning dynamic programming alignment algorithms (currently Needleman-Wunsch global alignment, with Smith-Waterman local alignment planned next). It is built with plain HTML, CSS, vanilla JavaScript (ES modules), and Vite — no frameworks or animation libraries.

## Done

Entries are listed oldest first from `git log --oneline --reverse`:

1. **`8c839c7` — Phase 1: Vite project setup**
   - Scaffolded a vanilla JavaScript Vite project with `.gitignore` ignoring `node_modules` and `dist`, cleared the demo counter UI so `index.html` showed only the `Alignment Visualizer` heading, and installed dependencies.
   - How to check it: In this commit, opening `http://localhost:5173/` showed only the plain heading **Alignment Visualizer** with no demo counter or images.

2. **`8c15a31` — Phase 2: HTML structure for inputs**
   - Added semantic HTML in `index.html` for the header, two sequence textareas (`seq1`, `seq2`), scoring inputs (`match`, `mismatch`, `gap`), algorithm dropdown (`algorithm`), **Align** button (`align-btn`), and empty `#result-area` section.
   - How to check it: You should see labeled inputs for Sequence 1 and Sequence 2, Match (`1`), Mismatch (`-1`), Gap (`-2`), an algorithm dropdown (`Needleman-Wunsch (global)` / `Smith-Waterman (local)`), and an **Align** button (unstyled at that commit).

3. **`4d50b2d` — Phase 2: CSS dark theme and layout**
   - Created `style.css` with `:root` theme variables, centered `900px` layout, card sections, side-by-side CSS Grid for sequences, Flexbox scoring row, styled dark inputs, teal **Align** button, monospace textareas, and a single `600px` mobile media query; updated the second sequence placeholder to `GCATGCT`.
   - How to check it: The page shows a dark navy theme with rounded cards, two sequence boxes side by side on desktop (stacked below `600px`), scoring inputs in one row, and a teal **Align** button that goes full-width on mobile.

4. **`2218bf7` — Phase 2: color-coded base preview**
   - Added base color CSS variables (`A`, `T`, `G`, `C`, `U`, gap `-`), `.base` tile styles, `#preview1` / `#preview2` divs and legend row in `index.html`, and created `main.js` with `cleanSequence`, `renderPreview`, live `input` listeners, and invalid-character warnings.
   - How to check it: Typing `GATTACA` or `GCATGCT` shows colored letter tiles under each textarea; typing a letter like `X` shows a neutral dashed tile and `Invalid character: X` beneath the preview.

5. **`6ac4abb` — Phase 2: fix preview, render on page load**
   - Changed the script tag in `index.html` to `/main.js` and wrapped preview initialization in `initPreviews()` with a `DOMContentLoaded` readiness check so previews render once on load as well as on typing.
   - How to check it: Reload `http://localhost:5173/` when text is already present in either textarea and the colored tiles should appear right away without needing to type first.

6. **`d9a8bda` — Phase 3: Needleman-Wunsch matrix logic**
   - Created `alignment.js` exporting `needlemanWunsch(seq1, seq2, match, mismatch, gap)` returning `{ matrix, score }`, and added temporary console checks in `main.js` (removed in Phase 4).
   - How to check it: Verified via Node (and console logs at that commit): `("GATTACA", "GCATGCT", 1, -1, -2)` gave score `-1`, `("A", "T", 1, -1, -2)` gave `[[0,-2],[-2,-1]]` with score `-1`, and `("GAT", "GAT", 1, -1, -2)` gave score `3`.

7. **`46733c7` — Phase 4: render matrix on page**
   - Removed the temporary console logs from `main.js`, wired `#align-btn` to run `needlemanWunsch` (showing an error if either sequence is empty and `"Smith-Waterman coming soon"` if Smith-Waterman is selected), added `renderMatrix` to build a horizontally scrollable `<table>` with colored base headers, and showed the final score above the table.
   - How to check it: Enter `GATTACA` and `GCATGCT` and click **Align** — you should see `Final score: -1` above a dark-themed monospace scoring table that scrolls sideways on narrow screens.

8. **`0788e41` — Phase 5: traceback and aligned result**
   - Extended `needlemanWunsch` in `alignment.js` to trace back from bottom-right to `[0, 0]` and return `{ matrix, score, alignedSeq1, alignedSeq2, path }`; added `renderAlignment` in `main.js` to display the aligned tile rows, `|` match markers, gray gap tiles, and match/mismatch/gap counts below the matrix.
   - How to check it: Click **Align** with `GATTACA` and `GCATGCT` — below the matrix you should see the aligned sequence rows with `|` under matches and a summary line showing Matches, Mismatches, and Gaps.

9. **`7626c78` — Phase 5: colored match cells and wave animation**
   - Added `.cell-match` and `data-base` attributes in `renderMatrix`, soft `color-mix()` tints per base in `style.css`, a diagonal `@keyframes cell-pop` wave capped at `1500ms`, a delayed fade-in on the Aligned Sequences section, and `@media (prefers-reduced-motion: reduce)` support.
   - How to check it: Click **Align** — cells where the row and column letters match should have a soft colored tint, the grid should pop in as a diagonal wave from top-left to bottom-right, and **Aligned Sequences** should fade in afterwards.

10. **`60b93f8` — Phase 6: reactive animated background**
    - Added `<canvas id="bg-canvas">` in `index.html`, styled it fixed behind the cards in `style.css`, created `background.js` (`initBackground`, `updateBackground`, `pulseBackground`) reading colors from CSS variables, with 20 ambient teal orbs, a 120-orb cap, smooth fade-in/fade-out, 1-second pulse on matched bases, `document.hidden` pause, and reduced-motion static rendering; wired it into `main.js`.
    - How to check it: Look behind the cards for faint drifting teal orbs; typing letters adds/removes softly glowing base-colored orbs, clicking **Align** pulses the matched bases for about 1 second, and switching browser tabs pauses the loop.

11. **`e643aa1` — Phase 6: glowing traceback path**
    - Added `data-row` and `data-col` attributes to matrix cells in `renderMatrix`, applied `.cell-path` with staggered `--path-delay` values in traceback order (capped at `2000ms` extra after the wave), added `@keyframes path-glow` with a `2px` cyan border/shadow glow that stays lit, moved the **Aligned Sequences** fade-in after the last path cell glows, and added instant glow for reduced motion.
    - How to check it: Click **Align** with `GATTACA` vs `GCATGCT` (8 diagonal cells light up from bottom-right to top-left) or `GAT` vs `GT` (4 path cells light up and the aligned result shows `GAT` over `G-T`).

12. **`ec20a19` — Phase 7: micro-interactions** *(committed, needs visual check)*
    - Added `@keyframes card-in` staggered load animation on `header` and cards, `.tile-pop` animation only for newly typed preview tiles (tracked via `previousPreviewLengths`), **Align** button hover lift / active press / `:focus-visible` outline, `countUp(element, target, duration = 800)` for the final score (supports negative numbers), and reduced-motion fallbacks.
    - How to check it: Refresh `http://localhost:5173/` to see the header and cards slide/fade in one after another; type a new letter to see only the new tile pop; hover/click/tab to **Align** for lift, press, and cyan focus ring; click **Align** to watch the final score count up smoothly from `0`. *(Status: committed, needs visual check in your browser because automated Chrome testing is unavailable without remote debugging enabled.)*

13. **Phase 8: app shell with navigation and landing page**
    - Added a sticky top navigation bar (`Home` and `New Analysis`), a landing page (`#page-home`) with hero copy, a **Start New Analysis** link button, a gently floating inline SVG DNA double helix colored with base CSS variables, and 4 feature cards with `Ready` / `Coming soon` badges; wrapped the existing tool in `#page-analysis`; and added a hash router in `main.js` using `hidden`, `aria-current="page"`, `document.title` updates, and heading focus management (`tabindex="-1"`).
    - How to check it: Open `http://localhost:5173/` — you should see the sticky top bar, hero with floating DNA helix, and 4 feature cards (4 columns on desktop, 2 on tablet, 1 on phone). Click **Start New Analysis** or **New Analysis** to switch to `#analysis` (teal underline moves to the active link, tab title updates, and the existing tool works identically). Try visiting `#unknown` to confirm it falls back to Home.

14. **Phase 8b: light theme redesign**
    - Moved the previous dark palette into `:root[data-theme="dark"]` and added a bright SaaS-style light theme on `:root` with Inter font, WCAG AA contrast colors, white cards with soft shadows, royal-blue buttons/active underline/traceback glow, a sticky white nav bar with a small DNA icon, a pale-blue hero with a decorative molecular network SVG and a JS-generated ~420px 3D-depth DNA double helix, pale-blue icon squares on feature cards, and updated `background.js` to use normal (`source-over`) blending with `0.22` max opacity.
    - How to check it: Refresh `http://localhost:5173/` — the page should show a bright pale-blue-to-white theme, sticky white nav bar with DNA icon, large floating 3D-feel helix beside the navy/royal-blue hero heading, subtle molecular dots/lines behind it, and 4 crisp white icon cards; switch to **New Analysis** and click **Align** with `GATTACA` / `GCATGCT` to confirm white matrix cells, readable tinted match cells, bold numbers with royal-blue glowing traceback border, and very soft background orbs that never interfere with text.

15. **Phase 8c: premium home hero with live preview**
    - Removed the DNA helix and boxed hero panel on Home; stripped Home text down to `"Sequence alignment, made visible."` (royal-blue gradient), one subtitle line, and the **Start New Analysis** button; replaced the feature cards with 4 compact icon+title+badge tiles (no descriptions); added a faint dot grid and soft blue glow behind the new `preview.js` live looping Needleman-Wunsch matrix card (`GATTACA` vs `GATACA`) with wave → path glow → hold → fade-out loop, `document.hidden` and `IntersectionObserver` pausing, and static reduced-motion state.
    - How to check it: Open `http://localhost:5173/` — the hero sits directly on the faint dotted pale-blue background with the floating white matrix card on the right (real `GATTACA` vs `GATACA` scores filling in a diagonal wave, glowing traceback path, holding 2s, fading out, and repeating). Scroll away or switch tabs to confirm it pauses cleanly, resize below `800px` to see the preview move under the text, and check that **New Analysis** is unchanged.

16. **Phase 9: odometer score and text decode**
    - Replaced `countUp` with `renderOdometer(container, value)` using vertical `0–9` digit strips rolled via `translateY(-N * 1em)` with right-to-left `80ms` stagger (supports negative and multi-digit scores, hidden from screen readers with `.sr-only` final text); added left-to-right text-decode scrambling (`A/T/G/C` every `50ms`, locked within ~`1.2s`) on the **Aligned Sequences** tiles after the path glow finishes, clearing all timers on re-align; hid the empty `#result-area` card until the first click; and added reduced-motion instant states.
    - How to check it: Open **New Analysis** — confirm there is no empty white card below the **Algorithm** card before clicking **Align**. Enter `GATTACA` and `GCATGCT` (or values producing negative/multi-digit scores like `GATTACA` vs `GATTACA` = `7` or longer sequences) and click **Align**: the Final Score should roll smoothly like a mechanical odometer from right to left, and after the traceback glow finishes, the aligned sequence tiles should scramble from gray and lock into their real colored bases left to right. Click **Align** twice quickly to verify timers never overlap.

17. **Phase 10: toast stack and checkmark draw**
    - Created `toast.js` exporting `showToast({ type, title, message, duration = 4000 })` with a bottom-right (bottom-center on mobile) notification stack capped at `3` toasts, collapsed depth stacking (`--index` / `transform` / `opacity`), hover/focus expansion with timer pause, slide-up enter / slide-right exit transitions, `role="alert"` for errors, `pathLength="1"` SVG circle/checkmark/X draw animations, and reduced-motion instant icons. Triggered a success toast after alignment decode finishes and added a **Copy alignment** button with clipboard API + fallback.
    - How to check it: Run an alignment on **New Analysis** — after the decoded sequences finish locking, a white toast with a self-drawing green circle + checkmark pops up at the bottom-right showing the real score, matches, mismatches, and gaps. Click **Copy alignment** 2–3 times quickly to see the toasts stack behind each other (max 3), hover over the stack to fan them out and pause auto-dismiss, and press `×` to slide one out.

18. **Phase 11: theme toggle with dark mode wipe**
    - Rebuilt `:root[data-theme="dark"]` with a refined navy palette (`#0B1220` / `#111A2E` / `#16223A` / `#4F7DF3` with AA-contrast `#081020` button text and `#6B93FF` accent text, translucent base tints, cyan traceback glow, and `color-scheme: dark`), eliminated hardcoded light colors across every component, added a pre-paint inline `<head>` script in `index.html` to prevent theme flash (persisted in `localStorage` with `prefers-color-scheme` fallback), added a sun/moon toggle button with View Transitions circular `clip-path` wipe from the button center, and updated `background.js` to listen for `themechange` and switch between additive (`lighter`, max `0.35`) in dark and normal (`source-over`, max `0.22`) in light without restarting the loop.
    - How to check it: Click the moon icon in the top-right nav bar — a smooth circular wipe should expand from the button across the entire page into dark mode (with the icon rotating/scaling to a sun). Check both **Home** and **New Analysis** (live preview card, matrix, match cells, path glow, odometer, aligned tiles, inputs, toasts, and ambient canvas orbs), then refresh the page to confirm zero flash of the wrong theme.

19. **`0501df4` — Phase 12: Smith-Waterman local alignment and tests**
    - Exported `smithWaterman(seq1, seq2, match, mismatch, gap)` from `alignment.js` (0-floored cells, max-score `endCell`, traceback stopping at `0`, `startCell`, empty result on score `0`), wired it into `#align-btn` with `endCell` highlight, 1-based aligned positions, friendly zero-score message, updated the Home tile to **Global and local alignment** (`Ready`), added `"test": "node --test"` in `package.json`, and wrote 6 passing unit tests in `tests/alignment.test.js`.
    - How to check it: Select **Smith-Waterman (local)** with `TGTTACGG` / `GGTTGACTA` (`3, -3, -2`) and click **Align** — score rolls to `13`, the highest cell gets an extra green outline, the local path glows, and the aligned result shows `GTT-AC` over `GTTGAC` with positions. Try `AAAA` / `TTTT` (`1, -1, -2`) to see `"No local similarity found with these settings."`. Run `npm test` to confirm all 6 tests pass.

20. **`fa58a98` — Phase 12: results stat cards**
    - Added a staggered 6-card summary row above the matrix (`Score` odometer, `Identity %` to one decimal, `Length`, `Matches`, `Mismatches`, `Gaps`) using `tabular-nums` and theme-aware raised surfaces, and removed the duplicate `Matches / Mismatches / Gaps` summary line and old standalone score line.
    - How to check it: Click **Align** — 6 crisp cards fade and rise smoothly above the matrix (Score rolling via odometer), adapting cleanly between light and dark themes (`6` columns on desktop, `3` on tablet, `2` on phone) with no duplicate summary line below.

21. **`c177408` — Phase 12: example chips**
    - Added 5 keyboard-accessible pill buttons (`Identical`, `One gap`, `Mismatches`, `Local hidden match`, `RNA pair`) above the sequence textareas on **New Analysis** that fill both sequences, scoring inputs, and algorithm, update the colored previews and canvas orbs, and show an `"Example loaded"` info toast.
    - How to check it: Click **Local hidden match** on **New Analysis** — sequences update to `TGTTACGG` / `GGTTGACTA`, algorithm switches to Smith-Waterman, scoring becomes `3, -3, -2`, previews and background orbs update immediately, and a blue info toast appears. Press `Tab` across the chips to confirm clear focus rings.

22. **`9839e0f` — Phase 13: explainCell and tests**
    - Exported `explainCell(result, seq1, seq2, row, col, match, mismatch, gap, mode)` from `alignment.js` returning candidate scores (`diagonal`, `up`, `left`, plus `zero` in local mode), `best`, `chosen` (matching traceback tie-breaking), and initialization explanations for row 0 / col 0; added 4 new unit tests in `tests/alignment.test.js` (`10/10` passing).
    - How to check it: Run `npm test` — all 10 unit tests pass including cell `(1, 1)` and `(1, 2)` explanations for both Needleman-Wunsch and Smith-Waterman.

23. **`5d12720` — Phase 13: step player with explanation panel**
    - Replaced the automatic matrix wave on **New Analysis** with a step player driven by a pure `renderStepState(index)` function: initialization → body cells row by row → traceback path → final step with stat cards, odometer, aligned text decode, and one-time success toast. Added Play/Pause/Replay, Prev, Next, Reset, Skip, speed slider (`0.25x`–`4x`), scrubber with `"Step N of M"`, pulsing active cell with dashed source outlines, readable explanation panel (`aria-live="polite"` only while paused), and reduced-motion jump to the final step.
    - How to check it: Click **Align** — the matrix fills step by step while the active cell pulses and its 3 source cells show dashed outlines; click **Pause**, scrub backward and forward, click **Prev** / **Next**, adjust speed, and confirm the stat cards, odometer, aligned result, and toast appear at the final step.

24. **`096fe68` — Phase 13: explain on hover and keyboard**
    - Added pointer hover, click/tap, and keyboard inspection to the scoring matrix (`role="grid"` with roving `tabindex="0"` on one cell and arrow-key navigation), showing any visible cell's `explainCell` calculation and dashed source outlines in the explanation panel without changing the current step.
    - How to check it: Pause or finish an alignment, hover over (or tap) any revealed matrix cell to inspect its calculation and dashed neighbors, move away to return to the current step, then `Tab` into the matrix and press Arrow keys to move cell-to-cell while watching the explanation panel follow focus.

25. **`3806d44` — Phase 14: history logic and tests**
    - Created `history.js` exporting pure storage-injected helpers (`loadHistory`, `addEntry`, `removeEntry`, `restoreEntry`, `clearHistory`) using key `"av.history.v1"`, versioned JSON, `try/catch` protection with per-storage in-memory fallback, deduplication moving repeats to the top, and a 20-item cap; added 7 unit tests in `tests/history.test.js` (`17/17` total passing).
    - How to check it: Run `npm test` — all 17 tests pass including dedupe, 20-item cap, remove/restore at old index, corrupted JSON, and blocked storage fallback.

26. **`55318f3` — Phase 14: recent analyses list with delete collapse and undo**
    - Extended `showToast` with optional `action: { label, onClick }`, saved completed alignments to `localStorage` on the final step, and added the **Recent analyses** list on **Home** with mini colored base tiles, Global/Local badge, score, identity %, `Intl.RelativeTimeFormat` timestamps (refreshed every minute), empty state, **Clear all**, `grid-template-rows: 1fr → 0fr` delete collapse, 5-second **Undo** toasts, and `prefers-reduced-motion` support.
    - How to check it: Run an alignment on **New Analysis**, return to **Home**, and you should see your card under **Recent analyses** with mini colored tiles and timestamp. Click a card to reopen and re-run it; click the trash icon (hover or Tab to reveal) to watch it collapse smoothly and click **Undo** in the toast to restore it at its old position.

27. **`f93335b` — Phase 14: swipe actions**
    - Added pointer-event horizontal swipe (`touch-action: pan-y`) on each recent-analysis card: drag left past `80px` to snap open and reveal the red **Delete** button, past `140px` to delete immediately with collapse and undo, release earlier to spring back, and tap/click outside to close. Keyboard and trash-button delete remain available.
    - How to check it: On **Home**, drag a history card left slightly and release to watch it spring back; drag past `80px` to reveal **Delete** (click outside to close); drag past `140px` to delete immediately with the **Undo** toast.

28. **`e34269a` — Phase 15: shared samples data and tests**
    - Created `samples.js` as the single source of truth with 8 curated DNA/RNA examples (no scores in descriptions), updated **New Analysis** quick chips to render from `SAMPLES.slice(0, 5)`, and added `tests/samples.test.js` (`19/19` total tests passing).
    - How to check it: Run `npm test` — all 19 tests pass (valid letters, DNA/RNA consistency, numeric scoring, local samples score > 0). Open **New Analysis** to confirm the 5 chips still work identically.

29. **`a1493a9` — Phase 15: sample library page with depth carousel**
    - Added **Sample Library** (`#library`) nav link and page using the existing router, created `carousel.js` displaying all 8 samples with live computed scores & identity %, mini colored base tiles (truncated at 14 letters), **Load in analysis** buttons, CSS 3D depth driven by `--offset` / `--abs`, prev/next arrows, dot indicators, keyboard Left/Right support, `tabindex="-1"` on inactive slide buttons, and flat `scroll-snap` layout for `prefers-reduced-motion`.
    - How to check it: Click **Sample Library** in the nav — you should see the 3D fanned card deck. Click side cards, arrows, dots, or press Left/Right arrow keys to move; click **Load in analysis** on the active card to jump into `#analysis` and run it.

30. **`9893e55` — Phase 15: drag with lift and finishing touches**
    - Added pointer-event drag/swipe (`touch-action: pan-y`) to the carousel track: cards follow the pointer, the active card lifts (`scale(1.04)`, larger soft shadow, subtle `±3deg` velocity tilt), releasing snaps with velocity to the nearest card, and taps under `5px` still trigger clicks and buttons cleanly.
    - How to check it: On **Sample Library**, drag the card track left and right — the active card should lift and tilt slightly with your motion and settle smoothly onto the nearest card when released. Quick-click **Load in analysis** to confirm taps still work without dragging, and resize to phone width (`80vw` cards, no page-level horizontal scroll).

31. **`01d6ece` — Phase 16: compareAlignments and tests**
    - Exported `compareAlignments(seq1, seq2, match, mismatch, gap)` from `alignment.js` returning `{ global, local, summary }` (including `region`, `coverage`, and `localAtLeastGlobal`), and added 5 unit tests in `tests/alignment.test.js` (`24/24` passing).
    - How to check it: Run `npm test` — all 24 tests pass, verifying global vs local scores, regions, coverage fractions, zero-region cases, and `localScore >= globalScore` across samples.

32. **`a8fe795` — Phase 16: compare mode UI**
    - Added **Compare both (global and local)** to the algorithm dropdown, rendering a summary card above two responsive side-by-side panels (2 columns at `1000px+`, stacked below) with compact stat cards, odometer scores, glowing traceback matrices (hidden when `len1 * len2 > 2500`), aligned base tiles, **Open in step player** buttons, zero-similarity handling, and a completion toast.
    - How to check it: Select **Compare both (global and local)** with `TGTTACGG` / `GGTTGACTA` (`3, -3, -2`) and click **Align** — you should see the summary card above both panels with Global score `4` and Local score `13`, glowing paths, and working **Open in step player** buttons.

33. **`308ff2b` — Phase 16: coverage bars and compare sample**
    - Added two horizontal coverage bars (`scaleX` transform animation from left, `aria-label` descriptions) inside the compare summary card showing the local region inside Sequence 1 and Sequence 2, and added the **Global vs local** (`algorithm: "both"`) sample to `samples.js` with full `"both"` support in `carousel.js` (**Compare** badge + `"Global 4, Local 13"`), `main.js`, and `tests/samples.test.js`.
    - How to check it: Open **Sample Library**, navigate to **Global vs local**, verify the **Compare** badge and `"Global 4, Local 13"` readout, and click **Load in analysis** — Compare mode opens with two animated blue coverage bars showing `positions 2 to 6` of Sequence 1 and `positions 2 to 7` of Sequence 2.

34. **Release 0.2.0 (`v0.2.0`)**
    - Verified clean production build (`npm run build` + `npm run preview`, HTTP 200), completed accessibility and metadata pass (skip-to-content link, `#main-content`, dark danger contrast fixed from `2.69:1` to `6.29:1`, DNA SVG favicon, meta description, Open Graph tags, dual `theme-color` meta tags), added `README.md` and MIT `LICENSE` (Vikas), and updated `package.json` to version `0.2.0`.
    - How to check it: Run `npm test` (24/24 pass) and `npm run build` (clean bundle); preview `dist/` with `npm run preview`, press `Tab` on load to reveal **Skip to main content**, check the DNA favicon in the tab, and review `README.md` and `LICENSE`.

35. **`b2423bf` — Phase 17: sequence parsing and validation with tests**
    - Created `sequences.js` (`MAX_LENGTH = 2000`, `parseFasta`, `detectType`, `validateForAlignment`, `convertToDna`, `convertToRna`), wired validation into **Align** (inline errors, warning banner with **Convert both to DNA** above the button), and added 13 unit tests in `tests/sequences.test.js` (`37/37` passing).
    - How to check it: Paste `GATTACA` and `GAUUACA` and click **Align** — a yellow warning banner appears above **Align** with **Convert both to DNA**; try `MKTVRQ` to see `"Protein sequences are not supported yet"`.

36. **`198661e` — Phase 17: FASTA upload and long alignment view**
    - Added **Load FASTA file** buttons (`.fasta,.fa,.fna,.txt`), drag-and-drop highlighting, `>1 MB` rejection, multi-record `<dialog>` picker with radio list, record metadata captions with clear `(×)` button, paste detection for `>` headers, privacy note, long-sequence matrix skipping (`len1 * len2 > 2500`), wrapped 60-column colored block alignment view (`> 120` columns), and updated the Home tiles (**FASTA upload** Ready, **Reports and export** Ready).
    - How to check it: Click **Load FASTA file** or drop/paste a FASTA file into either box (multi-record files open the picker dialog); check the metadata caption below the box and the `"Loaded X (N letters)"` toast.

37. **`0ce469a` — Phase 17: export report and CSV**
    - Created pure `export.js` (`csvEscape` with formula-injection protection, `buildTextReport`, `buildSummaryCsv`, `buildMatrixCsv`), added the **Export** button group (**Download report (.txt)**, **Download summary (.csv)**, **Download matrix (.csv)** disabled when hidden) with Blob downloads, compare-mode dual-matrix downloads, `"Report downloaded"` toast, and 5 unit tests in `tests/export.test.js` (`42/42` passing).
    - How to check it: Run an alignment and click **Download report (.txt)**, **Download summary (.csv)**, and **Download matrix (.csv)** — each downloads immediately with the dated filename and a checkmark toast.

38. **Mobile pass (`cce44ea`, `f8c10ed`, `0fb44fe`)**
    - Added dev-only overflow checker `scripts/check-overflow.mjs` (widths `360`, `390`, `768`, `1024`, light & dark; screenshots saved to git-ignored `.overflow-screenshots/`), fixed flex/grid overflow root causes (`min-width: 0`, `max-width: 100%`, `overflow-wrap: anywhere` — no `overflow-x: hidden` on `body`), added shared `matrix-scale.js` (`ResizeObserver`, `--cell-size` clamped `26px–56px`, sticky header/row labels, `"Swipe to see more"` hint), and upgraded mobile touch ergonomics (`44px` hit targets, `16px` inputs to prevent iOS zoom, full-width sliders, `100dvh`, safe-area toast sizing, brand text hidden under `420px`).
    - How to re-run the overflow check: install Playwright once (`npm install -D playwright && npx playwright install chromium`), start `npm run dev`, then run `node scripts/check-overflow.mjs`. *(Note: Playwright / headless Chrome is not installed in this environment, so automated screenshots could not be generated here.)*

39. **`7ccee0f` — Phase 18: scoring functions and BLOSUM62 with tests**
    - Created `blosum62.js` exporting `BLOSUM62`, `BLOSUM62_ORDER`, and `blosum62Score(a, b)` (including `X`, with `X-X = -1`), generalized `alignment.js` with `needlemanWunschWith`, `smithWatermanWith`, `classifyColumn`, and flexible `explainCell` / `compareAlignments` signatures (keeping all existing nucleotide signatures intact), and added `tests/blosum62.test.js` (`46/46` passing).
    - How to check it: Run `npm test` — verifies symmetry, diagonal/spot values, `MKTAYIAKQR` vs `MKTAYLAKQR` = `47`, `MKTAYDAKQR` = `42`, `MKTAYAKQR` = `41`, `GSMKTAYIAKQRQISFVK` vs `MKTAYIAKQRQ` (global `26`, local `54`), and `HEAGAWGHEE` vs `PAWHEAE` (global `12`, local `25`).

40. **`9355ab3` — Phase 18: sequence type selector and validation**
    - Updated `sequences.js` to accept `X` in the amino-acid alphabet and added `typeOption` (`auto`, `DNA`, `RNA`, `protein`) to `validateForAlignment` (detecting mixed DNA/protein in auto, allowing `ACGT` as protein when selected, listing invalid protein letters and mentioning unsupported `B, Z, J, O, U`), plus the accessible **Auto / DNA / RNA / Protein** segmented control with live `"Detected: ..."` badge.
    - How to check it: Switch the segmented control with mouse or Arrow keys; try mixing `GATTACA` and `MKTVRQ` in **Auto** to see the different-types error, then try `ACGT` in **Protein** mode.

41. **`e409c1e` — Phase 18: protein UI, colors and results**
    - Added `colors.js` with kind-aware residue group classes (AA contrast in light & dark), hid Match/Mismatch in protein mode with a `"Substitution matrix: BLOSUM62"` chip, `"Linear gap penalty"` helper, auto gap default (`-2` ↔ `-4`), expandable `<details>` **View BLOSUM62 matrix** heat-colored 20×20 table, `.cell-similar` dotted tints, `|` and `:` match markers, 8 protein stat cards (adding **Similarity %** and **Similar**), protein step-player explanations, optional `kind`/`matrix` history fields with `Protein` badge, extended summary CSV/report exports, and updated Home tile #3 to **DNA, RNA and protein** (`Ready`).
    - How to check it: Open **New Analysis**, switch to **Protein**, expand **View BLOSUM62 matrix**, align `MKTAYIAKQR` vs `MKTAYLAKQR` (score `47`, `:` marker under `I/L`, 8 stat cards, protein explanation), then check **Home** Recent analyses for the `Protein` badge.

42. **Phase 18: protein samples and docs**
    - Added 5 curated protein samples to `samples.js` (**Similar swap**, **Radical swap**, **Missing residue**, **Tag removed**, **Textbook pair**), updated `carousel.js` (**Protein** badge, `"BLOSUM62, gap -4"`, live BLOSUM62 scores) and `tests/samples.test.js` (`48/48` passing).
    - How to check it: Open **Sample Library** and browse to the 5 protein cards — verify live scores **47**, **42**, **41**, **Global 26, Local 54**, and **Global 12, Local 25**, and click **Load in analysis** to run any of them.

43. **`d54343b` — Phase 19: Learn page shell**
    - Added the `#learn` route, **Learn** nav link, `"How it works"` link on Home, `scaleX` reading-progress bar, sticky pill navigation with `IntersectionObserver` active-pill tracking, and 6 `<section>` containers with fade-up reveal.
    - How to check it: Open **Learn**, scroll through the page, confirm the top progress bar fills smoothly, the active pill updates, and clicking a pill jumps to its section.

44. **Phase 19: interactive Learn page widgets, tests and overflow check**
    - Created pure `learn.js` (`scoreManual`, `gapPlacementScores`, `scoringExperiment`, `GLOSSARY`, `buildQuiz`), `learn-ui.js` (`initLearnWidgets` for all 6 sections: **Align by hand**, compact embedded **GAT vs GT** step player, **Scoring experiment**, **BLOSUM62 substitution explorer**, 10-term **Glossary**, and 5-question computed **Quick quiz**), and `tests/learn.test.js` (`54/54` passing). Added `#learn` to `scripts/check-overflow.mjs`.
    - How to check it: Open **Learn**, move the gap slider on `GATTACA` vs `GATACA` to reach score `4`, play the `GAT` vs `GT` step demo, drag the **Gap** slider in Section 3 to watch gaps appear/disappear, test `I to L` / `I to D` / `W to W` in Section 4, read the glossary, and complete the 5-question quiz.

45. **`e1331ec` — Phase 20: fix learn page navigation and borders**
    - Wrapped the Learn pill links inside `.learn-pill-scroller` inside the rounded bordered `.learn-pill-nav` (`overflow: hidden`) to eliminate the clipped border and native horizontal scrollbar, tightened pill sizing at `>= 1080px` so all 6 fit on one row, added dynamic scroll fade masks (`fade-left`/`fade-right`) and smooth active/focus scrolling into view, hid native scrollbars on other small horizontal scrollers (`.nav-links`, `.hand-board`, reduced-motion `.carousel-track`), and enlarged the `YOUR SCORE` number in **Align by hand** to `2rem` bold `tabular-nums`.
    - How to check it: Open **Learn** on desktop (`>= 1080px`) to confirm all 6 pills sit in one row with no scrollbar or clipped border; narrow to `360px` and scroll the pills to verify soft fade edges and no visible native scrollbar.

46. **Phase 20: seven accent colors**
    - Added `accents.js` (**Blue**, **Violet**, **Teal**, **Emerald**, **Amber**, **Rose**, **Graphite**), `color-utils.js` (`contrastRatio` WCAG 2.1 formula), and `tests/accents.test.js` (verifying 7 unique valid accents and `>= 4.5:1` contrast in both themes). Defined `:root[data-accent]` and `:root[data-theme="dark"][data-accent]` CSS tokens with `color-mix()` derived values, set `accent-color: var(--primary)`, extended the pre-paint `<head>` script for `av.accent`, added the keyboard-accessible palette popover with 7 round `44px` swatches + checkmark draw + **Reset to Blue** + View Transitions circular wipe (`450ms`), wired `accentchange` in `background.js`, and extended `scripts/check-overflow.mjs` with `amber` dark / `violet` light / open popover checks.
    - How to check it: Click the colored-dots palette icon in the top nav, pick any accent in light or dark mode (circular wipe from the clicked swatch), confirm buttons, nav underline, sliders, traceback path, and ambient orbs update while DNA/RNA/protein colors stay unchanged, then refresh to verify persistence.

47. **Release 1.0.0 (`v1.0.0`)**
    - Ran final regression checks (`npm test` 57/57, `npm run build`, `npm audit --omit=dev` 0 vulnerabilities), self-hosted Inter Variable (`@fontsource-variable/inter`, latin subset only, `48.36 kB` woff2), removed Google Fonts links, added `<noscript>`, added `vercel.json` security & cache headers, added `og:site_name` and `twitter:card` metadata, added `.github/workflows/ci.yml` (Node 20), updated `package.json` to `1.0.0` (MIT), and refreshed `README.md`.
    - How to check it: Run `npm test` (57/57 pass), `npm run build`, and `npm run preview`, verify zero external font requests in DevTools Network tab, and review `README.md`, `LICENSE`, `vercel.json`, and `.github/workflows/ci.yml`. *(Automated Playwright overflow, Lighthouse, and headless Chrome screenshot capture could not run in this environment.)*

48. **Live (`v1.0.0` + final cleanup)**
    - **Live site**: `https://alignment-visualizer.vercel.app`
    - **Repository**: `https://github.com/vikasdev07123/alignment-visualizer`
    - Added live link and CI/MIT/Live badges to `README.md`, canonical/Open Graph/Twitter metadata to `index.html`, `homepage`/`repository`/`bugs` to `package.json`, `public/robots.txt`, and `public/sitemap.xml` (`71322d0`). Removed unused Vite starter files `src/main.js` and `src/style.css` (`48dd436`). Verified zero `console.log`/`console.table`/`console.debug` calls in production code.

49. **`f0574b0` — Phase 21: hamburger menu and popover fix**
    - Replaced inline nav links below `900px` with a `44px` hamburger button (`#menu-toggle`, bars morph to `X` with transforms) and a right-side accessible drawer (`role="dialog"`, `aria-modal="true"`, focus trap, `inert` background, scroll lock without shift, swipe-right close, auto-close on route/resize, inline Appearance switch & 7 swatches, GitHub link, version, and install slot). Fixed the desktop accent popover to auto-close `300ms` after selection, on outside click, `Esc`, and page scroll. Added hide-on-scroll-down / show-on-scroll-up header behavior driving `--header-offset` for the Learn pill nav.
    - How to check it: Shrink the window below `900px`, tap the hamburger icon, verify focus stays trapped, swipe right or press `Esc` to close, and scroll down/up to see the header hide/reappear smoothly.

50. **`d961644` — Phase 21: phone layout polish and sticky action bar**
    - Tightened mobile spacing (`16px` padding, `20px` gaps), switched Home feature tiles to a `2×2` grid on phones, removed mobile tap highlights with clear `:active` feedback, ensured `>= 44px` touch targets, and added a phone-only sticky bottom **Align** bar on **New Analysis** that hides when typing or when results are visible and lifts toasts above it.
    - How to check it: Open **New Analysis** at `360px` wide — the sticky **Align** bar stays at the bottom until you focus a sequence box or scroll to the results; open **Home** to see the `2×2` feature tile grid.

51. **`be3b516` — Phase 21: shareable analysis links**
    - Created pure `share.js` (`encodeAnalysis`, `decodeAnalysis` with strict validation, `-20..20` clamping, `2000`/`5000` length caps, safe defaults, and no HTML injection), added `tests/share.test.js` (`63/63` passing), wired URL loading on startup with `"Shared analysis loaded"` / `"That link is not valid"` toasts, and added a **Share** button inside the export group (`navigator.share` with clipboard fallback and `copyText`).
    - How to check it: Run an alignment, click **Share**, paste the copied URL into a new tab — it opens **New Analysis**, fills the fields, and runs automatically.

52. **Phase 21: installable offline app and docs (`v1.1.0`)**
    - Added `vite-plugin-pwa` (`registerType: 'prompt'`), `vite.config.js`, `scripts/make-icons.mjs` (`sharp`), generated `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, and `apple-touch-icon.png`, linked manifest and Apple touch icon in `index.html`, added update/offline toast prompts and `beforeinstallprompt` / `appinstalled` / iOS Safari hint in the drawer, added `no-cache` headers for `/sw.js` and `/manifest.webmanifest` in `vercel.json`, bumped `package.json` to `1.1.0`, and documented install/offline usage in `README.md`.
    - How to check it: Run `npm run build` and `npm run preview`, inspect `dist/manifest.webmanifest` and `dist/sw.js`, and install the app on desktop/Android (or iPhone Safari via Share → Add to Home Screen). *(Automated headless browser offline/SW verification could not run in this environment.)*

53. **Mobile fixes (`v1.1.1`)**
    - Root-caused and fixed the mobile header bugs (`0721d3b`): moved the single `@media (max-width: 899px)` rule **after** `.nav-links` (previously overridden by the later `.nav-links { display: flex }`), removed `.top-nav { flex-wrap: wrap }`, obsolete `.nav-links` phone rules, and `.nav-brand span { display: none }`, kept the full brand name from `340px` up (ellipsis if needed) and `Alignment` under `340px`, switched drawer theme control to `role="switch"` / `aria-checked` labeled `"Dark mode"`, added `MOBILE_BREAKPOINT = 900` constant in `main.js`, closed the desktop popover on route change and drawer open (and blocked opening under `900px`), and removed the stale `top: 98px` override on `.learn-pill-nav`. Added `scripts/check-mobile.mjs` (`npm run check:mobile`) and bumped version to `1.1.1`.
    - How to check it: Resize across `899px`/`900px` and `339px`/`340px`, verify only brand + hamburger appear under `900px`, open the drawer and toggle **Dark mode**, scroll on **Learn** to confirm pills hug the header cleanly, and run `npm run check:mobile` locally (requires Playwright).

## Files

- `index.html` — Page structure and semantic markup: pre-paint theme script, background canvas, sticky nav with theme toggle, Home hero with live preview card and 4 tiles, New Analysis tool with example chips, sequence textareas with preview divs and legend, scoring inputs, algorithm dropdown, **Align** button, and `#result-area`.
- `style.css` — All visual styling and CSS animations: `:root` light theme and `:root[data-theme="dark"]` palette, View Transitions wipe rules, responsive layouts, `.base` tiles, stat cards, example chips, matrix table, animations, toast stack, and `prefers-reduced-motion` rules.
- `main.js` — UI controller: sequence cleaning, incremental previews, invalid-character warnings, theme toggle + circular wipe, background syncing, hash router, example chip loader, **Align** handler (global & local), stat cards, odometer, matrix/alignment DOM rendering, text decode, copy button, and toast triggers.
- `preview.js` — Home hero live matrix preview module: computes `needlemanWunsch('GATTACA', 'GATACA', 1, -1, -2)`, loops wave → path glow → hold → fade-out, and pauses when hidden, off-screen (`IntersectionObserver`), or when `prefers-reduced-motion` is enabled.
- `toast.js` — Toast notification stack module: exports `showToast({ type, title, message, duration })` with max-3 collapsed/expanded stacking, hover/focus timer pause, `aria-live` / `role="alert"` accessibility, and `pathLength="1"` SVG draw icons.
- `alignment.js` — Alignment algorithm module: exports `needlemanWunsch` (global), `smithWaterman` (local), and `explainCell` (per-cell candidate calculation and winner).
- `history.js` — Recent analyses storage module: exports `loadHistory`, `addEntry`, `removeEntry`, `restoreEntry`, and `clearHistory` with versioned JSON, deduplication, 20-item cap, and in-memory fallback.
- `blosum62.js` — Exact BLOSUM62 substitution matrix (20 standard amino acids plus `X`) and `blosum62Score(a, b)`.
- `colors.js` — Kind-aware sequence letter color helper (`getLetterClass`, `getLetterColorVar`) separating DNA/RNA colors from protein residue groups.
- `samples.js` — Shared single source of truth exporting 14 curated DNA, RNA, and protein alignment examples.
- `carousel.js` — Sample Library 3D depth carousel module with live computed scores/identity, keyboard/ARIA accessibility, and pointer-event drag with lift.
- `sequences.js` — FASTA parsing, sequence type detection, DNA/RNA conversion, and alignment validation (`MAX_LENGTH = 2000`).
- `export.js` — Pure report and CSV export builders with spreadsheet formula-injection protection (`csvEscape`, `buildTextReport`, `buildSummaryCsv`, `buildMatrixCsv`).
- `tests/alignment.test.js` — Unit tests for `needlemanWunsch`, `smithWaterman`, `explainCell`, and `compareAlignments`.
- `tests/history.test.js` — Unit tests for `history.js` using a fake in-memory storage.
- `tests/samples.test.js` — Validation and algorithm smoke tests for `samples.js`.
- `tests/sequences.test.js` — Unit tests for `parseFasta`, `detectType`, `validateForAlignment`, and converters.
- `tests/export.test.js` — Unit tests for `csvEscape`, `buildTextReport`, `buildSummaryCsv`, and `buildMatrixCsv`.
- `learn.js` — Pure logic for the Learn page (`scoreManual`, `gapPlacementScores`, `scoringExperiment`, `GLOSSARY`, `buildQuiz`).
- `learn-ui.js` — DOM widgets for the 6 interactive Learn page sections (`initLearnWidgets`).
- `tests/learn.test.js` — Unit tests for `learn.js`.
- `accents.js` — Shared definitions for the 7 theme accent colors (`Blue`, `Violet`, `Teal`, `Emerald`, `Amber`, `Rose`, `Graphite`).
- `color-utils.js` — WCAG 2.1 relative luminance and `contrastRatio(hexA, hexB)` helper.
- `tests/accents.test.js` — Unit tests validating accent data and WCAG AA contrast ratios in light and dark themes.
- `background.js` — Ambient canvas animation module: exports `initBackground()`, `updateBackground(seq1, seq2)`, and `pulseBackground(bases)` using CSS variable colors, `requestAnimationFrame`, `devicePixelRatio` cap, `document.hidden` pause, and reduced-motion support.
- `package.json` / `package-lock.json` — Vite project configuration and locked dev dependency (`vite`).
- `.gitignore` — Excludes `node_modules`, `dist`, logs, and editor files from Git.
- `public/favicon.svg` — Browser tab icon referenced by `index.html`.
- `public/robots.txt` / `public/sitemap.xml` — Crawler guidance pointing to the live Vercel home URL.

## Known Limits

- **Protein uses BLOSUM62 only (no PAM, no other matrices); linear gap penalty only; B, Z, J, O and U not supported in protein mode.**
- **Maximum 2000 letters per sequence; IUPAC nucleotide ambiguity codes such as N are not supported yet.**
- **Compare runs are not saved in history**: only single global and local runs are stored in `localStorage`.
- **Shared links contain the sequences in the URL**: long alignments over 2,000 URL characters cannot be shared via link.
- **Offline mode caches the app, not your history across devices**: recent analyses remain stored locally in each browser's `localStorage`.
- **Manual visual check / Lighthouse / Playwright / `public/og-image.png` pending**: headless Chrome and Playwright are not installed in this environment.

## Motion Checklist

Tracking the 10 transitions from the reel:

1. **Dark mode wipe** — theme toggle — **done**
2. **Number odometer** — score — **done**
3. **Text decode** — aligned result — **done**
4. **Drag lift** — sample library carousel — **done**
5. **Avatar fan-out** — skipped (no avatars)
6. **Toast stack** — messages — **done**
7. **Swipe actions** — recent analyses — **done**
8. **Checkmark draw** — success toast — **done**
9. **Carousel depth** — sample library — **done**
10. **Delete collapse** — recent analyses — **done**

## Next

- [x] Step 13 app shell (top navigation and landing page, current tool becomes the New Analysis page)
- [x] Smith-Waterman
- [x] Explain-this-cell on hover
- [x] Play, pause and next-step controls
- [x] Results cards
- [x] Recent analyses saved in the browser
- [x] Sample library (one-click example chips)
- [x] Global vs local comparison
- [x] FASTA upload and export
- [x] Protein and BLOSUM62
- [x] README, tests, GitHub and deploy (README and tests done; GitHub/deploy pending)
- [x] C2 Sample Library page (carousel depth, drag lift)
- [x] D global vs local side by side
- [ ] Release (README, accessibility check, GitHub, deploy)
- [x] E FASTA upload and export
- [x] F protein and BLOSUM62
- [x] G Learn Algorithms page
- [ ] Deploy

## Next ideas

- More substitution matrices
- Affine gap penalties
- IUPAC codes
- Shareable result links
- Unit tests for the UI

## How to Run

1. Install dependencies (first time only):
   ```bash
   npm install
   ```
2. Start the Vite development server:
   ```bash
   npm run dev
   ```
3. Open the `http://localhost:5173/` link shown in your terminal. **Never open `index.html` directly as a file (`file:///`)**, because browsers block JavaScript ES modules (`type="module"`) on `file://` URLs.
