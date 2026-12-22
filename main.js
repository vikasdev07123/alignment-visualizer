import { needlemanWunsch, smithWaterman } from './alignment.js';
import { initBackground, updateBackground, pulseBackground } from './background.js';
import { initHeroPreview } from './preview.js';
import { showToast } from './toast.js';

const VALID_BASES = new Set(['A', 'T', 'G', 'C', 'U']);
const SCRAMBLE_CHARS = ['A', 'T', 'G', 'C'];
const previousPreviewLengths = new Map();
let decodeTimers = [];

function clearDecodeTimers() {
  for (const timer of decodeTimers) {
    clearTimeout(timer.id);
    clearInterval(timer.id);
  }
  decodeTimers = [];
}

function trackTimeout(fn, delay) {
  const entry = { id: null };
  entry.id = setTimeout(() => {
    decodeTimers = decodeTimers.filter((t) => t !== entry);
    fn();
  }, delay);
  decodeTimers.push(entry);
  return entry;
}

function trackInterval(fn, interval) {
  const entry = { id: setInterval(fn, interval) };
  decodeTimers.push(entry);
  return entry;
}

function randomBaseChar() {
  return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
}

function applyBaseStyle(tile, char) {
  tile.className = 'base';
  tile.textContent = char;

  if (char === '-') {
    tile.classList.add('base-gap');
  } else if (VALID_BASES.has(char)) {
    tile.classList.add(`base-${char}`);
  } else {
    tile.classList.add('base-invalid');
  }
}

function renderOdometer(container, value) {
  if (!container) {
    return;
  }

  container.innerHTML = '';

  const text = String(value);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Screen readers announce the final score once, never the rolling digit strips.
  const srText = document.createElement('span');
  srText.className = 'sr-only';
  srText.textContent = text;
  container.appendChild(srText);

  const odometer = document.createElement('span');
  odometer.className = 'odometer';
  odometer.setAttribute('aria-hidden', 'true');

  const digitChars = [...text].filter((ch) => ch >= '0' && ch <= '9');
  const totalDigits = digitChars.length;
  const stripsToRoll = [];
  let digitIndex = 0;

  for (const ch of text) {
    if (ch === '-') {
      const sign = document.createElement('span');
      sign.className = 'odometer-sign';
      sign.textContent = '-';
      odometer.appendChild(sign);
      continue;
    }

    if (ch >= '0' && ch <= '9') {
      const targetDigit = Number(ch);
      const win = document.createElement('span');
      win.className = 'odometer-window';

      const strip = document.createElement('span');
      strip.className = 'odometer-strip';

      for (let d = 0; d <= 9; d++) {
        const digitEl = document.createElement('span');
        digitEl.textContent = String(d);
        strip.appendChild(digitEl);
      }

      // Stagger right-to-left: rightmost digit starts at 0ms, next left at 80ms, etc.
      const rightIndex = totalDigits - 1 - digitIndex;
      digitIndex += 1;

      if (reducedMotion) {
        strip.style.transform = `translateY(${-targetDigit}em)`;
      } else {
        strip.style.transform = 'translateY(0em)';
        strip.style.transitionDelay = `${rightIndex * 80}ms`;
        stripsToRoll.push({ strip, targetDigit });
      }

      win.appendChild(strip);
      odometer.appendChild(win);
    }
  }

  container.appendChild(odometer);

  if (!reducedMotion && stripsToRoll.length > 0) {
    // Double rAF guarantees the browser paints translateY(0) before rolling to target.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!container.isConnected) {
          return;
        }
        for (const { strip, targetDigit } of stripsToRoll) {
          strip.style.transform = `translateY(${-targetDigit}em)`;
        }
      });
    });
  }
}

function cleanSequence(text) {
  return text.replace(/\s+/g, '').toUpperCase();
}

