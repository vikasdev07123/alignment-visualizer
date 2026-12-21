import { needlemanWunsch } from './alignment.js';
import { initBackground, updateBackground, pulseBackground } from './background.js';
import { initHeroPreview } from './preview.js';

const VALID_BASES = new Set(['A', 'T', 'G', 'C', 'U']);
const previousPreviewLengths = new Map();

function countUp(element, target, duration = 800) {
  if (!element) {
    return;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || duration <= 0 || target === 0) {
    element.textContent = String(target);
    return;
  }

  const startTime = performance.now();

  function step(now) {
    if (!element.isConnected) {
      return;
    }

    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    // Cubic ease-out: moves quickly at first, slows gently near the end.
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(target * eased);

    element.textContent = String(progress < 1 ? current : target);

    if (progress < 1) {
      requestAnimationFrame(step);
    }
  }

  element.textContent = '0';
  requestAnimationFrame(step);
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

function renderAlignment(alignedSeq1, alignedSeq2, waveDelayMs = 1800) {
  const resultArea = document.getElementById('result-area');
  if (!resultArea) {
    return;
  }

  const container = document.createElement('div');
  container.className = 'alignment-section';
  container.style.animationDelay = `${waveDelayMs}ms`;

  const heading = document.createElement('h3');
  heading.className = 'alignment-heading';
  heading.textContent = 'Aligned Sequences';
  container.appendChild(heading);

  const wrapper = document.createElement('div');
  wrapper.className = 'alignment-wrapper';

  const row1 = document.createElement('div');
  row1.className = 'alignment-row';

  const matchRow = document.createElement('div');
  matchRow.className = 'alignment-row';

  const row2 = document.createElement('div');
  row2.className = 'alignment-row';

  let matches = 0;
  let mismatches = 0;
  let gaps = 0;

  for (let i = 0; i < alignedSeq1.length; i++) {
    const c1 = alignedSeq1[i];
    const c2 = alignedSeq2[i];

    row1.appendChild(createBaseTile(c1));
    row2.appendChild(createBaseTile(c2));

    const marker = document.createElement('span');
    marker.className = 'match-marker';

    if (c1 === '-' || c2 === '-') {
      gaps += 1;
      marker.textContent = ' ';
    } else if (c1 === c2) {
      matches += 1;
      marker.textContent = '|';
    } else {
      mismatches += 1;
      marker.textContent = ' ';
    }

    matchRow.appendChild(marker);
  }

  wrapper.appendChild(row1);
  wrapper.appendChild(matchRow);
  wrapper.appendChild(row2);
  container.appendChild(wrapper);

  const summary = document.createElement('p');
  summary.className = 'alignment-summary';
  summary.textContent = `Matches: ${matches} | Mismatches: ${mismatches} | Gaps: ${gaps}`;
  container.appendChild(summary);

  resultArea.appendChild(container);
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

  if (!seq1 || !seq2) {
    showResultMessage('Please enter both Sequence 1 and Sequence 2 before aligning.', true);
    return;
  }

  if (algorithm === 'sw') {
    showResultMessage('Smith-Waterman coming soon');
    return;
  }

  const result = needlemanWunsch(seq1, seq2, match, mismatch, gap);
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

  renderAlignment(result.alignedSeq1, result.alignedSeq2, alignmentDelay);

  const matchCells = resultArea.querySelectorAll('.matrix-table td.cell-match[data-base]');
  const matchedBases = [...new Set([...matchCells].map((cell) => cell.dataset.base))];
  if (matchedBases.length > 0) {
    pulseBackground(matchedBases);
  }

  const scoreEl = document.createElement('p');
  scoreEl.className = 'result-score';
  scoreEl.append('Final score: ');

  const scoreValue = document.createElement('span');
  scoreEl.appendChild(scoreValue);
  resultArea.prepend(scoreEl);

  countUp(scoreValue, result.score, 800);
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

function initApp() {
  const seq1 = document.getElementById('seq1');
  const seq2 = document.getElementById('seq2');
  const alignBtn = document.getElementById('align-btn');

  if (!seq1 || !seq2 || !alignBtn) {
    return;
  }

  initHeroPreview();
  initBackground();

  seq1.addEventListener('input', syncPreviewsAndBackground);
  seq2.addEventListener('input', syncPreviewsAndBackground);
  alignBtn.addEventListener('click', handleAlignClick);
  window.addEventListener('hashchange', () => navigateToRoute(true));

  navigateToRoute(false);
  syncPreviewsAndBackground();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
