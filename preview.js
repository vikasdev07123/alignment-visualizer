import { needlemanWunsch } from './alignment.js';
import { attachMatrixScaler } from './matrix-scale.js';

const PREVIEW_SEQ1 = 'GATTACA';
const PREVIEW_SEQ2 = 'GATACA';
const CELL_STAGGER_MS = 45;
const CELL_POP_MS = 300;
const PATH_STAGGER_MS = 120;
const PATH_GLOW_MS = 500;
const HOLD_MS = 2000;
const FADE_OUT_MS = 500;
const VALID_BASES = new Set(['A', 'T', 'G', 'C', 'U']);

let host = null;
let cardEl = null;
let reducedMotionQuery = null;
let observer = null;
let phaseTimer = null;
let isIntersecting = true;
let isFading = false;
let currentData = null;

function createBaseTile(char) {
  const tile = document.createElement('span');
  tile.classList.add('base');
  tile.textContent = char;

  if (VALID_BASES.has(char)) {
    tile.classList.add(`base-${char}`);
  } else {
    tile.classList.add('base-invalid');
  }

  return tile;
}

function buildPreviewTable(data, animate) {
  const { matrix, path } = data;
  const waveDuration = (PREVIEW_SEQ1.length + PREVIEW_SEQ2.length) * CELL_STAGGER_MS;
  const pathLookup = new Map();
  path.forEach(([row, col], idx) => {
    pathLookup.set(`${row},${col}`, idx);
  });

  const wrapper = document.createElement('div');
  wrapper.className = 'preview-matrix-wrapper';

  const table = document.createElement('table');
  table.className = animate ? 'matrix-table preview-matrix' : 'matrix-table preview-matrix preview-static';
  table.setAttribute('aria-hidden', 'true');

  // Top header row: blank corner, blank gap column header, then seq2 base tiles
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  headerRow.appendChild(document.createElement('th'));
  headerRow.appendChild(document.createElement('th'));

  for (const ch of PREVIEW_SEQ2) {
    const th = document.createElement('th');
    th.appendChild(createBaseTile(ch));
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  // Body rows: blank header for gap row, then seq1 base tiles + computed matrix cells
  const tbody = document.createElement('tbody');
  for (let i = 0; i < matrix.length; i++) {
    const tr = document.createElement('tr');

    const rowHeader = document.createElement('th');
    if (i > 0) {
      rowHeader.appendChild(createBaseTile(PREVIEW_SEQ1[i - 1]));
    }
    tr.appendChild(rowHeader);

    for (let j = 0; j < matrix[i].length; j++) {
      const td = document.createElement('td');
      td.textContent = matrix[i][j];
      td.dataset.row = i;
      td.dataset.col = j;

      if (i >= 1 && j >= 1 && PREVIEW_SEQ1[i - 1] === PREVIEW_SEQ2[j - 1]) {
        td.classList.add('cell-match');
        td.dataset.base = PREVIEW_SEQ1[i - 1];
      }

      if (animate) {
        td.style.setProperty('--cell-delay', `${(i + j) * CELL_STAGGER_MS}ms`);
      }

      const pathIndex = pathLookup.get(`${i},${j}`);
      if (pathIndex !== undefined) {
        td.classList.add('cell-path');
        if (animate) {
          td.style.setProperty('--path-delay', `${waveDuration + pathIndex * PATH_STAGGER_MS}ms`);
        }
      }

      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  wrapper.appendChild(table);
  attachMatrixScaler(wrapper, PREVIEW_SEQ2.length + 2, {
    minSize: 26,
    maxSize: 44,
    showHint: false,
  });
  return wrapper;
}

function clearTimer() {
  if (phaseTimer !== null) {
    clearTimeout(phaseTimer);
    phaseTimer = null;
  }
}

function getCycleTiming(data) {
  const waveDuration = (PREVIEW_SEQ1.length + PREVIEW_SEQ2.length) * CELL_STAGGER_MS;
  const pathDuration = Math.max(data.path.length - 1, 0) * PATH_STAGGER_MS + PATH_GLOW_MS;
  const activeMs = Math.max(waveDuration + CELL_POP_MS, waveDuration + pathDuration) + HOLD_MS;
  return activeMs;
}

function canAnimate() {
  return Boolean(
    host &&
      currentData &&
      !document.hidden &&
      isIntersecting &&
      !reducedMotionQuery?.matches
  );
}

function renderStatic() {
  clearTimer();
  if (!host || !currentData) {
    return;
  }
  isFading = false;
  host.innerHTML = '';
  host.appendChild(buildPreviewTable(currentData, false));
}

function startCycle() {
  clearTimer();
  if (!host || !currentData) {
    return;
  }

  if (reducedMotionQuery?.matches) {
    renderStatic();
    return;
  }

  if (!canAnimate()) {
    return;
  }

  isFading = false;
  const wrapper = buildPreviewTable(currentData, true);
  host.innerHTML = '';
  host.appendChild(wrapper);

  const activeMs = getCycleTiming(currentData);

  // Hold the completed glowing path, then fade softly before restarting.
  phaseTimer = setTimeout(() => {
    if (!canAnimate()) {
      return;
    }

    isFading = true;
    wrapper.classList.add('is-fading');

    phaseTimer = setTimeout(() => {
      if (!canAnimate()) {
        return;
      }
      startCycle();
    }, FADE_OUT_MS);
  }, activeMs);
}

function syncPlayback() {
  if (reducedMotionQuery?.matches) {
    renderStatic();
  } else if (canAnimate()) {
    if (phaseTimer === null || isFading) {
      startCycle();
    }
  } else {
    clearTimer();
  }
}

export function initHeroPreview() {
  host = document.getElementById('hero-preview-matrix');
  cardEl = document.getElementById('hero-preview-card');
  if (!host || !cardEl) {
    return;
  }

  currentData = needlemanWunsch(PREVIEW_SEQ1, PREVIEW_SEQ2, 1, -1, -2);
  reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.addEventListener('visibilitychange', syncPlayback);
  reducedMotionQuery.addEventListener('change', syncPlayback);

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        isIntersecting = entries.some((entry) => entry.isIntersecting);
        syncPlayback();
      },
      { threshold: 0.1 }
    );
    observer.observe(cardEl);
  }

  if (reducedMotionQuery.matches) {
    renderStatic();
  } else {
    startCycle();
  }
}