function renderPreview(textareaId, previewId) {
  const textarea = document.getElementById(textareaId);
  const preview = document.getElementById(previewId);

  if (!textarea || !preview) {
    return;
  }

  const cleaned = cleanSequence(textarea.value);
  const prevLength = previousPreviewLengths.get(previewId) ?? 0;
  preview.innerHTML = '';

  const invalidChars = [];

  for (let i = 0; i < cleaned.length; i++) {
    const char = cleaned[i];
    const tile = document.createElement('span');
    tile.classList.add('base');
    tile.textContent = char;

    if (VALID_BASES.has(char)) {
      tile.classList.add(`base-${char}`);
    } else {
      tile.classList.add('base-invalid');
      if (!invalidChars.includes(char)) {
        invalidChars.push(char);
      }
    }

    if (i >= prevLength) {
      tile.classList.add('tile-pop');
    }

    preview.appendChild(tile);
  }

  previousPreviewLengths.set(previewId, cleaned.length);

  const warningId = `${previewId}-warning`;
  let warning = document.getElementById(warningId);

  if (invalidChars.length > 0) {
    if (!warning) {
      warning = document.createElement('p');
      warning.id = warningId;
      warning.className = 'preview-warning';
      warning.setAttribute('role', 'alert');
      preview.insertAdjacentElement('afterend', warning);
    }
    warning.textContent = `Invalid character: ${invalidChars.join(', ')}`;
  } else if (warning) {
    warning.remove();
  }
}

function createBaseTile(char) {
  const tile = document.createElement('span');
  tile.classList.add('base');
  tile.textContent = char;

  if (char === '-') {
    tile.classList.add('base-gap');
  } else if (VALID_BASES.has(char)) {
    tile.classList.add(`base-${char}`);
  } else {
    tile.classList.add('base-invalid');
  }

  return tile;
}

async function copyAlignmentText(alignedSeq1, alignedSeq2) {
  const text = `${alignedSeq1}\n${alignedSeq2}`;

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      showToast({
        type: 'success',
        title: 'Copied to clipboard',
        message: 'Aligned sequences copied as two lines.',
      });
      return;
    } catch {
      // Fall through to legacy textarea fallback below.
    }
  }

  try {
    const temp = document.createElement('textarea');
    temp.value = text;
    temp.setAttribute('readonly', '');
    temp.style.position = 'fixed';
    temp.style.left = '-9999px';
    document.body.appendChild(temp);
    temp.select();
    const ok = document.execCommand('copy');
    temp.remove();

    if (ok) {
      showToast({
        type: 'success',
        title: 'Copied to clipboard',
        message: 'Aligned sequences copied as two lines.',
      });
    } else {
      throw new Error('execCommand copy returned false');
    }
  } catch {
    showToast({
      type: 'error',
      title: 'Copy failed',
      message: 'Could not copy the alignment to your clipboard.',
    });
  }
}

function computeAlignmentStats(alignedSeq1, alignedSeq2) {
  let matches = 0;
  let mismatches = 0;
  let gaps = 0;
  const length = alignedSeq1.length;

  for (let i = 0; i < length; i++) {
    const c1 = alignedSeq1[i];
    const c2 = alignedSeq2[i];

    if (c1 === '-' || c2 === '-') {
      gaps += 1;
    } else if (c1 === c2) {
      matches += 1;
    } else {
      mismatches += 1;
    }
  }

  const identity = length > 0 ? ((matches / length) * 100).toFixed(1) : '0.0';
  return { matches, mismatches, gaps, length, identity };
}

function renderStatCards(score, stats) {
  const grid = document.createElement('div');
  grid.className = 'stats-grid';
  grid.setAttribute('aria-label', 'Alignment summary statistics');

  const items = [
    { label: 'Score', value: score, isOdometer: true },
    { label: 'Identity', value: `${stats.identity}%` },
    { label: 'Length', value: String(stats.length) },
    { label: 'Matches', value: String(stats.matches) },
    { label: 'Mismatches', value: String(stats.mismatches) },
    { label: 'Gaps', value: String(stats.gaps) },
  ];

  let scoreValueEl = null;

  items.forEach((item, index) => {
    const card = document.createElement('div');
    card.className = 'stat-card';
    card.style.animationDelay = `${index * 50}ms`;

    const labelEl = document.createElement('span');
    labelEl.className = 'stat-label';
    labelEl.textContent = item.label;

    const valueEl = document.createElement('span');
    valueEl.className = item.isOdometer ? 'stat-value stat-value-accent' : 'stat-value';

    if (item.isOdometer) {
      scoreValueEl = valueEl;
    } else {
      valueEl.textContent = item.value;
    }

    card.appendChild(labelEl);
    card.appendChild(valueEl);
    grid.appendChild(card);
  });

  return { grid, scoreValueEl };
}

function renderAlignment(
  alignedSeq1,
  alignedSeq2,
  waveDelayMs = 1800,
  onRevealComplete = null,
  positionsText = ''
) {
  const resultArea = document.getElementById('result-area');
  if (!resultArea) {
    return;
  }

  clearDecodeTimers();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const container = document.createElement('div');
  container.className = 'alignment-section';
  container.style.animationDelay = `${waveDelayMs}ms`;

  const heading = document.createElement('h3');
  heading.className = 'alignment-heading';
  heading.textContent = 'Aligned Sequences';
  container.appendChild(heading);

  // Screen readers read the final aligned strings once, never the scrambling tiles.
  const srSummary = document.createElement('p');
  srSummary.className = 'sr-only';
  srSummary.textContent = `Sequence 1 aligned: ${alignedSeq1}. Sequence 2 aligned: ${alignedSeq2}.`;
  container.appendChild(srSummary);

  const wrapper = document.createElement('div');
  wrapper.className = 'alignment-wrapper';
  wrapper.setAttribute('aria-hidden', 'true');

  const row1 = document.createElement('div');
  row1.className = 'alignment-row';

  const matchRow = document.createElement('div');
  matchRow.className = 'alignment-row';

  const row2 = document.createElement('div');
  row2.className = 'alignment-row';

  let matches = 0;
  let mismatches = 0;
  let gaps = 0;

  const columns = [];

  for (let i = 0; i < alignedSeq1.length; i++) {
    const c1 = alignedSeq1[i];
    const c2 = alignedSeq2[i];

    let isMatch = false;
    if (c1 === '-' || c2 === '-') {
      gaps += 1;
    } else if (c1 === c2) {
      matches += 1;
      isMatch = true;
    } else {
      mismatches += 1;
    }

    const tile1 = document.createElement('span');
    const tile2 = document.createElement('span');
    const marker = document.createElement('span');
    marker.className = 'match-marker';

    if (reducedMotion) {
      applyBaseStyle(tile1, c1);
      applyBaseStyle(tile2, c2);
      marker.textContent = isMatch ? '|' : ' ';
    } else {
      tile1.className = 'base decode-pending';
      tile1.textContent = randomBaseChar();
      tile2.className = 'base decode-pending';
      tile2.textContent = randomBaseChar();
      marker.textContent = ' ';
    }

    row1.appendChild(tile1);
    row2.appendChild(tile2);
    matchRow.appendChild(marker);

    columns.push({ c1, c2, isMatch, tile1, tile2, marker, locked: reducedMotion });
  }

  wrapper.appendChild(row1);
  wrapper.appendChild(matchRow);
  wrapper.appendChild(row2);
  container.appendChild(wrapper);

  if (positionsText) {
    const posEl = document.createElement('p');
    posEl.className = 'alignment-positions';
    posEl.textContent = positionsText;
    container.appendChild(posEl);
  }

  const actions = document.createElement('div');
  actions.className = 'alignment-actions';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'secondary-btn';
  copyBtn.textContent = 'Copy alignment';
  copyBtn.addEventListener('click', () => copyAlignmentText(alignedSeq1, alignedSeq2));

  actions.appendChild(copyBtn);
  container.appendChild(actions);

  resultArea.appendChild(container);

  if (reducedMotion || columns.length === 0) {
    if (typeof onRevealComplete === 'function') {
      onRevealComplete({ matches, mismatches, gaps });
    }
    return;
  }

  const stepMs = Math.min(60, 1000 / Math.max(columns.length, 1));
  const initialScrambleMs = 200;

  trackTimeout(() => {
    if (!container.isConnected) {
      return;
    }

    const scrambleEntry = trackInterval(() => {
      if (!container.isConnected) {
        clearDecodeTimers();
        return;
      }
      for (const col of columns) {
        if (!col.locked) {
          col.tile1.textContent = randomBaseChar();
          col.tile2.textContent = randomBaseChar();
        }
      }
    }, 50);

    columns.forEach((col, index) => {
      trackTimeout(() => {
        if (!container.isConnected) {
          return;
        }
        col.locked = true;
        applyBaseStyle(col.tile1, col.c1);
        applyBaseStyle(col.tile2, col.c2);
        col.marker.textContent = col.isMatch ? '|' : ' ';

        if (index === columns.length - 1) {
          clearInterval(scrambleEntry.id);
          decodeTimers = decodeTimers.filter((t) => t !== scrambleEntry);
          if (typeof onRevealComplete === 'function') {
            onRevealComplete({ matches, mismatches, gaps });
          }
        }
      }, initialScrambleMs + index * stepMs);
    });
  }, waveDelayMs);
}

function renderMatrix(seq1, seq2, matrix) {
  const resultArea = document.getElementById('result-area');
  if (!resultArea) {
    return;
  }

  // Clear any previous result before drawing the new table.
  resultArea.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'matrix-wrapper';

  const table = document.createElement('table');
  table.className = 'matrix-table';

  // Top header row: blank corner, blank gap column header, then each letter of seq2.
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  headerRow.appendChild(document.createElement('th'));
  headerRow.appendChild(document.createElement('th'));

  for (const char of seq2) {
    const th = document.createElement('th');
    th.appendChild(createBaseTile(char));
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  // Body rows: first row has a blank left header (gap row), then one row per letter of seq1.
  const tbody = document.createElement('tbody');
  for (let i = 0; i < matrix.length; i++) {
    const row = document.createElement('tr');

    const rowHeader = document.createElement('th');
    if (i > 0) {
      rowHeader.appendChild(createBaseTile(seq1[i - 1]));
    }
    row.appendChild(rowHeader);

    for (let j = 0; j < matrix[i].length; j++) {
      const td = document.createElement('td');
      td.textContent = matrix[i][j];
      td.dataset.row = i;
      td.dataset.col = j;
      td.style.setProperty('--cell-delay', `${Math.min((i + j) * 40, 1500)}ms`);

      if (i >= 1 && j >= 1 && seq1[i - 1] === seq2[j - 1]) {
        td.classList.add('cell-match');
        td.dataset.base = seq1[i - 1];
      }

      row.appendChild(td);
    }

    tbody.appendChild(row);
  }

  table.appendChild(tbody);
  wrapper.appendChild(table);
  resultArea.appendChild(wrapper);
}

function showResultMessage(message, isError = false) {
  const resultArea = document.getElementById('result-area');
  if (!resultArea) {
    return;
  }

  resultArea.innerHTML = '';
  const p = document.createElement('p');
  p.className = isError ? 'result-error' : 'result-message';
  p.textContent = message;
  resultArea.appendChild(p);
}

function handleAlignClick() {
  const seq1Input = document.getElementById('seq1');
  const seq2Input = document.getElementById('seq2');
  const matchInput = document.getElementById('match');
  const mismatchInput = document.getElementById('mismatch');
  const gapInput = document.getElementById('gap');
  const algorithmSelect = document.getElementById('algorithm');
  const resultArea = document.getElementById('result-area');

  if (!seq1Input || !seq2Input || !matchInput || !mismatchInput || !gapInput || !algorithmSelect || !resultArea) {
    return;
  }

  const seq1 = cleanSequence(seq1Input.value);
  const seq2 = cleanSequence(seq2Input.value);
  const match = Number(matchInput.value);
  const mismatch = Number(mismatchInput.value);
  const gap = Number(gapInput.value);
  const algorithm = algorithmSelect.value;

  clearDecodeTimers();

  if (!seq1 || !seq2) {
    showResultMessage('Please enter both Sequence 1 and Sequence 2 before aligning.', true);
    return;
  }

  const isLocal = algorithm === 'sw';
  const result = isLocal
    ? smithWaterman(seq1, seq2, match, mismatch, gap)
    : needlemanWunsch(seq1, seq2, match, mismatch, gap);

  if (isLocal && result.score === 0) {
    showResultMessage('No local similarity found with these settings.');
    return;
  }

  const waveDuration = Math.min((seq1.length + seq2.length) * 40, 1500);
  const pathExtraCap = 2000;
  const maxPathExtra = Math.min(Math.max(result.path.length - 1, 0) * 120, pathExtraCap);
  const alignmentDelay = waveDuration + maxPathExtra + 500;

  renderMatrix(seq1, seq2, result.matrix);

  result.path.forEach(([row, col], index) => {
    const cell = resultArea.querySelector(`.matrix-table td[data-row="${row}"][data-col="${col}"]`);
    if (cell) {
      cell.classList.add('cell-path');
      const extraDelay = Math.min(index * 120, pathExtraCap);
      cell.style.setProperty('--path-delay', `${waveDuration + extraDelay}ms`);
    }
  });

  if (isLocal && result.endCell) {
    const [endRow, endCol] = result.endCell;
    const endEl = resultArea.querySelector(`.matrix-table td[data-row="${endRow}"][data-col="${endCol}"]`);
    if (endEl) {
      endEl.classList.add('cell-end');
      endEl.title = `Highest local score (${result.score})`;
    }
  }

  const positionsText =
    isLocal && result.startCell && result.endCell
      ? `Sequence 1: positions ${result.startCell[0]} to ${result.endCell[0]} · Sequence 2: positions ${result.startCell[1]} to ${result.endCell[1]}`
      : '';

  renderAlignment(
    result.alignedSeq1,
    result.alignedSeq2,
    alignmentDelay,
    ({ matches, mismatches, gaps }) => {
      showToast({
        type: 'success',
        title: 'Alignment complete',
        message: `Score ${result.score}, ${matches} matches, ${mismatches} mismatches, ${gaps} gaps`,
      });
    },
    positionsText
  );

  const matchCells = resultArea.querySelectorAll('.matrix-table td.cell-match[data-base]');
  const matchedBases = [...new Set([...matchCells].map((cell) => cell.dataset.base))];
  if (matchedBases.length > 0) {
    pulseBackground(matchedBases);
  }

  const stats = computeAlignmentStats(result.alignedSeq1, result.alignedSeq2);
  const { grid: statsGrid, scoreValueEl } = renderStatCards(result.score, stats);
  resultArea.prepend(statsGrid);

  if (scoreValueEl) {
    renderOdometer(scoreValueEl, result.score);
  }
}

function syncPreviewsAndBackground() {
  const seq1Input = document.getElementById('seq1');
  const seq2Input = document.getElementById('seq2');
  const cleaned1 = seq1Input ? cleanSequence(seq1Input.value) : '';
  const cleaned2 = seq2Input ? cleanSequence(seq2Input.value) : '';

  renderPreview('seq1', 'preview1');
  renderPreview('seq2', 'preview2');
  updateBackground(cleaned1, cleaned2);
}

const ROUTES = {
  home: 'Alignment Visualizer — Home',
  analysis: 'Alignment Visualizer — New Analysis',
};

function navigateToRoute(moveFocus = false) {
  const rawHash = location.hash.replace(/^#/, '').toLowerCase();
  const page = Object.hasOwn(ROUTES, rawHash) ? rawHash : 'home';

  const pages = document.querySelectorAll('[data-page]');
  let activePageEl = null;

  for (const section of pages) {
    const isActive = section.dataset.page === page;
    section.hidden = !isActive;
    if (isActive) {
      activePageEl = section;
    }
  }

  const navLinks = document.querySelectorAll('.nav-links a[data-route]');
  for (const link of navLinks) {
    if (link.dataset.route === page) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }

  document.title = ROUTES[page];

  if (moveFocus && activePageEl) {
    const heading = activePageEl.querySelector('h1');
    if (heading) {
      heading.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }
}

function getCurrentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function syncThemeUI(theme) {
  const toggleBtn = document.getElementById('theme-toggle');
  if (toggleBtn) {
    const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    toggleBtn.setAttribute('aria-label', label);
    toggleBtn.setAttribute('aria-pressed', String(theme === 'dark'));
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#0B1220' : '#eaf2ff');
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  syncThemeUI(theme);

  try {
    localStorage.setItem('theme', theme);
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions).
  }

  window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
}

function handleThemeToggle() {
  const current = getCurrentTheme();
  const next = current === 'dark' ? 'light' : 'dark';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toggleBtn = document.getElementById('theme-toggle');

  if (!document.startViewTransition || reducedMotion || !toggleBtn) {
    applyTheme(next);
    return;
  }

  const rect = toggleBtn.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const transition = document.startViewTransition(() => {
    applyTheme(next);
  });

  transition.ready.then(() => {
    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${maxRadius}px at ${x}px ${y}px)`,
        ],
      },
      {
        duration: 600,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        pseudoElement: '::view-transition-new(root)',
      }
    );
  });
}

const EXAMPLES = {
  identical: {
    label: 'Identical',
    seq1: 'GATTACA',
    seq2: 'GATTACA',
    algorithm: 'nw',
    match: 1,
    mismatch: -1,
    gap: -2,
  },
  'one-gap': {
    label: 'One gap',
    seq1: 'GATTACA',
    seq2: 'GATACA',
    algorithm: 'nw',
    match: 1,
    mismatch: -1,
    gap: -2,
  },
  mismatches: {
    label: 'Mismatches',
    seq1: 'GATTACA',
    seq2: 'GCATGCT',
    algorithm: 'nw',
    match: 1,
    mismatch: -1,
    gap: -2,
  },
  'local-match': {
    label: 'Local hidden match',
    seq1: 'TGTTACGG',
    seq2: 'GGTTGACTA',
    algorithm: 'sw',
    match: 3,
    mismatch: -3,
    gap: -2,
  },
  'rna-pair': {
    label: 'RNA pair',
    seq1: 'GAUUACA',
    seq2: 'GAUACA',
    algorithm: 'nw',
    match: 1,
    mismatch: -1,
    gap: -2,
  },
};

function loadExample(key) {
  const example = EXAMPLES[key];
  if (!example) {
    return;
  }

  const seq1Input = document.getElementById('seq1');
  const seq2Input = document.getElementById('seq2');
  const matchInput = document.getElementById('match');
  const mismatchInput = document.getElementById('mismatch');
  const gapInput = document.getElementById('gap');
  const algorithmSelect = document.getElementById('algorithm');

  if (!seq1Input || !seq2Input || !matchInput || !mismatchInput || !gapInput || !algorithmSelect) {
    return;
  }

  seq1Input.value = example.seq1;
  seq2Input.value = example.seq2;
  matchInput.value = String(example.match);
  mismatchInput.value = String(example.mismatch);
  gapInput.value = String(example.gap);
  algorithmSelect.value = example.algorithm;

  syncPreviewsAndBackground();

  showToast({
    type: 'info',
    title: 'Example loaded',
    message: `${example.label}: ${example.seq1} vs ${example.seq2}`,
  });
}

function initApp() {
  const seq1 = document.getElementById('seq1');
  const seq2 = document.getElementById('seq2');
  const alignBtn = document.getElementById('align-btn');
  const themeToggle = document.getElementById('theme-toggle');

  if (!seq1 || !seq2 || !alignBtn) {
    return;
  }

  syncThemeUI(getCurrentTheme());
  if (themeToggle) {
    themeToggle.addEventListener('click', handleThemeToggle);
  }

  initHeroPreview();
  initBackground();

  seq1.addEventListener('input', syncPreviewsAndBackground);
  seq2.addEventListener('input', syncPreviewsAndBackground);
  alignBtn.addEventListener('click', handleAlignClick);
  window.addEventListener('hashchange', () => navigateToRoute(true));

  const chips = document.querySelectorAll('.example-chip[data-example]');
  for (const chip of chips) {
    chip.addEventListener('click', () => loadExample(chip.dataset.example));
  }

  navigateToRoute(false);
  syncPreviewsAndBackground();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
