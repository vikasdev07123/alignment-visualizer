import {
  needlemanWunsch,
  smithWaterman,
  needlemanWunschWith,
  smithWatermanWith,
  explainCell,
  compareAlignments,
} from './alignment.js';
import { BLOSUM62_ORDER, blosum62Score } from './blosum62.js';
import { PROTEIN_LEGEND, getLetterClass } from './colors.js';
import { initBackground, updateBackground, pulseBackground } from './background.js';
import { initHeroPreview } from './preview.js';
import { showToast } from './toast.js';
import {
  loadHistory,
  addEntry,
  removeEntry,
  restoreEntry,
  clearHistory,
} from './history.js';
import { SAMPLES } from './samples.js';
import { initSampleLibrary } from './carousel.js';
import {
  parseFasta,
  detectType,
  validateForAlignment,
  convertToDna,
} from './sequences.js';
import {
  buildTextReport,
  buildSummaryCsv,
  buildMatrixCsv,
} from './export.js';
import { attachMatrixScaler } from './matrix-scale.js';
import { initLearnWidgets } from './learn-ui.js';
import { ACCENTS, ACCENT_IDS, DEFAULT_ACCENT_ID, getAccentById } from './accents.js';
import { encodeAnalysis, decodeAnalysis } from './share.js';
import { registerSW } from 'virtual:pwa-register';

const VALID_BASES = new Set(['A', 'T', 'G', 'C', 'U']);
const MOBILE_BREAKPOINT = 900;
const MOBILE_MQ = () => window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
const SCRAMBLE_CHARS = ['A', 'T', 'G', 'C'];
const previousPreviewLengths = new Map();
let decodeTimers = [];
let playerState = null;
const sequenceRecords = { 1: null, 2: null };
let selectedTypeOption = 'auto';
let gapEditedByUser = false;

function getDetectedKind(seq1, seq2) {
  const t1 = seq1 ? detectType(seq1) : null;
  const t2 = seq2 ? detectType(seq2) : null;
  if (!t1 && !t2) return null;
  if (t1 === 'protein' || t2 === 'protein') {
    if ((t1 === 'DNA' || t1 === 'RNA') && t2 === 'protein') return 'DNA / protein';
    if (t1 === 'protein' && (t2 === 'DNA' || t2 === 'RNA')) return 'protein / ' + t2;
    return 'protein';
  }
  if (t1 === 'mixed' || t2 === 'mixed') return 'mixed';
  if (t1 === 'invalid' || t2 === 'invalid') return 'invalid';
  if (t1 === 'RNA' && t2 === 'RNA') return 'RNA';
  if ((t1 === 'DNA' && t2 === 'RNA') || (t1 === 'RNA' && t2 === 'DNA')) return 'DNA / RNA';
  if (t1 === 'RNA' && !t2) return 'RNA';
  if (t2 === 'RNA' && !t1) return 'RNA';
  return 'DNA';
}

function getEffectiveKind(seq1, seq2) {
  if (selectedTypeOption === 'protein' || selectedTypeOption === 'DNA' || selectedTypeOption === 'RNA') {
    return selectedTypeOption;
  }
  const detected = getDetectedKind(seq1, seq2);
  if (detected === 'protein') return 'protein';
  if (detected === 'RNA') return 'RNA';
  return 'DNA';
}

function updateDetectedBadge(seq1, seq2) {
  const badge = document.getElementById('detected-type-badge');
  if (!badge) return;
  if (selectedTypeOption !== 'auto') {
    badge.hidden = true;
    return;
  }
  badge.hidden = false;
  const detected = getDetectedKind(seq1, seq2);
  badge.textContent = detected ? `Detected: ${detected}` : 'Detected: —';
}

function setSequenceTypeOption(nextType, { focusButton = false } = {}) {
  selectedTypeOption = nextType;
  const buttons = document.querySelectorAll('#seq-type-group .seg-btn');
  for (const btn of buttons) {
    const active = btn.dataset.type === nextType;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
    btn.setAttribute('tabindex', active ? '0' : '-1');
    if (active && focusButton) {
      btn.focus();
    }
  }
  syncPreviewsAndBackground();
}

function initTypeSelector() {
  const group = document.getElementById('seq-type-group');
  if (!group) return;
  const buttons = [...group.querySelectorAll('.seg-btn')];

  buttons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      setSequenceTypeOption(btn.dataset.type);
    });
    btn.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const nextIdx =
        event.key === 'ArrowRight'
          ? (idx + 1) % buttons.length
          : (idx - 1 + buttons.length) % buttons.length;
      setSequenceTypeOption(buttons[nextIdx].dataset.type, { focusButton: true });
    });
  });
}
const MAX_FASTA_BYTES = 1024 * 1024;
const LONG_MATRIX_THRESHOLD = 2500;
const LONG_ALIGNMENT_THRESHOLD = 120;

function renderBlockAlignment(
  alignedSeq1,
  alignedSeq2,
  startPos1 = 1,
  startPos2 = 1,
  kind = 'DNA',
  columnTypes = null
) {
  const blocksWrap = document.createElement('div');
  blocksWrap.className = 'alignment-blocks';
  const BLOCK_SIZE = 60;
  let pos1 = startPos1;
  let pos2 = startPos2;

  for (let start = 0; start < alignedSeq1.length; start += BLOCK_SIZE) {
    const slice1 = alignedSeq1.slice(start, start + BLOCK_SIZE);
    const slice2 = alignedSeq2.slice(start, start + BLOCK_SIZE);

    const block = document.createElement('div');
    block.className = 'alignment-block';

    const makeSeqLine = (slice, startPos) => {
      const line = document.createElement('div');
      line.className = 'block-line';
      const posEl = document.createElement('span');
      posEl.className = 'block-pos';
      posEl.textContent = String(startPos);
      line.appendChild(posEl);

      for (const ch of slice) {
        const span = document.createElement('span');
        span.className = 'block-char';
        span.textContent = ch;
        span.classList.add(getLetterClass(ch, kind));
        line.appendChild(span);
      }
      return line;
    };

    const matchLine = document.createElement('div');
    matchLine.className = 'block-line';
    const blankPos = document.createElement('span');
    blankPos.className = 'block-pos';
    blankPos.textContent = '';
    matchLine.appendChild(blankPos);

    const matchChars = document.createElement('span');
    matchChars.className = 'block-match';
    let mStr = '';
    for (let i = 0; i < slice1.length; i++) {
      const idx = start + i;
      if (slice1[i] !== '-' && slice1[i] === slice2[i]) {
        mStr += '|';
      } else if (columnTypes && columnTypes[idx] === 'similar') {
        mStr += ':';
      } else {
        mStr += ' ';
      }
    }
    matchChars.textContent = mStr;
    matchLine.appendChild(matchChars);

    block.append(makeSeqLine(slice1, pos1), matchLine, makeSeqLine(slice2, pos2));
    blocksWrap.appendChild(block);

    for (const ch of slice1) {
      if (ch !== '-') pos1 += 1;
    }
    for (const ch of slice2) {
      if (ch !== '-') pos2 += 1;
    }
  }

  return blocksWrap;
}

function setRecordMeta(slot, record) {
  sequenceRecords[slot] = record ? { id: record.id, description: record.description || '' } : null;
  const host = document.getElementById(`record-meta-${slot}`);
  if (!host) return;

  host.innerHTML = '';
  if (!record) {
    host.hidden = true;
    return;
  }

  const text = document.createElement('span');
  text.className = 'record-meta-text';
  text.textContent = record.description ? `${record.id} — ${record.description}` : record.id;

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'record-meta-clear';
  clearBtn.setAttribute('aria-label', `Clear FASTA metadata for Sequence ${slot}`);
  clearBtn.textContent = '×';
  clearBtn.addEventListener('click', () => setRecordMeta(slot, null));

  host.append(text, clearBtn);
  host.hidden = false;
}

function applyFastaRecord(slot, record) {
  const textarea = document.getElementById(`seq${slot}`);
  if (!textarea) return;

  textarea.value = record.sequence;
  setRecordMeta(slot, record);
  syncPreviewsAndBackground();

  showToast({
    type: 'success',
    title: `Loaded ${record.id} (${record.sequence.length} letters)`,
    message: record.description || `Sequence ${slot} updated.`,
  });
}

function openFastaPickerDialog(records, onSelect) {
  const dialog = document.getElementById('fasta-dialog');
  const form = document.getElementById('fasta-dialog-form');
  const list = document.getElementById('fasta-record-list');
  const cancelBtn = document.getElementById('fasta-cancel-btn');

  if (!dialog || !form || !list || !cancelBtn) {
    if (records[0]) onSelect(records[0]);
    return;
  }

  list.innerHTML = '';
  records.forEach((rec, idx) => {
    const label = document.createElement('label');
    label.className = 'fasta-record-option';

    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'fasta-record';
    radio.value = String(idx);
    if (idx === 0) radio.checked = true;

    const info = document.createElement('span');
    info.className = 'fasta-record-info';

    const title = document.createElement('span');
    title.className = 'fasta-record-title';
    title.textContent = `${rec.id} (${rec.sequence.length} letters · ${detectType(rec.sequence)})`;

    info.appendChild(title);
    if (rec.description) {
      const desc = document.createElement('span');
      desc.className = 'fasta-record-desc';
      desc.textContent = rec.description;
      info.appendChild(desc);
    }

    label.append(radio, info);
    list.appendChild(label);
  });

  const previouslyFocused = document.activeElement;

  const cleanup = () => {
    form.removeEventListener('submit', onSubmit);
    cancelBtn.removeEventListener('click', onCancel);
    dialog.removeEventListener('close', onClose);
  };

  const onSubmit = (event) => {
    event.preventDefault();
    const checked = form.querySelector('input[name="fasta-record"]:checked');
    const idx = checked ? Number(checked.value) : 0;
    dialog.close('confirm');
    cleanup();
    if (records[idx]) onSelect(records[idx]);
  };

  const onCancel = () => {
    dialog.close('cancel');
  };

  const onClose = () => {
    cleanup();
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
    }
  };

  form.addEventListener('submit', onSubmit);
  cancelBtn.addEventListener('click', onCancel);
  dialog.addEventListener('close', onClose);

  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }

  const firstRadio = list.querySelector('input[type="radio"]');
  if (firstRadio) {
    firstRadio.focus();
  }
}

async function handleFastaFile(slot, file) {
  if (!file) return;

  if (file.size > MAX_FASTA_BYTES) {
    showResultMessage(`File "${file.name}" is larger than 1 MB. Please choose a smaller file.`, true);
    showToast({
      type: 'error',
      title: 'File too large',
      message: 'FASTA files must be 1 MB or smaller.',
    });
    return;
  }

  try {
    const text = await file.text();
    const records = parseFasta(text);
    if (records.length === 0) {
      showResultMessage(`No sequence records found in "${file.name}".`, true);
      showToast({
        type: 'error',
        title: 'Empty FASTA file',
        message: 'Could not find any sequence data in that file.',
      });
      return;
    }

    if (records.length === 1) {
      applyFastaRecord(slot, records[0]);
    } else {
      openFastaPickerDialog(records, (chosen) => applyFastaRecord(slot, chosen));
    }
  } catch {
    showResultMessage(`Could not read "${file.name}".`, true);
    showToast({
      type: 'error',
      title: 'Read failed',
      message: 'Unable to read the selected file in your browser.',
    });
  }
}

function initFastaInputs() {
  for (const slot of [1, 2]) {
    const btn = document.querySelector(`.fasta-btn[data-target="${slot}"]`);
    const fileInput = document.getElementById(`fasta-input-${slot}`);
    const textarea = document.getElementById(`seq${slot}`);

    if (btn && fileInput) {
      btn.addEventListener('click', () => {
        fileInput.value = '';
        fileInput.click();
      });

      fileInput.addEventListener('change', () => {
        const file = fileInput.files && fileInput.files[0];
        if (file) {
          handleFastaFile(slot, file);
        }
      });
    }

    if (textarea) {
      textarea.addEventListener('dragover', (event) => {
        event.preventDefault();
        textarea.classList.add('is-drop-target');
      });

      textarea.addEventListener('dragleave', () => {
        textarea.classList.remove('is-drop-target');
      });

      textarea.addEventListener('drop', (event) => {
        event.preventDefault();
        textarea.classList.remove('is-drop-target');
        const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        if (file) {
          handleFastaFile(slot, file);
        }
      });

      textarea.addEventListener('paste', (event) => {
        const pasted = event.clipboardData ? event.clipboardData.getData('text') : '';
        if (pasted && pasted.trimStart().startsWith('>')) {
          event.preventDefault();
          const records = parseFasta(pasted);
          if (records.length > 0) {
            applyFastaRecord(slot, records[0]);
          }
        }
      });
    }
  }
}

function stopPlayerTimer() {
  if (playerState && playerState.timerId !== null) {
    clearTimeout(playerState.timerId);
    playerState.timerId = null;
  }
}

function buildSteps(result, seq1, seq2) {
  const steps = [{ type: 'init' }];

  for (let i = 1; i <= seq1.length; i++) {
    for (let j = 1; j <= seq2.length; j++) {
      steps.push({ type: 'cell', row: i, col: j });
    }
  }

  result.path.forEach(([row, col], pathIndex) => {
    steps.push({
      type: 'traceback',
      row,
      col,
      from: pathIndex === 0 ? null : result.path[pathIndex - 1],
      pathIndex,
    });
  });

  steps.push({ type: 'done' });
  return steps;
}

function getStepDirection(from, to) {
  const dr = to[0] - from[0];
  const dc = to[1] - from[1];
  if (dr === -1 && dc === -1) return 'diagonal';
  if (dr === -1 && dc === 0) return 'up';
  if (dr === 0 && dc === -1) return 'left';
  return 'step';
}

function formatSigned(n) {
  return n < 0 ? `(${n})` : String(n);
}

const PROTEIN_ALPHABET = new Set([...BLOSUM62_ORDER, 'X']);
let lastPanelKind = 'DNA';

function renderBlosum62Table() {
  const host = document.getElementById('blosum-matrix-host');
  if (!host || host.dataset.rendered === 'true') return;

  const table = document.createElement('table');
  table.className = 'blosum-table';

  const caption = document.createElement('caption');
  caption.textContent = 'Higher scores mean the swap is seen more often than chance in related proteins.';
  table.appendChild(caption);

  const thead = document.createElement('thead');
  const hrow = document.createElement('tr');
  hrow.appendChild(document.createElement('th'));
  for (const col of BLOSUM62_ORDER) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = col;
    hrow.appendChild(th);
  }
  thead.appendChild(hrow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const r of BLOSUM62_ORDER) {
    const tr = document.createElement('tr');
    const rh = document.createElement('th');
    rh.scope = 'row';
    rh.textContent = r;
    tr.appendChild(rh);

    for (const c of BLOSUM62_ORDER) {
      const td = document.createElement('td');
      const score = blosum62Score(r, c);
      td.textContent = String(score);
      if (score > 0) {
        td.className = 'blosum-pos';
        td.style.setProperty('--heat', `${Math.min(48, 12 + score * 4)}%`);
      } else {
        td.className = 'blosum-neg';
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  host.appendChild(table);
  host.dataset.rendered = 'true';
}

function renderLegendForKind(kind) {
  const legend = document.getElementById('seq-legend');
  if (!legend) return;

  legend.innerHTML = '';
  const label = document.createElement('span');
  label.textContent = 'Legend:';
  legend.appendChild(label);

  if (kind === 'protein') {
    for (const item of PROTEIN_LEGEND) {
      const wrap = document.createElement('span');
      wrap.className = 'legend-item';
      const tile = document.createElement('span');
      tile.className = `base base-mini aa-${item.group}`;
      tile.textContent = item.sample;
      const text = document.createElement('span');
      text.textContent = item.label;
      wrap.append(tile, text);
      legend.appendChild(wrap);
    }
    return;
  }

  for (const base of ['A', 'T', 'G', 'C', 'U']) {
    const tile = document.createElement('span');
    tile.className = `base base-${base}`;
    tile.textContent = base;
    legend.appendChild(tile);
  }
}

function syncScoringPanelForKind(kind) {
  const isProtein = kind === 'protein';
  const matchField = document.getElementById('match-field');
  const mismatchField = document.getElementById('mismatch-field');
  const blosumChip = document.getElementById('blosum-chip');
  const gapHelper = document.getElementById('gap-helper');
  const blosumDetails = document.getElementById('blosum-details');
  const gapInput = document.getElementById('gap');

  if (matchField) matchField.hidden = isProtein;
  if (mismatchField) mismatchField.hidden = isProtein;
  if (blosumChip) blosumChip.hidden = !isProtein;
  if (gapHelper) gapHelper.hidden = !isProtein;
  if (blosumDetails) {
    blosumDetails.hidden = !isProtein;
    if (isProtein) {
      renderBlosum62Table();
    }
  }

  if (kind !== lastPanelKind) {
    if (gapInput && !gapEditedByUser) {
      gapInput.value = isProtein ? '-4' : '-2';
    }
    lastPanelKind = kind;
  }

  renderLegendForKind(kind);
}

function renderCellExplanationContent(container, info, kind = 'DNA') {
  container.innerHTML = '';

  if (info.type === 'init') {
    const p = document.createElement('p');
    p.className = 'explain-line';
    p.textContent = info.reason;
    container.appendChild(p);
    return;
  }

  const header = document.createElement('p');
  header.className = 'explain-line';
  header.append(`Cell (${info.row}, ${info.col}): `);
  header.appendChild(createBaseTile(info.char1, kind));
  header.append(' vs ');
  header.appendChild(createBaseTile(info.char2, kind));
  if (kind === 'protein') {
    const s = info.substitutionScore;
    const sStr = s > 0 ? `+${s}` : String(s);
    const desc = info.identical
      ? 'identical residue'
      : info.similar
        ? 'similar residues'
        : 'different residues';
    header.append(`. BLOSUM62 score ${sStr} (${desc}).`);
  } else {
    header.append(info.isMatch ? ', match.' : ', mismatch.');
  }
  container.appendChild(header);

  const calc = document.createElement('p');
  calc.className = 'explain-calc';
  const { diagonal, up, left } = info.candidates;
  const parts = [
    `Diagonal: ${diagonal.sourceValue} + ${formatSigned(diagonal.delta)} = ${diagonal.value}.`,
    `Up: ${up.sourceValue} + ${formatSigned(up.delta)} = ${up.value}.`,
    `Left: ${left.sourceValue} + ${formatSigned(left.delta)} = ${left.value}.`,
  ];
  if (info.mode === 'local') {
    parts.push('Zero floor: 0.');
  }
  const chosenLabel = info.chosen === 'zero' ? 'the zero floor' : info.chosen;
  parts.push(`Best = ${info.best} from ${chosenLabel}.`);
  calc.textContent = parts.join(' ');
  container.appendChild(calc);
}

function renderExplanationForStep(state, step) {
  const el = state.explainEl;
  if (!el) return;

  el.setAttribute('aria-live', state.playing ? 'off' : 'polite');

  if (step.type === 'init') {
    el.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'explain-line';
    p.textContent =
      state.mode === 'local'
        ? 'Initialization: first row and first column start at 0 for local alignment.'
        : `Initialization: first row and first column fill with cumulative gap penalties (${state.gap}).`;
    el.appendChild(p);
    return;
  }

  if (step.type === 'cell') {
    const info = state.scoreFn
      ? explainCell(
          state.result,
          state.seq1,
          state.seq2,
          step.row,
          step.col,
          state.scoreFn,
          state.gap,
          state.mode
        )
      : explainCell(
          state.result,
          state.seq1,
          state.seq2,
          step.row,
          step.col,
          state.match,
          state.mismatch,
          state.gap,
          state.mode
        );
    renderCellExplanationContent(el, info, state.kind);
    return;
  }

  if (step.type === 'traceback') {
    el.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'explain-line';
    const val = state.result.matrix[step.row][step.col];
    if (!step.from) {
      p.textContent = `Traceback starts at (${step.row}, ${step.col}) with score ${val}.`;
    } else {
      const dir = getStepDirection(step.from, [step.row, step.col]);
      p.textContent = `Traceback: moved ${dir} from (${step.from[0]}, ${step.from[1]}) to (${step.row}, ${step.col}).`;
    }
    el.appendChild(p);
    return;
  }

  el.innerHTML = '';
  const p = document.createElement('p');
  p.className = 'explain-line';
  p.textContent = `Alignment complete! Final score: ${state.result.score}. Hover or focus any cell to inspect its calculation.`;
  el.appendChild(p);
}

function getSourceKeys(row, col) {
  if (row >= 1 && col >= 1) {
    return new Set([`${row - 1},${col - 1}`, `${row - 1},${col}`, `${row},${col - 1}`]);
  }
  return new Set();
}

function renderStepState(index) {
  const state = playerState;
  if (!state) return;

  const maxIndex = state.steps.length - 1;
  const clamped = Math.max(0, Math.min(index, maxIndex));
  state.stepIndex = clamped;
  const step = state.steps[clamped];

  const totalBodyCells = state.seq1.length * state.seq2.length;

  // Determine how many body cells and traceback cells are visible at this step purely from `clamped`.
  let visibleBodyCount = 0;
  let visiblePathCount = 0;
  let activeKey = null;
  let sourceKeys = new Set();

  if (step.type === 'init') {
    visibleBodyCount = 0;
    visiblePathCount = 0;
  } else if (step.type === 'cell') {
    visibleBodyCount = clamped;
    visiblePathCount = 0;
    activeKey = `${step.row},${step.col}`;
    sourceKeys = getSourceKeys(step.row, step.col);
  } else if (step.type === 'traceback') {
    visibleBodyCount = totalBodyCells;
    visiblePathCount = step.pathIndex + 1;
    activeKey = `${step.row},${step.col}`;
  } else {
    visibleBodyCount = totalBodyCells;
    visiblePathCount = state.result.path.length;
  }

  const pathSet = new Set();
  for (let p = 0; p < visiblePathCount; p++) {
    const [pr, pc] = state.result.path[p];
    pathSet.add(`${pr},${pc}`);
  }

  const rows = state.result.matrix.length;
  const cols = state.result.matrix[0].length;
  const endKey =
    state.mode === 'local' && state.result.endCell
      ? `${state.result.endCell[0]},${state.result.endCell[1]}`
      : null;

  // If the previously inspected cell is no longer visible (e.g. user scrubbed back), clear inspection.
  if (
    state.inspectedCell &&
    !isCellVisibleAtStep(state, state.inspectedCell.row, state.inspectedCell.col)
  ) {
    state.inspectedCell = null;
  }

  const inspectedKey = state.inspectedCell
    ? `${state.inspectedCell.row},${state.inspectedCell.col}`
    : null;
  const activeSourceKeys = state.inspectedCell
    ? getSourceKeys(state.inspectedCell.row, state.inspectedCell.col)
    : sourceKeys;

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const key = `${i},${j}`;
      const td = state.cellElements.get(key);
      if (!td) continue;

      const isInitCell = i === 0 || j === 0;
      const bodyOrder = isInitCell ? 0 : (i - 1) * state.seq2.length + j;
      const isVisible = isInitCell || bodyOrder <= visibleBodyCount;

      const classes = [];
      if (isVisible) {
        td.textContent = String(state.result.matrix[i][j]);
        if (i >= 1 && j >= 1) {
          const c1 = state.seq1[i - 1];
          const c2 = state.seq2[j - 1];
          if (c1 === c2) {
            classes.push('cell-match');
          } else if (state.kind === 'protein' && state.scoreFn && state.scoreFn(c1, c2) > 0) {
            classes.push('cell-similar');
          }
        }
      } else {
        td.textContent = '\u00a0';
        classes.push('cell-unrevealed');
      }

      if (pathSet.has(key)) {
        classes.push('cell-path-step');
      }
      if (endKey && key === endKey && isVisible && (step.type === 'traceback' || step.type === 'done')) {
        classes.push('cell-end');
      }
      if (activeSourceKeys.has(key)) {
        classes.push('cell-source');
      }
      if (key === activeKey) {
        classes.push('cell-active');
      }
      if (key === inspectedKey) {
        classes.push('cell-inspected');
      }

      td.className = classes.join(' ');
      td.setAttribute('tabindex', key === state.focusedKey ? '0' : '-1');
    }
  }

  // Update controls UI from state
  state.scrubber.value = String(clamped);
  state.stepLabel.textContent = `Step ${clamped} of ${maxIndex}`;
  state.prevBtn.disabled = clamped === 0;
  state.resetBtn.disabled = clamped === 0 && !state.playing;
  state.nextBtn.disabled = clamped === maxIndex;
  state.skipBtn.disabled = clamped === maxIndex;

  if (state.playing) {
    state.playBtn.textContent = 'Pause';
    state.playBtn.setAttribute('aria-label', 'Pause');
  } else if (clamped === maxIndex) {
    state.playBtn.textContent = 'Replay';
    state.playBtn.setAttribute('aria-label', 'Replay from start');
  } else {
    state.playBtn.textContent = 'Play';
    state.playBtn.setAttribute('aria-label', 'Play');
  }

  if (state.inspectedCell) {
    const info = state.scoreFn
      ? explainCell(
          state.result,
          state.seq1,
          state.seq2,
          state.inspectedCell.row,
          state.inspectedCell.col,
          state.scoreFn,
          state.gap,
          state.mode
        )
      : explainCell(
          state.result,
          state.seq1,
          state.seq2,
          state.inspectedCell.row,
          state.inspectedCell.col,
          state.match,
          state.mismatch,
          state.gap,
          state.mode
        );
    state.explainEl.setAttribute('aria-live', state.playing ? 'off' : 'polite');
    renderCellExplanationContent(state.explainEl, info, state.kind);
  } else {
    renderExplanationForStep(state, step);
  }

  // Show odometer score, stat cards, and aligned sequence decode ONLY on the final step.
  if (step.type === 'done') {
    if (!state.lastRenderedDone) {
      state.lastRenderedDone = true;

      const stats = computeAlignmentStats(
        state.result.alignedSeq1,
        state.result.alignedSeq2,
        state.result.columnTypes
      );
      if (!state.hasSavedHistory) {
        state.hasSavedHistory = true;
        addEntry(window.localStorage, {
          seq1: state.seq1,
          seq2: state.seq2,
          algorithm: state.mode,
          match: state.match,
          mismatch: state.mismatch,
          gap: state.gap,
          score: state.result.score,
          identity: stats.identity,
          length: stats.length,
          kind: state.kind,
          matrix: state.kind === 'protein' ? 'BLOSUM62' : null,
        });
        renderHistoryList();
      }
      const { grid: statsGrid, scoreValueEl } = renderStatCards(
        state.result.score,
        stats,
        state.kind === 'protein'
      );
      state.statsHost.innerHTML = '';
      state.statsHost.appendChild(statsGrid);
      if (scoreValueEl) {
        renderOdometer(scoreValueEl, state.result.score);
      }

      const positionsText =
        state.mode === 'local' && state.result.startCell && state.result.endCell
          ? `Sequence 1: positions ${state.result.startCell[0]} to ${state.result.endCell[0]} · Sequence 2: positions ${state.result.startCell[1]} to ${state.result.endCell[1]}`
          : '';

      const matchBases = new Set();
      for (let r = 1; r <= state.seq1.length; r++) {
        for (let c = 1; c <= state.seq2.length; c++) {
          if (state.seq1[r - 1] === state.seq2[c - 1]) {
            matchBases.add(state.seq1[r - 1]);
          }
        }
      }
      if (matchBases.size > 0) {
        pulseBackground([...matchBases]);
      }

      state.alignmentHost.innerHTML = '';
      renderAlignment(
        state.result.alignedSeq1,
        state.result.alignedSeq2,
        0,
        ({ matches, mismatches, gaps }) => {
          if (!state.hasShownDoneToast) {
            state.hasShownDoneToast = true;
            showToast({
              type: 'success',
              title: 'Alignment complete',
              message: `Score ${state.result.score}, ${matches} matches, ${mismatches} mismatches, ${gaps} gaps`,
            });
          }
        },
        positionsText,
        state.alignmentHost,
        {
          algorithm: state.mode,
          seq1: state.seq1,
          seq2: state.seq2,
          id1: sequenceRecords[1]?.id || 'sequence_1',
          id2: sequenceRecords[2]?.id || 'sequence_2',
          match: state.match,
          mismatch: state.mismatch,
          gap: state.gap,
          kind: state.kind,
          substitutionMatrix: state.kind === 'protein' ? 'BLOSUM62' : null,
          result: state.result,
        },
        false,
        state.kind,
        state.result.columnTypes
      );
    }
  } else if (state.lastRenderedDone) {
    state.lastRenderedDone = false;
    clearDecodeTimers();
    state.statsHost.innerHTML = '';
    state.alignmentHost.innerHTML = '';
  }
}

function isCellVisibleAtStep(state, row, col) {
  if (row === 0 || col === 0) return true;
  const step = state.steps[state.stepIndex];
  if (step.type === 'traceback' || step.type === 'done') return true;
  if (step.type === 'init') return false;
  const bodyOrder = (row - 1) * state.seq2.length + col;
  return bodyOrder <= state.stepIndex;
}

function setRovingFocus(state, row, col) {
  const nextKey = `${row},${col}`;
  const prevTd = state.cellElements.get(state.focusedKey);
  const nextTd = state.cellElements.get(nextKey);
  if (prevTd) {
    prevTd.setAttribute('tabindex', '-1');
  }
  state.focusedKey = nextKey;
  if (nextTd) {
    nextTd.setAttribute('tabindex', '0');
  }
  return nextTd;
}

function updateInspectionView(state) {
  const step = state.steps[state.stepIndex];
  const stepSourceKeys = step.type === 'cell' ? getSourceKeys(step.row, step.col) : new Set();
  const activeSourceKeys = state.inspectedCell
    ? getSourceKeys(state.inspectedCell.row, state.inspectedCell.col)
    : stepSourceKeys;
  const inspectedKey = state.inspectedCell
    ? `${state.inspectedCell.row},${state.inspectedCell.col}`
    : null;

  for (const [key, td] of state.cellElements.entries()) {
    td.classList.toggle('cell-source', activeSourceKeys.has(key));
    td.classList.toggle('cell-inspected', key === inspectedKey);
  }

  if (state.inspectedCell) {
    const info = state.scoreFn
      ? explainCell(
          state.result,
          state.seq1,
          state.seq2,
          state.inspectedCell.row,
          state.inspectedCell.col,
          state.scoreFn,
          state.gap,
          state.mode
        )
      : explainCell(
          state.result,
          state.seq1,
          state.seq2,
          state.inspectedCell.row,
          state.inspectedCell.col,
          state.match,
          state.mismatch,
          state.gap,
          state.mode
        );
    state.explainEl.setAttribute('aria-live', state.playing ? 'off' : 'polite');
    renderCellExplanationContent(state.explainEl, info, state.kind);
  } else {
    renderExplanationForStep(state, step);
  }
}

function attachGridInteractions(state) {
  const table = state.table;
  const rows = state.result.matrix.length;
  const cols = state.result.matrix[0].length;

  table.addEventListener('pointerover', (event) => {
    const td = event.target.closest('td[data-row][data-col]');
    if (!td || !table.contains(td)) return;

    const row = Number(td.dataset.row);
    const col = Number(td.dataset.col);
    if (!isCellVisibleAtStep(state, row, col)) return;

    state.inspectedCell = { row, col };
    updateInspectionView(state);
  });

  table.addEventListener('pointerleave', () => {
    if (state.inspectedCell !== null) {
      state.inspectedCell = null;
      updateInspectionView(state);
    }
  });

  table.addEventListener('click', (event) => {
    const td = event.target.closest('td[data-row][data-col]');
    if (!td || !table.contains(td)) return;

    const row = Number(td.dataset.row);
    const col = Number(td.dataset.col);
    if (!isCellVisibleAtStep(state, row, col)) return;

    setRovingFocus(state, row, col);
    state.inspectedCell = { row, col };
    updateInspectionView(state);
  });

  table.addEventListener('focusin', (event) => {
    const td = event.target.closest('td[data-row][data-col]');
    if (!td || !table.contains(td)) return;

    const row = Number(td.dataset.row);
    const col = Number(td.dataset.col);
    setRovingFocus(state, row, col);

    if (isCellVisibleAtStep(state, row, col)) {
      state.inspectedCell = { row, col };
      updateInspectionView(state);
    }
  });

  table.addEventListener('focusout', (event) => {
    if (event.relatedTarget && table.contains(event.relatedTarget)) {
      return;
    }
    if (state.inspectedCell !== null) {
      state.inspectedCell = null;
      updateInspectionView(state);
    }
  });

  table.addEventListener('keydown', (event) => {
    const td = event.target.closest('td[data-row][data-col]');
    if (!td || !table.contains(td)) return;

    let dRow = 0;
    let dCol = 0;
    if (event.key === 'ArrowUp') dRow = -1;
    else if (event.key === 'ArrowDown') dRow = 1;
    else if (event.key === 'ArrowLeft') dCol = -1;
    else if (event.key === 'ArrowRight') dCol = 1;
    else return;

    event.preventDefault();

    const nextRow = Number(td.dataset.row) + dRow;
    const nextCol = Number(td.dataset.col) + dCol;
    if (nextRow < 0 || nextRow >= rows || nextCol < 0 || nextCol >= cols) return;
    if (!isCellVisibleAtStep(state, nextRow, nextCol)) return;

    const nextTd = setRovingFocus(state, nextRow, nextCol);
    if (nextTd) {
      nextTd.focus();
    }
  });
}

function getStepDelayMs(step, speed) {
  const safeSpeed = Math.max(0.25, Math.min(4, speed || 1));
  if (step.type === 'init') return 100 / safeSpeed;
  if (step.type === 'traceback') return 150 / safeSpeed;
  return 60 / safeSpeed;
}

function scheduleNextStep() {
  const state = playerState;
  if (!state || !state.playing) return;

  stopPlayerTimer();
  const maxIndex = state.steps.length - 1;

  if (state.stepIndex >= maxIndex) {
    state.playing = false;
    renderStepState(maxIndex);
    return;
  }

  const currentStep = state.steps[state.stepIndex];
  const delay = getStepDelayMs(currentStep, state.speed);

  state.timerId = setTimeout(() => {
    state.timerId = null;
    if (!playerState || playerState !== state || !state.playing) return;

    const nextIdx = state.stepIndex + 1;
    if (nextIdx >= maxIndex) {
      state.playing = false;
      renderStepState(maxIndex);
    } else {
      renderStepState(nextIdx);
      scheduleNextStep();
    }
  }, delay);
}

function pausePlayer() {
  if (!playerState) return;
  playerState.playing = false;
  stopPlayerTimer();
  renderStepState(playerState.stepIndex);
}

function playPlayer() {
  if (!playerState) return;
  const maxIndex = playerState.steps.length - 1;
  if (playerState.stepIndex >= maxIndex) {
    playerState.stepIndex = 0;
  }
  playerState.playing = true;
  renderStepState(playerState.stepIndex);
  scheduleNextStep();
}

function createPlayerControls(maxIndex) {
  const bar = document.createElement('div');
  bar.className = 'player-controls';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Alignment step controls');

  const btnGroup = document.createElement('div');
  btnGroup.className = 'player-buttons';

  const makeBtn = (label, text, cls = 'player-btn') => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.setAttribute('aria-label', label);
    btn.textContent = text;
    return btn;
  };

  const resetBtn = makeBtn('Reset', 'Reset');
  const prevBtn = makeBtn('Previous step', 'Prev');
  const playBtn = makeBtn('Play', 'Play', 'player-btn player-btn-primary');
  const nextBtn = makeBtn('Next step', 'Next');
  const skipBtn = makeBtn('Skip to end', 'Skip');

  btnGroup.append(resetBtn, prevBtn, playBtn, nextBtn, skipBtn);

  const speedGroup = document.createElement('label');
  speedGroup.className = 'player-slider-group';
  const speedText = document.createElement('span');
  speedText.textContent = 'Speed ';
  const speedLabel = document.createElement('strong');
  speedLabel.textContent = '1x';
  speedText.appendChild(speedLabel);

  const speedInput = document.createElement('input');
  speedInput.type = 'range';
  speedInput.min = '0.25';
  speedInput.max = '4';
  speedInput.step = '0.25';
  speedInput.value = '1';
  speedInput.setAttribute('aria-label', 'Playback speed');
  speedGroup.append(speedText, speedInput);

  const scrubGroup = document.createElement('div');
  scrubGroup.className = 'player-scrubber-group';

  const stepLabel = document.createElement('span');
  stepLabel.className = 'player-step-label';
  stepLabel.textContent = `Step 0 of ${maxIndex}`;

  const scrubber = document.createElement('input');
  scrubber.type = 'range';
  scrubber.min = '0';
  scrubber.max = String(maxIndex);
  scrubber.step = '1';
  scrubber.value = '0';
  scrubber.className = 'player-scrubber';
  scrubber.setAttribute('aria-label', 'Alignment step scrubber');

  scrubGroup.append(stepLabel, scrubber);

  bar.append(btnGroup, speedGroup, scrubGroup);

  return {
    bar,
    playBtn,
    prevBtn,
    nextBtn,
    resetBtn,
    skipBtn,
    speedInput,
    speedLabel,
    scrubber,
    stepLabel,
  };
}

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

function renderPreview(textareaId, previewId, kind = 'DNA') {
  const textarea = document.getElementById(textareaId);
  const preview = document.getElementById(previewId);

  if (!textarea || !preview) {
    return;
  }

  const cleaned = cleanSequence(textarea.value);
  const prevLength = previousPreviewLengths.get(previewId) ?? 0;
  preview.innerHTML = '';

  const invalidChars = [];
  const allowed = kind === 'protein' ? PROTEIN_ALPHABET : VALID_BASES;

  for (let i = 0; i < cleaned.length; i++) {
    const char = cleaned[i];
    const tile = document.createElement('span');
    tile.classList.add('base');
    tile.textContent = char;

    if (allowed.has(char)) {
      tile.classList.add(getLetterClass(char, kind));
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

function createBaseTile(char, kind = 'DNA') {
  const tile = document.createElement('span');
  tile.classList.add('base');
  tile.textContent = char;
  tile.classList.add(getLetterClass(char, kind));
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

function computeAlignmentStats(alignedSeq1, alignedSeq2, columnTypes = null) {
  let matches = 0;
  let similar = 0;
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
    } else if (columnTypes && columnTypes[i] === 'similar') {
      similar += 1;
    } else {
      mismatches += 1;
    }
  }

  const identity = length > 0 ? ((matches / length) * 100).toFixed(1) : '0.0';
  const similarity = length > 0 ? (((matches + similar) / length) * 100).toFixed(1) : '0.0';
  return { matches, similar, mismatches, gaps, length, identity, similarity };
}

function renderStatCards(score, stats, isProtein = false) {
  const grid = document.createElement('div');
  grid.className = 'stats-grid';
  grid.setAttribute('aria-label', 'Alignment summary statistics');

  const items = isProtein
    ? [
        { label: 'Score', value: score, isOdometer: true },
        { label: 'Identity', value: `${stats.identity}%` },
        { label: 'Similarity', value: `${stats.similarity}%` },
        { label: 'Length', value: String(stats.length) },
        { label: 'Identical', value: String(stats.matches) },
        { label: 'Similar', value: String(stats.similar) },
        { label: 'Mismatches', value: String(stats.mismatches) },
        { label: 'Gaps', value: String(stats.gaps) },
      ]
    : [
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

function triggerTextDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback.
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function createExportButtons(exportData, matrixHidden = false) {
  const group = document.createElement('div');
  group.className = 'export-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Export alignment');

  const dateStamp = new Date().toISOString().slice(0, 10);
  const modeTag = exportData.algorithm;

  const reportBtn = document.createElement('button');
  reportBtn.type = 'button';
  reportBtn.className = 'secondary-btn';
  reportBtn.textContent = 'Download report (.txt)';
  reportBtn.addEventListener('click', () => {
    const text = buildTextReport({ ...exportData, date: dateStamp });
    triggerTextDownload(`alignment-${modeTag}-${dateStamp}.txt`, text, 'text/plain;charset=utf-8');
    showToast({
      type: 'success',
      title: 'Report downloaded',
      message: `Saved alignment-${modeTag}-${dateStamp}.txt`,
    });
  });

  const summaryBtn = document.createElement('button');
  summaryBtn.type = 'button';
  summaryBtn.className = 'secondary-btn';
  summaryBtn.textContent = 'Download summary (.csv)';
  summaryBtn.addEventListener('click', () => {
    const csv = buildSummaryCsv(exportData);
    triggerTextDownload(`alignment-${modeTag}-summary-${dateStamp}.csv`, csv, 'text/csv;charset=utf-8');
    showToast({
      type: 'success',
      title: 'Report downloaded',
      message: `Saved alignment-${modeTag}-summary-${dateStamp}.csv`,
    });
  });

  const matrixBtn = document.createElement('button');
  matrixBtn.type = 'button';
  matrixBtn.className = 'secondary-btn';
  matrixBtn.textContent = 'Download matrix (.csv)';

  if (matrixHidden) {
    matrixBtn.disabled = true;
    matrixBtn.title = 'Matrix is hidden for long sequences.';
  } else {
    matrixBtn.addEventListener('click', () => {
      if (exportData.algorithm === 'compare' && exportData.globalResult && exportData.localResult) {
        const gCsv = buildMatrixCsv({
          seq1: exportData.seq1,
          seq2: exportData.seq2,
          matrix: exportData.globalResult.matrix,
        });
        triggerTextDownload(`alignment-global-matrix-${dateStamp}.csv`, gCsv, 'text/csv;charset=utf-8');

        if (exportData.localResult.score > 0) {
          const lCsv = buildMatrixCsv({
            seq1: exportData.seq1,
            seq2: exportData.seq2,
            matrix: exportData.localResult.matrix,
          });
          setTimeout(() => {
            triggerTextDownload(`alignment-local-matrix-${dateStamp}.csv`, lCsv, 'text/csv;charset=utf-8');
          }, 120);
        }
      } else if (exportData.result) {
        const mCsv = buildMatrixCsv({
          seq1: exportData.seq1,
          seq2: exportData.seq2,
          matrix: exportData.result.matrix,
        });
        triggerTextDownload(`alignment-${modeTag}-matrix-${dateStamp}.csv`, mCsv, 'text/csv;charset=utf-8');
      }

      showToast({
        type: 'success',
        title: 'Report downloaded',
        message: 'Scoring matrix CSV saved.',
      });
    });
  }

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'secondary-btn';
  shareBtn.textContent = 'Share';
  shareBtn.addEventListener('click', async () => {
    const query = encodeAnalysis({
      seq1: exportData.seq1,
      seq2: exportData.seq2,
      algorithm: exportData.algorithm,
      typeOption: selectedTypeOption,
      match: exportData.match,
      mismatch: exportData.mismatch,
      gap: exportData.gap,
    });
    const url = `${location.origin}${location.pathname}?${query}#analysis`;
    if (url.length > 2000) {
      showToast({
        type: 'error',
        title: 'Sequences too long',
        message: 'These sequences are too long to share by link.',
      });
      return;
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Alignment Visualizer',
          text: 'Check out this sequence alignment',
          url,
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    const copied = await copyText(url);
    showToast(
      copied
        ? { type: 'success', title: 'Link copied', message: 'Share URL copied to clipboard.' }
        : { type: 'error', title: 'Copy failed', message: 'Could not copy the share link.' }
    );
  });

  group.append(reportBtn, summaryBtn, matrixBtn, shareBtn);
  return group;
}

function renderAlignment(
  alignedSeq1,
  alignedSeq2,
  waveDelayMs = 1800,
  onRevealComplete = null,
  positionsText = '',
  targetContainer = null,
  exportData = null,
  matrixHidden = false,
  kind = 'DNA',
  columnTypes = null
) {
  const resultArea = targetContainer || document.getElementById('result-area');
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

  let matches = 0;
  let mismatches = 0;
  let gaps = 0;
  const isLongAlignment = alignedSeq1.length > LONG_ALIGNMENT_THRESHOLD;

  const columns = [];
  const wrapper = document.createElement('div');
  wrapper.className = 'alignment-wrapper';
  wrapper.setAttribute('aria-hidden', 'true');

  if (isLongAlignment) {
    for (let i = 0; i < alignedSeq1.length; i++) {
      const c1 = alignedSeq1[i];
      const c2 = alignedSeq2[i];
      if (c1 === '-' || c2 === '-') gaps += 1;
      else if (c1 === c2) matches += 1;
      else mismatches += 1;
    }
    wrapper.appendChild(renderBlockAlignment(alignedSeq1, alignedSeq2, 1, 1, kind, columnTypes));
  } else {
    const row1 = document.createElement('div');
    row1.className = 'alignment-row';

    const matchRow = document.createElement('div');
    matchRow.className = 'alignment-row';

    const row2 = document.createElement('div');
    row2.className = 'alignment-row';

    for (let i = 0; i < alignedSeq1.length; i++) {
      const c1 = alignedSeq1[i];
      const c2 = alignedSeq2[i];

      let isMatch = false;
      let isSimilar = false;
      if (c1 === '-' || c2 === '-') {
        gaps += 1;
      } else if (c1 === c2) {
        matches += 1;
        isMatch = true;
      } else if (columnTypes && columnTypes[i] === 'similar') {
        isSimilar = true;
      } else {
        mismatches += 1;
      }

      const tile1 = document.createElement('span');
      const tile2 = document.createElement('span');
      const marker = document.createElement('span');
      marker.className = 'match-marker';

      if (reducedMotion) {
        tile1.className = `base ${getLetterClass(c1, kind)}`;
        tile1.textContent = c1;
        tile2.className = `base ${getLetterClass(c2, kind)}`;
        tile2.textContent = c2;
        if (isMatch) {
          marker.textContent = '|';
        } else if (isSimilar) {
          marker.textContent = ':';
          marker.classList.add('match-marker-similar');
        } else {
          marker.textContent = ' ';
        }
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

      columns.push({ c1, c2, isMatch, isSimilar, tile1, tile2, marker, locked: reducedMotion });
    }

    wrapper.appendChild(row1);
    wrapper.appendChild(matchRow);
    wrapper.appendChild(row2);
  }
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
  if (exportData) {
    actions.appendChild(createExportButtons(exportData, matrixHidden));
  }
  container.appendChild(actions);

  resultArea.appendChild(container);

  if (reducedMotion || isLongAlignment || columns.length === 0) {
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
        col.tile1.className = `base ${getLetterClass(col.c1, kind)}`;
        col.tile1.textContent = col.c1;
        col.tile2.className = `base ${getLetterClass(col.c2, kind)}`;
        col.tile2.textContent = col.c2;
        if (col.isMatch) {
          col.marker.textContent = '|';
        } else if (col.isSimilar) {
          col.marker.textContent = ':';
          col.marker.classList.add('match-marker-similar');
        } else {
          col.marker.textContent = ' ';
        }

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

function renderMatrix(seq1, seq2, matrix, isStepMatrix = false, kind = 'DNA', scoreFn = null) {
  const resultArea = document.getElementById('result-area');
  if (!resultArea) {
    return null;
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'matrix-wrapper';

  const table = document.createElement('table');
  table.className = isStepMatrix ? 'matrix-table step-matrix' : 'matrix-table';
  if (isStepMatrix) {
    table.setAttribute('role', 'grid');
    table.setAttribute('aria-label', 'Sequence alignment scoring matrix');
  }

  const cellElements = new Map();

  // Top header row: blank corner, blank gap column header, then each letter of seq2.
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  if (isStepMatrix) {
    headerRow.setAttribute('role', 'row');
  }
  const cornerTh = document.createElement('th');
  const gapTh = document.createElement('th');
  if (isStepMatrix) {
    cornerTh.setAttribute('role', 'columnheader');
    gapTh.setAttribute('role', 'columnheader');
  }
  headerRow.appendChild(cornerTh);
  headerRow.appendChild(gapTh);

  for (const char of seq2) {
    const th = document.createElement('th');
    if (isStepMatrix) {
      th.setAttribute('role', 'columnheader');
    }
    th.appendChild(createBaseTile(char, kind));
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  // Body rows: first row has a blank left header (gap row), then one row per letter of seq1.
  const tbody = document.createElement('tbody');
  for (let i = 0; i < matrix.length; i++) {
    const row = document.createElement('tr');
    if (isStepMatrix) {
      row.setAttribute('role', 'row');
    }

    const rowHeader = document.createElement('th');
    if (isStepMatrix) {
      rowHeader.setAttribute('role', 'rowheader');
    }
    if (i > 0) {
      rowHeader.appendChild(createBaseTile(seq1[i - 1], kind));
    }
    row.appendChild(rowHeader);

    for (let j = 0; j < matrix[i].length; j++) {
      const td = document.createElement('td');
      td.textContent = matrix[i][j];
      td.dataset.row = i;
      td.dataset.col = j;
      if (isStepMatrix) {
        td.setAttribute('role', 'gridcell');
        td.setAttribute('tabindex', i === 0 && j === 0 ? '0' : '-1');
      } else {
        td.style.setProperty('--cell-delay', `${Math.min((i + j) * 40, 1500)}ms`);
      }

      if (i >= 1 && j >= 1) {
        const c1 = seq1[i - 1];
        const c2 = seq2[j - 1];
        if (c1 === c2) {
          td.classList.add('cell-match');
          td.dataset.base = c1;
        } else if (kind === 'protein' && scoreFn && scoreFn(c1, c2) > 0) {
          td.classList.add('cell-similar');
        }
      }

      cellElements.set(`${i},${j}`, td);
      row.appendChild(td);
    }

    tbody.appendChild(row);
  }

  table.appendChild(tbody);
  wrapper.appendChild(table);
  attachMatrixScaler(wrapper, seq2.length + 2, {
    minSize: 26,
    maxSize: 56,
    showHint: true,
  });
  if (!isStepMatrix) {
    resultArea.innerHTML = '';
    resultArea.appendChild(wrapper);
  }
  return { wrapper, table, cellElements };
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

function renderStaticCompareAlignment(
  alignedSeq1,
  alignedSeq2,
  positionsText = '',
  kind = 'DNA',
  columnTypes = null
) {
  const container = document.createElement('div');
  container.className = 'alignment-section compare-alignment';

  const heading = document.createElement('h3');
  heading.className = 'alignment-heading';
  heading.textContent = 'Aligned Sequences';
  container.appendChild(heading);

  const wrapper = document.createElement('div');
  wrapper.className = 'alignment-wrapper';

  if (alignedSeq1.length > LONG_ALIGNMENT_THRESHOLD) {
    wrapper.appendChild(renderBlockAlignment(alignedSeq1, alignedSeq2, 1, 1, kind, columnTypes));
  } else {
    const row1 = document.createElement('div');
    row1.className = 'alignment-row';
    const matchRow = document.createElement('div');
    matchRow.className = 'alignment-row';
    const row2 = document.createElement('div');
    row2.className = 'alignment-row';

    for (let i = 0; i < alignedSeq1.length; i++) {
      const c1 = alignedSeq1[i];
      const c2 = alignedSeq2[i];
      row1.appendChild(createBaseTile(c1, kind));
      row2.appendChild(createBaseTile(c2, kind));

      const marker = document.createElement('span');
      marker.className = 'match-marker';
      if (c1 !== '-' && c1 === c2) {
        marker.textContent = '|';
      } else if (columnTypes && columnTypes[i] === 'similar') {
        marker.textContent = ':';
        marker.classList.add('match-marker-similar');
      } else {
        marker.textContent = ' ';
      }
      matchRow.appendChild(marker);
    }

    wrapper.append(row1, matchRow, row2);
  }
  container.appendChild(wrapper);

  if (positionsText) {
    const posEl = document.createElement('p');
    posEl.className = 'alignment-positions';
    posEl.textContent = positionsText;
    container.appendChild(posEl);
  }

  return container;
}

function buildCompareSummaryText(seq1, seq2, summary) {
  const { globalScore, localScore, region } = summary;
  if (!region || localScore === 0) {
    return `Global aligns all ${seq1.length} letters of Sequence 1 and ${seq2.length} letters of Sequence 2 and scores ${globalScore}. Local found no positive-scoring region (score 0). A local score is never lower than a global score.`;
  }

  const regionText = `positions ${region.seq1.start} to ${region.seq1.end} of Sequence 1 and ${region.seq2.start} to ${region.seq2.end} of Sequence 2`;

  if (localScore === globalScore) {
    return `Global aligns all ${seq1.length} and ${seq2.length} letters and scores ${globalScore}. Local aligns the best region (${regionText}) and ties with the same score of ${localScore}. A local score is never lower than a global score.`;
  }

  return `Global aligns all ${seq1.length} and ${seq2.length} letters and scores ${globalScore}. Local aligns only the best region (${regionText}) and scores ${localScore}. A local score is never lower than a global score.`;
}

function buildComparePanel({
  headingId,
  title,
  data,
  seq1,
  seq2,
  isLocal,
  hideMatrices,
  kind = 'DNA',
  scoreFn = null,
}) {
  const panel = document.createElement('section');
  panel.className = 'compare-panel';
  panel.setAttribute('aria-labelledby', headingId);

  const headerRow = document.createElement('div');
  headerRow.className = 'compare-panel-header';

  const heading = document.createElement('h2');
  heading.id = headingId;
  heading.textContent = title;

  const openPlayerBtn = document.createElement('button');
  openPlayerBtn.type = 'button';
  openPlayerBtn.className = 'secondary-btn compare-open-btn';
  openPlayerBtn.textContent = 'Open in step player';
  openPlayerBtn.addEventListener('click', () => {
    const algoSelect = document.getElementById('algorithm');
    if (algoSelect) {
      algoSelect.value = isLocal ? 'sw' : 'nw';
      handleAlignClick();
    }
  });

  headerRow.append(heading, openPlayerBtn);
  panel.appendChild(headerRow);

  if (isLocal && data.score === 0) {
    const emptyMsg = document.createElement('p');
    emptyMsg.className = 'result-message';
    emptyMsg.textContent = 'No local similarity found with these settings.';
    panel.appendChild(emptyMsg);
    return { panel, scoreValueEl: null, score: 0 };
  }

  const isProtein = kind === 'protein';
  const stats = computeAlignmentStats(data.alignedSeq1, data.alignedSeq2, data.columnTypes);
  const { grid: statsGrid, scoreValueEl } = renderStatCards(data.score, stats, isProtein);
  statsGrid.classList.add('stats-grid-compact');
  panel.appendChild(statsGrid);

  if (hideMatrices) {
    const note = document.createElement('p');
    note.className = 'result-message compare-matrix-note';
    note.textContent = 'Matrices are hidden for long sequences.';
    panel.appendChild(note);
  } else {
    const { wrapper, table, cellElements } = renderMatrix(
      seq1,
      seq2,
      data.matrix,
      true,
      kind,
      scoreFn
    );
    table.classList.remove('step-matrix');
    table.classList.add('compare-matrix');

    for (const td of cellElements.values()) {
      td.removeAttribute('tabindex');
      td.removeAttribute('role');
      td.style.setProperty('--cell-delay', '0ms');
    }

    const pathExtraCap = 1800;
    data.path.forEach(([row, col], idx) => {
      const td = cellElements.get(`${row},${col}`);
      if (td) {
        td.classList.add('cell-path');
        td.style.setProperty('--path-delay', `${Math.min(idx * 100, pathExtraCap)}ms`);
      }
    });

    if (isLocal && data.endCell) {
      const endEl = cellElements.get(`${data.endCell[0]},${data.endCell[1]}`);
      if (endEl) {
        endEl.classList.add('cell-end');
      }
    }

    panel.appendChild(wrapper);
  }

  const positionsText =
    isLocal && data.startCell && data.endCell
      ? `Sequence 1: positions ${data.startCell[0]} to ${data.endCell[0]} · Sequence 2: positions ${data.startCell[1]} to ${data.endCell[1]}`
      : '';

  panel.appendChild(
    renderStaticCompareAlignment(
      data.alignedSeq1,
      data.alignedSeq2,
      positionsText,
      kind,
      data.columnTypes
    )
  );

  return { panel, scoreValueEl, score: data.score };
}

function createCoverageBars(seq1, seq2, region) {
  if (!region) return null;

  const wrap = document.createElement('div');
  wrap.className = 'coverage-bars';

  const makeBar = (label, seqLen, start, end) => {
    const count = end - start + 1;
    const leftPct = ((start - 1) / seqLen) * 100;
    const widthPct = (count / seqLen) * 100;

    const row = document.createElement('div');
    row.className = 'coverage-row';

    const caption = document.createElement('p');
    caption.className = 'coverage-label';
    caption.textContent = `${label} · positions ${start} to ${end} (${count} of ${seqLen} letters)`;

    const track = document.createElement('div');
    track.className = 'coverage-track';
    track.setAttribute('role', 'img');
    track.setAttribute(
      'aria-label',
      `Local alignment covers positions ${start} to ${end} of ${label} (${count} of ${seqLen} letters)`
    );

    const fill = document.createElement('div');
    fill.className = 'coverage-fill';
    fill.style.left = `${leftPct.toFixed(2)}%`;
    fill.style.width = `${widthPct.toFixed(2)}%`;

    track.appendChild(fill);
    row.append(caption, track);
    return { row, fill };
  };

  const b1 = makeBar('Sequence 1', seq1.length, region.seq1.start, region.seq1.end);
  const b2 = makeBar('Sequence 2', seq2.length, region.seq2.start, region.seq2.end);
  wrap.append(b1.row, b2.row);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    b1.fill.classList.add('is-visible');
    b2.fill.classList.add('is-visible');
  } else {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        b1.fill.classList.add('is-visible');
        b2.fill.classList.add('is-visible');
      });
    });
  }

  return wrap;
}

function renderCompareView(resultArea, seq1, seq2, match, mismatch, gap, kind = 'DNA') {
  const isProtein = kind === 'protein';
  const scoreFn = isProtein ? blosum62Score : null;
  const cmp = isProtein
    ? compareAlignments(seq1, seq2, blosum62Score, gap)
    : compareAlignments(seq1, seq2, match, mismatch, gap);
  const { global, local, summary } = cmp;
  const hideMatrices = seq1.length * seq2.length > 2500;

  resultArea.innerHTML = '';

  const summaryCard = document.createElement('section');
  summaryCard.id = 'compare-summary-card';
  summaryCard.className = 'compare-summary-card';
  summaryCard.setAttribute('aria-labelledby', 'compare-summary-heading');

  const summaryHeading = document.createElement('h2');
  summaryHeading.id = 'compare-summary-heading';
  summaryHeading.textContent = 'Comparison';

  const summaryText = document.createElement('p');
  summaryText.className = 'compare-summary-text';
  summaryText.textContent = buildCompareSummaryText(seq1, seq2, summary);

  summaryCard.append(summaryHeading, summaryText);
  const coverageEl = createCoverageBars(seq1, seq2, summary.region);
  if (coverageEl) {
    summaryCard.appendChild(coverageEl);
  }
  resultArea.appendChild(summaryCard);

  const grid = document.createElement('div');
  grid.className = 'compare-grid';

  const globalPanel = buildComparePanel({
    headingId: 'compare-global-heading',
    title: 'Global (Needleman-Wunsch)',
    data: global,
    seq1,
    seq2,
    isLocal: false,
    hideMatrices,
    kind,
    scoreFn,
  });

  const localPanel = buildComparePanel({
    headingId: 'compare-local-heading',
    title: 'Local (Smith-Waterman)',
    data: local,
    seq1,
    seq2,
    isLocal: true,
    hideMatrices,
    kind,
    scoreFn,
  });

  grid.append(globalPanel.panel, localPanel.panel);
  resultArea.appendChild(grid);

  const exportBar = document.createElement('div');
  exportBar.className = 'alignment-actions compare-export-bar';
  exportBar.appendChild(
    createExportButtons(
      {
        algorithm: 'compare',
        seq1,
        seq2,
        id1: sequenceRecords[1]?.id || 'sequence_1',
        id2: sequenceRecords[2]?.id || 'sequence_2',
        match,
        mismatch,
        gap,
        kind,
        substitutionMatrix: isProtein ? 'BLOSUM62' : null,
        globalResult: global,
        localResult: local,
      },
      hideMatrices
    )
  );
  resultArea.appendChild(exportBar);

  if (globalPanel.scoreValueEl) {
    renderOdometer(globalPanel.scoreValueEl, globalPanel.score);
  }
  if (localPanel.scoreValueEl) {
    renderOdometer(localPanel.scoreValueEl, localPanel.score);
  }

  showToast({
    type: 'success',
    title: 'Comparison complete',
    message: `Global ${summary.globalScore}, local ${summary.localScore}.`,
  });
}

function renderValidationWarnings(validation) {
  const host = document.getElementById('validation-warnings');
  if (!host) {
    return;
  }

  host.innerHTML = '';
  if (!validation || validation.warnings.length === 0) {
    host.hidden = true;
    return;
  }

  const text = document.createElement('span');
  text.textContent = validation.warnings.join(' ');
  host.appendChild(text);

  if (validation.canConvert) {
    const convertBtn = document.createElement('button');
    convertBtn.type = 'button';
    convertBtn.className = 'secondary-btn';
    convertBtn.textContent = 'Convert both to DNA';
    convertBtn.addEventListener('click', () => {
      const seq1Input = document.getElementById('seq1');
      const seq2Input = document.getElementById('seq2');
      if (seq1Input) seq1Input.value = convertToDna(seq1Input.value);
      if (seq2Input) seq2Input.value = convertToDna(seq2Input.value);
      syncPreviewsAndBackground();
      host.hidden = true;
    });
    host.appendChild(convertBtn);
  }

  host.hidden = false;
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

  stopPlayerTimer();
  playerState = null;
  clearDecodeTimers();

  const validation = validateForAlignment(seq1, seq2, selectedTypeOption);
  renderValidationWarnings(validation);

  if (!validation.ok) {
    showResultMessage(validation.errors.join(' '), true);
    return;
  }

  const kind = validation.resolvedType || getEffectiveKind(seq1, seq2);
  const isProtein = kind === 'protein';
  const scoreFn = isProtein ? blosum62Score : null;

  if (algorithm === 'both') {
    renderCompareView(resultArea, seq1, seq2, match, mismatch, gap, kind);
    return;
  }

  const isLocal = algorithm === 'sw';
  const mode = isLocal ? 'local' : 'global';
  const result = isProtein
    ? isLocal
      ? smithWatermanWith(seq1, seq2, blosum62Score, gap)
      : needlemanWunschWith(seq1, seq2, blosum62Score, gap)
    : isLocal
      ? smithWaterman(seq1, seq2, match, mismatch, gap)
      : needlemanWunsch(seq1, seq2, match, mismatch, gap);

  if (isLocal && result.score === 0) {
    showResultMessage('No local similarity found with these settings.');
    return;
  }

  resultArea.innerHTML = '';

  // For long sequences (len1 * len2 > 2500), skip the matrix and step player.
  if (seq1.length * seq2.length > LONG_MATRIX_THRESHOLD) {
    const stats = computeAlignmentStats(result.alignedSeq1, result.alignedSeq2, result.columnTypes);
    const { grid: statsGrid, scoreValueEl } = renderStatCards(result.score, stats, isProtein);
    resultArea.appendChild(statsGrid);
    if (scoreValueEl) {
      renderOdometer(scoreValueEl, result.score);
    }

    addEntry(window.localStorage, {
      seq1,
      seq2,
      algorithm: mode,
      match,
      mismatch,
      gap,
      score: result.score,
      identity: stats.identity,
      length: stats.length,
      kind,
      matrix: isProtein ? 'BLOSUM62' : null,
    });
    renderHistoryList();

    const note = document.createElement('p');
    note.className = 'result-message compare-matrix-note';
    note.textContent = 'Matrix hidden for long sequences.';
    resultArea.appendChild(note);

    const alignmentHost = document.createElement('div');
    alignmentHost.className = 'alignment-host';
    resultArea.appendChild(alignmentHost);

    const positionsText =
      isLocal && result.startCell && result.endCell
        ? `Sequence 1: positions ${result.startCell[0]} to ${result.endCell[0]} · Sequence 2: positions ${result.startCell[1]} to ${result.endCell[1]}`
        : '';

    renderAlignment(
      result.alignedSeq1,
      result.alignedSeq2,
      0,
      ({ matches, mismatches, gaps }) => {
        showToast({
          type: 'success',
          title: 'Alignment complete',
          message: `Score ${result.score}, ${matches} matches, ${mismatches} mismatches, ${gaps} gaps`,
        });
      },
      positionsText,
      alignmentHost,
      {
        algorithm: mode,
        seq1,
        seq2,
        id1: sequenceRecords[1]?.id || 'sequence_1',
        id2: sequenceRecords[2]?.id || 'sequence_2',
        match,
        mismatch,
        gap,
        kind,
        substitutionMatrix: isProtein ? 'BLOSUM62' : null,
        result,
      },
      true,
      kind,
      result.columnTypes
    );
    return;
  }

  const statsHost = document.createElement('div');
  statsHost.className = 'stats-host';
  resultArea.appendChild(statsHost);

  const steps = buildSteps(result, seq1, seq2);
  const maxIndex = steps.length - 1;
  const controls = createPlayerControls(maxIndex);
  resultArea.appendChild(controls.bar);

  const explainEl = document.createElement('div');
  explainEl.className = 'explain-panel';
  explainEl.setAttribute('aria-live', 'polite');
  resultArea.appendChild(explainEl);

  const { wrapper, table, cellElements } = renderMatrix(
    seq1,
    seq2,
    result.matrix,
    true,
    kind,
    scoreFn
  );
  resultArea.appendChild(wrapper);

  const alignmentHost = document.createElement('div');
  alignmentHost.className = 'alignment-host';
  resultArea.appendChild(alignmentHost);

  playerState = {
    result,
    seq1,
    seq2,
    match,
    mismatch,
    gap,
    kind,
    scoreFn,
    mode,
    steps,
    stepIndex: 0,
    playing: false,
    speed: 1,
    timerId: null,
    hasShownDoneToast: false,
    hasSavedHistory: false,
    lastRenderedDone: false,
    inspectedCell: null,
    focusedKey: '0,0',
    statsHost,
    explainEl,
    table,
    cellElements,
    alignmentHost,
    ...controls,
  };

  attachGridInteractions(playerState);

  controls.playBtn.addEventListener('click', () => {
    if (playerState.playing) {
      pausePlayer();
    } else {
      playPlayer();
    }
  });

  controls.prevBtn.addEventListener('click', () => {
    pausePlayer();
    renderStepState(playerState.stepIndex - 1);
  });

  controls.nextBtn.addEventListener('click', () => {
    pausePlayer();
    renderStepState(playerState.stepIndex + 1);
  });

  controls.resetBtn.addEventListener('click', () => {
    pausePlayer();
    renderStepState(0);
  });

  controls.skipBtn.addEventListener('click', () => {
    pausePlayer();
    renderStepState(maxIndex);
  });

  controls.speedInput.addEventListener('input', () => {
    const val = Number(controls.speedInput.value);
    playerState.speed = val;
    controls.speedLabel.textContent = `${val}x`;
    if (playerState.playing) {
      scheduleNextStep();
    }
  });

  controls.scrubber.addEventListener('input', () => {
    pausePlayer();
    renderStepState(Number(controls.scrubber.value));
  });

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    renderStepState(maxIndex);
  } else {
    playPlayer();
  }
}

function syncPreviewsAndBackground() {
  const seq1Input = document.getElementById('seq1');
  const seq2Input = document.getElementById('seq2');
  const cleaned1 = seq1Input ? cleanSequence(seq1Input.value) : '';
  const cleaned2 = seq2Input ? cleanSequence(seq2Input.value) : '';
  const kind = getEffectiveKind(cleaned1, cleaned2);

  updateDetectedBadge(cleaned1, cleaned2);
  syncScoringPanelForKind(kind);
  renderPreview('seq1', 'preview1', kind);
  renderPreview('seq2', 'preview2', kind);
  updateBackground(cleaned1, cleaned2, kind);
}

const ROUTES = {
  home: 'Alignment Visualizer — Home',
  learn: 'Learn - Alignment Visualizer',
  library: 'Alignment Visualizer — Sample Library',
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

  const navLinks = document.querySelectorAll('.nav-links a[data-route], .drawer-nav a[data-route]');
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

  const drawerThemeBtn = document.getElementById('drawer-theme-toggle');
  const drawerThemeLabel = document.getElementById('drawer-theme-label');
  if (drawerThemeBtn) {
    drawerThemeBtn.setAttribute('aria-checked', String(theme === 'dark'));
  }
  if (drawerThemeLabel) {
    drawerThemeLabel.textContent = 'Dark mode';
  }

  const meta = document.getElementById('theme-color-meta');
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
  syncAccentSwatches();
}

function getCurrentAccent() {
  const attr = document.documentElement.getAttribute('data-accent');
  return ACCENT_IDS.includes(attr) ? attr : DEFAULT_ACCENT_ID;
}

function syncAccentSwatches() {
  const current = getCurrentAccent();
  const theme = getCurrentTheme();
  const accentObj = getAccentById(current);

  const nameEl = document.getElementById('accent-current-name');
  if (nameEl) nameEl.textContent = accentObj.name;
  const drawerNameEl = document.getElementById('drawer-accent-name');
  if (drawerNameEl) drawerNameEl.textContent = accentObj.name;

  const resetBtn = document.getElementById('accent-reset-btn');
  if (resetBtn) resetBtn.hidden = current === DEFAULT_ACCENT_ID;

  const containers = [
    document.getElementById('accent-swatches'),
    document.getElementById('drawer-accent-swatches'),
  ].filter(Boolean);

  for (const container of containers) {
    container.querySelectorAll('.accent-swatch').forEach((btn) => {
      const a = getAccentById(btn.dataset.accent);
      const colors = a[theme];
      const isSelected = a.id === current;

      btn.setAttribute('aria-checked', String(isSelected));
      btn.setAttribute('tabindex', isSelected ? '0' : '-1');
      btn.style.setProperty('--swatch-color', colors.primary);
      btn.style.setProperty('--swatch-on', colors.onPrimary);

      const dot = btn.querySelector('.accent-swatch-dot');
      if (dot) {
        dot.innerHTML = isSelected
          ? '<svg class="accent-swatch-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg>'
          : '';
      }
    });
  }
}

function applyAccent(id) {
  const next = ACCENT_IDS.includes(id) ? id : DEFAULT_ACCENT_ID;
  document.documentElement.setAttribute('data-accent', next);
  try {
    localStorage.setItem('av.accent', next);
  } catch {
    // Ignore storage errors.
  }
  syncAccentSwatches();
  window.dispatchEvent(new CustomEvent('accentchange', { detail: { accent: next } }));
}

function switchAccent(id, originEl = null) {
  const next = ACCENT_IDS.includes(id) ? id : DEFAULT_ACCENT_ID;
  if (next === getCurrentAccent()) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const source = originEl || document.getElementById('accent-toggle');

  if (!document.startViewTransition || reducedMotion || !source) {
    applyAccent(next);
    return;
  }

  const rect = source.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const transition = document.startViewTransition(() => {
    applyAccent(next);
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
        duration: 450,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        pseudoElement: '::view-transition-new(root)',
      }
    );
  });
}

function initAccentPicker() {
  const toggleBtn = document.getElementById('accent-toggle');
  const popover = document.getElementById('accent-popover');
  const swatches = document.getElementById('accent-swatches');
  const resetBtn = document.getElementById('accent-reset-btn');
  if (!toggleBtn || !popover || !swatches) return;

  let closeTimer = null;

  const setOpen = (open, returnFocus = false) => {
    clearTimeout(closeTimer);
    closeTimer = null;
    if (open && MOBILE_MQ().matches) {
      popover.hidden = true;
      toggleBtn.setAttribute('aria-expanded', 'false');
      return;
    }
    popover.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      syncAccentSwatches();
      const active = swatches.querySelector('.accent-swatch[aria-checked="true"]') || buttons()[0];
      if (active) active.focus();
    } else if (returnFocus) {
      toggleBtn.focus();
    }
  };

  swatches.innerHTML = '';
  for (const accent of ACCENTS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'accent-swatch';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-label', accent.name);
    btn.dataset.accent = accent.id;

    const dot = document.createElement('span');
    dot.className = 'accent-swatch-dot';
    btn.appendChild(dot);

    btn.addEventListener('click', () => {
      switchAccent(accent.id, btn);
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => setOpen(false, false), 300);
    });
    swatches.appendChild(btn);
  }

  const buttons = () => [...swatches.querySelectorAll('.accent-swatch')];

  swatches.addEventListener('keydown', (event) => {
    const list = buttons();
    const idx = list.indexOf(document.activeElement);
    if (idx === -1) return;

    let nextIdx = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIdx = (idx + 1) % list.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIdx = (idx - 1 + list.length) % list.length;
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      switchAccent(list[idx].dataset.accent, list[idx]);
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => setOpen(false, true), 300);
      return;
    }

    if (nextIdx >= 0) {
      event.preventDefault();
      list[nextIdx].focus();
      switchAccent(list[nextIdx].dataset.accent, list[nextIdx]);
    }
  });

  toggleBtn.addEventListener('click', () => {
    setOpen(popover.hidden);
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      switchAccent(DEFAULT_ACCENT_ID, resetBtn);
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => setOpen(false, false), 300);
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !popover.hidden) {
      event.preventDefault();
      setOpen(false, true);
    }
  });

  document.addEventListener('click', (event) => {
    if (!popover.hidden && !popover.contains(event.target) && !toggleBtn.contains(event.target)) {
      setOpen(false);
    }
  });

  window.addEventListener(
    'scroll',
    () => {
      if (!popover.hidden) {
        setOpen(false, false);
      }
    },
    { passive: true }
  );

  window.addEventListener('hashchange', () => {
    if (!popover.hidden) setOpen(false, false);
  });

  window.addEventListener('draweropen', () => {
    if (!popover.hidden) setOpen(false, false);
  });

  window.addEventListener('resize', () => {
    if (!popover.hidden && MOBILE_MQ().matches) {
      setOpen(false, false);
    }
  });

  syncAccentSwatches();
}

function initMobileDrawerAndHeader() {
  const header = document.getElementById('site-header');
  const menuToggle = document.getElementById('menu-toggle');
  const drawer = document.getElementById('mobile-drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  const closeBtn = document.getElementById('drawer-close');
  const mainEl = document.getElementById('main-content');
  const drawerSwatches = document.getElementById('drawer-accent-swatches');
  const drawerThemeBtn = document.getElementById('drawer-theme-toggle');
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let isOpen = false;
  let lastScrollY = window.scrollY || 0;

  const updateHeaderOffset = (hidden) => {
    const h = header ? Math.round(header.getBoundingClientRect().height) : 62;
    document.documentElement.style.setProperty('--header-offset', hidden ? '0px' : `${h}px`);
  };
  updateHeaderOffset(false);

  // Build inline accent swatches inside the drawer
  if (drawerSwatches) {
    drawerSwatches.innerHTML = '';
    for (const accent of ACCENTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'accent-swatch';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', accent.name);
      btn.dataset.accent = accent.id;
      const dot = document.createElement('span');
      dot.className = 'accent-swatch-dot';
      btn.appendChild(dot);
      btn.addEventListener('click', () => switchAccent(accent.id, btn));
      drawerSwatches.appendChild(btn);
    }

    drawerSwatches.addEventListener('keydown', (event) => {
      const list = [...drawerSwatches.querySelectorAll('.accent-swatch')];
      const idx = list.indexOf(document.activeElement);
      if (idx === -1) return;
      let nextIdx = -1;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        nextIdx = (idx + 1) % list.length;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIdx = (idx - 1 + list.length) % list.length;
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        switchAccent(list[idx].dataset.accent, list[idx]);
        return;
      }
      if (nextIdx >= 0) {
        event.preventDefault();
        list[nextIdx].focus();
        switchAccent(list[nextIdx].dataset.accent, list[nextIdx]);
      }
    });
  }

  if (drawerThemeBtn) {
    drawerThemeBtn.addEventListener('click', () => handleThemeToggle(drawerThemeBtn));
  }

  const getFocusable = () =>
    drawer
      ? [...drawer.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
          (el) => !el.hidden && el.offsetParent !== null
        )
      : [];

  const setDrawerOpen = (open, returnFocus = true) => {
    if (!drawer || !backdrop || !menuToggle) return;
    if (open === isOpen) return;
    isOpen = open;
    menuToggle.setAttribute('aria-expanded', String(open));

    if (open) {
      window.dispatchEvent(new CustomEvent('draweropen'));
      syncThemeUI(getCurrentTheme());
      if (header) {
        header.classList.remove('is-hidden');
        updateHeaderOffset(false);
      }
      const scrollbarW = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      if (scrollbarW > 0) {
        document.body.style.paddingRight = `${scrollbarW}px`;
      }
      if (header) header.setAttribute('inert', '');
      if (mainEl) mainEl.setAttribute('inert', '');

      backdrop.hidden = false;
      drawer.hidden = false;
      requestAnimationFrame(() => {
        backdrop.classList.add('is-open');
        drawer.classList.add('is-open');
        const first = closeBtn || getFocusable()[0];
        if (first) first.focus();
      });
    } else {
      backdrop.classList.remove('is-open');
      drawer.classList.remove('is-open');
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
      if (header) header.removeAttribute('inert');
      if (mainEl) mainEl.removeAttribute('inert');

      const delay = reducedMotion() ? 0 : 250;
      setTimeout(() => {
        if (!isOpen) {
          backdrop.hidden = true;
          drawer.hidden = true;
        }
      }, delay);

      if (returnFocus) {
        menuToggle.focus();
      }
    }
  };

  if (menuToggle) {
    menuToggle.addEventListener('click', () => setDrawerOpen(!isOpen));
  }
  if (closeBtn) {
    closeBtn.addEventListener('click', () => setDrawerOpen(false, true));
  }
  if (backdrop) {
    backdrop.addEventListener('click', () => setDrawerOpen(false, true));
  }

  if (drawer) {
    drawer.querySelectorAll('.drawer-link').forEach((link) => {
      link.addEventListener('click', () => setDrawerOpen(false, false));
    });

    // Swipe right to close (threshold 80px)
    let startX = 0;
    let dragging = false;
    drawer.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      startX = e.clientX;
      dragging = true;
    });
    drawer.addEventListener('pointermove', (e) => {
      if (!dragging || !isOpen) return;
      const dx = Math.max(0, e.clientX - startX);
      if (dx > 6 && !reducedMotion()) {
        drawer.style.transform = `translateX(${dx}px)`;
      }
    });
    const endSwipe = (e) => {
      if (!dragging) return;
      dragging = false;
      const dx = e.clientX - startX;
      drawer.style.transform = '';
      if (dx >= 80) {
        setDrawerOpen(false, true);
      }
    };
    drawer.addEventListener('pointerup', endSwipe);
    drawer.addEventListener('pointercancel', endSwipe);

    // Focus trap inside drawer
    drawer.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setDrawerOpen(false, true);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  window.addEventListener('hashchange', () => {
    if (isOpen) setDrawerOpen(false, false);
  });

  window.addEventListener('resize', () => {
    if (isOpen && !MOBILE_MQ().matches) {
      setDrawerOpen(false, false);
    }
    updateHeaderOffset(header ? header.classList.contains('is-hidden') : false);
  });

  // Keep drawer theme switch in sync if system preference changes when no manual choice is saved
  if (window.matchMedia) {
    const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
    darkMq.addEventListener('change', (e) => {
      let stored = null;
      try {
        stored = localStorage.getItem('theme');
      } catch {}
      if (!stored) {
        applyTheme(e.matches ? 'dark' : 'light');
      }
    });
  }

  // Auto-hide header on scroll down, show on scroll up
  window.addEventListener(
    'scroll',
    () => {
      if (!header) return;
      const currentY = window.scrollY || 0;
      const headerHasFocus = header.contains(document.activeElement);
      if (reducedMotion() || isOpen || headerHasFocus || currentY <= 80) {
        header.classList.remove('is-hidden');
        updateHeaderOffset(false);
      } else if (currentY > lastScrollY + 6) {
        header.classList.add('is-hidden');
        updateHeaderOffset(true);
      } else if (currentY < lastScrollY - 6) {
        header.classList.remove('is-hidden');
        updateHeaderOffset(false);
      }
      lastScrollY = currentY;
    },
    { passive: true }
  );

  syncAccentSwatches();
}

function handleThemeToggle(originEl = null) {
  const current = getCurrentTheme();
  const next = current === 'dark' ? 'light' : 'dark';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toggleBtn = originEl && originEl.getBoundingClientRect ? originEl : document.getElementById('theme-toggle');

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

function loadSample(sample, { runAlignment = false } = {}) {
  if (!sample) {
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

  seq1Input.value = sample.seq1;
  seq2Input.value = sample.seq2;
  if (sample.kind === 'protein') {
    setSequenceTypeOption('protein');
  } else {
    setSequenceTypeOption('auto');
  }
  matchInput.value = String(sample.match ?? 1);
  mismatchInput.value = String(sample.mismatch ?? -1);
  gapInput.value = String(sample.gap ?? (sample.kind === 'protein' ? -4 : -2));
  algorithmSelect.value =
    sample.algorithm === 'both' ? 'both' : sample.algorithm === 'local' ? 'sw' : 'nw';

  syncPreviewsAndBackground();

  showToast({
    type: 'info',
    title: 'Example loaded',
    message: `${sample.title}: ${sample.seq1} vs ${sample.seq2}`,
  });

  if (runAlignment) {
    if (location.hash !== '#analysis') {
      location.hash = '#analysis';
    }
    handleAlignClick();
  }
}

function renderExampleChips() {
  const container = document.getElementById('example-chips');
  if (!container) {
    return;
  }

  // Keep only the first five samples as quick chips on New Analysis.
  const chipSamples = SAMPLES.slice(0, 5);
  for (const sample of chipSamples) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'example-chip';
    btn.dataset.example = sample.id;
    btn.textContent = sample.title;
    btn.addEventListener('click', () => loadSample(sample));
    container.appendChild(btn);
  }
}

const relativeFormatter =
  typeof Intl !== 'undefined' && Intl.RelativeTimeFormat
    ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
    : null;

function formatRelativeTime(timestamp) {
  const diffSec = Math.round((timestamp - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 45) return 'just now';
  if (!relativeFormatter) {
    const mins = Math.max(1, Math.round(absSec / 60));
    return `${mins} min ago`;
  }

  if (absSec < 3600) {
    return relativeFormatter.format(Math.round(diffSec / 60), 'minute');
  }
  if (absSec < 86400) {
    return relativeFormatter.format(Math.round(diffSec / 3600), 'hour');
  }
  return relativeFormatter.format(Math.round(diffSec / 86400), 'day');
}

function createMiniSequenceRow(seq) {
  const row = document.createElement('span');
  row.className = 'history-seq-row';
  const shown = seq.slice(0, 10);
  for (const ch of shown) {
    const tile = createBaseTile(ch);
    tile.classList.add('base-mini');
    row.appendChild(tile);
  }
  if (seq.length > 10) {
    const more = document.createElement('span');
    more.className = 'history-seq-more';
    more.textContent = '…';
    row.appendChild(more);
  }
  return row;
}

function openHistoryEntry(entry) {
  const seq1Input = document.getElementById('seq1');
  const seq2Input = document.getElementById('seq2');
  const matchInput = document.getElementById('match');
  const mismatchInput = document.getElementById('mismatch');
  const gapInput = document.getElementById('gap');
  const algorithmSelect = document.getElementById('algorithm');

  if (!seq1Input || !seq2Input || !matchInput || !mismatchInput || !gapInput || !algorithmSelect) {
    return;
  }

  seq1Input.value = entry.seq1;
  seq2Input.value = entry.seq2;
  const entryKind =
    entry.kind ||
    (detectType(entry.seq1) === 'protein' || detectType(entry.seq2) === 'protein'
      ? 'protein'
      : 'auto');
  if (entryKind === 'protein') {
    setSequenceTypeOption('protein');
  } else {
    setSequenceTypeOption('auto');
  }
  matchInput.value = String(entry.match ?? 1);
  mismatchInput.value = String(entry.mismatch ?? -1);
  gapInput.value = String(entry.gap ?? (entryKind === 'protein' ? -4 : -2));
  algorithmSelect.value = entry.algorithm === 'local' ? 'sw' : 'nw';

  syncPreviewsAndBackground();
  if (location.hash !== '#analysis') {
    location.hash = '#analysis';
  }
  handleAlignClick();
}

function createTrashIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const p1 = document.createElementNS(ns, 'polyline');
  p1.setAttribute('points', '3 6 5 6 21 6');
  const p2 = document.createElementNS(ns, 'path');
  p2.setAttribute('d', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6');
  const p3 = document.createElementNS(ns, 'path');
  p3.setAttribute('d', 'M10 11v6');
  const p4 = document.createElementNS(ns, 'path');
  p4.setAttribute('d', 'M14 11v6');
  const p5 = document.createElementNS(ns, 'path');
  p5.setAttribute('d', 'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2');

  svg.append(p1, p2, p3, p4, p5);
  return svg;
}

function deleteHistoryCard(entry, liEl) {
  const all = loadHistory(window.localStorage);
  const oldIndex = all.findIndex((item) => item.id === entry.id);
  if (oldIndex === -1) return;

  removeEntry(window.localStorage, entry.id);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finishRemove = () => {
    liEl.remove();
    const remaining = loadHistory(window.localStorage);
    const emptyEl = document.getElementById('history-empty');
    const clearBtn = document.getElementById('clear-history-btn');
    if (emptyEl) emptyEl.hidden = remaining.length > 0;
    if (clearBtn) clearBtn.hidden = remaining.length === 0;
  };

  if (reducedMotion) {
    finishRemove();
  } else {
    liEl.classList.add('is-collapsing');
    setTimeout(finishRemove, 260);
  }

  showToast({
    type: 'info',
    title: 'Analysis deleted',
    message: `${entry.seq1} vs ${entry.seq2}`,
    duration: 5000,
    action: {
      label: 'Undo',
      onClick: () => {
        restoreEntry(window.localStorage, entry, oldIndex);
        renderHistoryList({ animateId: entry.id });
      },
    },
  });
}

let openSwipeCard = null;

function closeOpenSwipeCard() {
  if (!openSwipeCard) return;
  openSwipeCard.style.transform = '';
  openSwipeCard.classList.remove('is-swipe-open', 'is-dragging');
  openSwipeCard = null;
}

function attachSwipeHandlers(card, entry, li) {
  const OPEN_THRESHOLD = 80;
  const DELETE_THRESHOLD = 140;
  const OPEN_OFFSET = -92;

  let startX = 0;
  let startY = 0;
  let currentDx = 0;
  let pointerId = null;
  let isHorizontalDrag = false;
  let suppressClick = false;

  card.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('.history-delete-btn')) return;

    if (openSwipeCard && openSwipeCard !== card) {
      closeOpenSwipeCard();
    }

    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    currentDx = card.classList.contains('is-swipe-open') ? OPEN_OFFSET : 0;
    isHorizontalDrag = false;
    suppressClick = false;
  });

  card.addEventListener('pointermove', (event) => {
    if (pointerId !== event.pointerId) return;

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;

    if (!isHorizontalDrag) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        // User is scrolling vertically; bail out of swipe.
        pointerId = null;
        return;
      }
      if (Math.abs(dx) > 8) {
        isHorizontalDrag = true;
        suppressClick = true;
        card.classList.add('is-dragging');
        if (card.setPointerCapture) {
          try {
            card.setPointerCapture(pointerId);
          } catch {
            // Ignore capture errors.
          }
        }
      } else {
        return;
      }
    }

    const baseOffset = card.classList.contains('is-swipe-open') ? OPEN_OFFSET : 0;
    const raw = baseOffset + dx;
    currentDx = Math.min(0, Math.max(-185, raw));
    card.style.transform = `translateX(${currentDx}px)`;
  });

  const endDrag = (event) => {
    if (pointerId !== event.pointerId) return;
    pointerId = null;

    if (!isHorizontalDrag) return;
    card.classList.remove('is-dragging');

    if (currentDx <= -DELETE_THRESHOLD) {
      openSwipeCard = null;
      card.style.transform = 'translateX(-100%)';
      deleteHistoryCard(entry, li);
      return;
    }

    if (currentDx <= -OPEN_THRESHOLD) {
      card.classList.add('is-swipe-open');
      card.style.transform = `translateX(${OPEN_OFFSET}px)`;
      openSwipeCard = card;
    } else {
      card.classList.remove('is-swipe-open');
      card.style.transform = '';
      if (openSwipeCard === card) {
        openSwipeCard = null;
      }
    }
  };

  card.addEventListener('pointerup', endDrag);
  card.addEventListener('pointercancel', endDrag);

  // Prevent opening the analysis when finishing a swipe drag.
  card.addEventListener(
    'click',
    (event) => {
      if (suppressClick) {
        suppressClick = false;
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true
  );
}

function renderHistoryList({ stagger = false, animateId = null } = {}) {
  const listEl = document.getElementById('history-list');
  const emptyEl = document.getElementById('history-empty');
  const clearBtn = document.getElementById('clear-history-btn');
  if (!listEl || !emptyEl || !clearBtn) return;

  openSwipeCard = null;
  const items = loadHistory(window.localStorage);
  listEl.innerHTML = '';

  const isEmpty = items.length === 0;
  emptyEl.hidden = !isEmpty;
  clearBtn.hidden = isEmpty;

  items.forEach((entry, idx) => {
    const li = document.createElement('li');
    li.className = 'history-item';
    li.dataset.id = entry.id;

    if (stagger) {
      li.classList.add('history-enter');
      li.style.animationDelay = `${idx * 50}ms`;
    } else if (animateId && entry.id === animateId) {
      li.classList.add('history-enter');
    }

    const inner = document.createElement('div');
    inner.className = 'history-item-inner';

    const swipeWrap = document.createElement('div');
    swipeWrap.className = 'history-swipe-wrap';

    const swipeDeleteBtn = document.createElement('button');
    swipeDeleteBtn.type = 'button';
    swipeDeleteBtn.className = 'history-swipe-action';
    swipeDeleteBtn.setAttribute('aria-label', `Delete analysis ${entry.seq1} vs ${entry.seq2}`);
    swipeDeleteBtn.setAttribute('tabindex', '-1');
    swipeDeleteBtn.textContent = 'Delete';
    swipeDeleteBtn.addEventListener('click', () => {
      closeOpenSwipeCard();
      deleteHistoryCard(entry, li);
    });

    const card = document.createElement('div');
    card.className = 'history-card';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'history-open-btn';
    openBtn.setAttribute('aria-label', `Open analysis ${entry.seq1} vs ${entry.seq2}`);
    openBtn.addEventListener('click', () => {
      if (card.classList.contains('is-swipe-open')) {
        closeOpenSwipeCard();
        return;
      }
      openHistoryEntry(entry);
    });

    const seqsWrap = document.createElement('div');
    seqsWrap.className = 'history-seqs';
    seqsWrap.append(createMiniSequenceRow(entry.seq1), createMiniSequenceRow(entry.seq2));

    const meta = document.createElement('div');
    meta.className = 'history-meta';

    const entryKind =
      entry.kind ||
      (detectType(entry.seq1) === 'protein' || detectType(entry.seq2) === 'protein'
        ? 'protein'
        : null);
    if (entryKind === 'protein') {
      const kindBadge = document.createElement('span');
      kindBadge.className = 'badge badge-protein';
      kindBadge.textContent = 'Protein';
      meta.appendChild(kindBadge);
    }

    const badge = document.createElement('span');
    badge.className = entry.algorithm === 'local' ? 'badge badge-soon' : 'badge badge-ready';
    badge.textContent = entry.algorithm === 'local' ? 'Local' : 'Global';

    const scoreSpan = document.createElement('span');
    scoreSpan.className = 'history-stat';
    scoreSpan.textContent = `Score ${entry.score}`;

    const identitySpan = document.createElement('span');
    identitySpan.className = 'history-stat';
    identitySpan.textContent = `${entry.identity}%`;

    const timeEl = document.createElement('time');
    timeEl.className = 'history-time';
    timeEl.dateTime = new Date(entry.createdAt).toISOString();
    timeEl.dataset.timestamp = String(entry.createdAt);
    timeEl.textContent = formatRelativeTime(entry.createdAt);

    meta.append(badge, scoreSpan, identitySpan, timeEl);
    openBtn.append(seqsWrap, meta);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'history-delete-btn';
    deleteBtn.setAttribute('aria-label', `Delete analysis ${entry.seq1} vs ${entry.seq2}`);
    deleteBtn.appendChild(createTrashIcon());
    deleteBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      deleteHistoryCard(entry, li);
    });

    card.append(openBtn, deleteBtn);
    attachSwipeHandlers(card, entry, li);
    swipeWrap.append(swipeDeleteBtn, card);
    inner.appendChild(swipeWrap);
    li.appendChild(inner);
    listEl.appendChild(li);
  });
}

function refreshRelativeTimes() {
  const times = document.querySelectorAll('.history-time[data-timestamp]');
  for (const el of times) {
    el.textContent = formatRelativeTime(Number(el.dataset.timestamp));
  }
}

function initHistorySection() {
  const clearBtn = document.getElementById('clear-history-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      const snapshot = loadHistory(window.localStorage);
      if (snapshot.length === 0) return;

      clearHistory(window.localStorage);
      renderHistoryList();

      showToast({
        type: 'info',
        title: 'History cleared',
        message: `Removed ${snapshot.length} saved analysis record${snapshot.length === 1 ? '' : 's'}.`,
        duration: 5000,
        action: {
          label: 'Undo',
          onClick: () => {
            for (let i = snapshot.length - 1; i >= 0; i--) {
              addEntry(window.localStorage, snapshot[i]);
            }
            renderHistoryList({ stagger: true });
          },
        },
      });
    });
  }

  document.addEventListener('pointerdown', (event) => {
    if (openSwipeCard && !openSwipeCard.closest('.history-swipe-wrap')?.contains(event.target)) {
      closeOpenSwipeCard();
    }
  });

  renderHistoryList({ stagger: true });
  setInterval(refreshRelativeTimes, 60000);
}

function initLearnShell() {
  const learnPage = document.getElementById('page-learn');
  const progressBar = document.getElementById('reading-progress-bar');
  const pillNav = learnPage ? learnPage.querySelector('.learn-pill-nav') : null;
  if (!learnPage || !pillNav) return;

  const scroller = pillNav.querySelector('.learn-pill-scroller') || pillNav;
  const pills = [...pillNav.querySelectorAll('.learn-pill[data-section]')];
  const sections = [...learnPage.querySelectorAll('.learn-section[id]')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const updatePillFades = () => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    scroller.classList.toggle('fade-left', scroller.scrollLeft > 2);
    scroller.classList.toggle('fade-right', max > 2 && scroller.scrollLeft < max - 2);
  };
  scroller.addEventListener('scroll', updatePillFades, { passive: true });
  window.addEventListener('resize', updatePillFades, { passive: true });
  window.addEventListener('hashchange', () => setTimeout(updatePillFades, 0));
  updatePillFades();

  const scrollPillIntoView = (pill) => {
    if (!pill || scroller.scrollWidth <= scroller.clientWidth) return;
    pill.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  };

  pills.forEach((pill) => {
    pill.addEventListener('click', (event) => {
      event.preventDefault();
      const target = document.getElementById(pill.dataset.section);
      if (target) {
        target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      }
      scrollPillIntoView(pill);
    });
    pill.addEventListener('focus', () => scrollPillIntoView(pill));
  });

  // Reading progress bar (transform: scaleX only)
  const updateProgress = () => {
    if (!progressBar || learnPage.hidden) return;
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.max(0, Math.min(1, scrollTop / maxScroll));
    progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  };
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress, { passive: true });
  window.addEventListener('hashchange', updateProgress);
  updateProgress();

  // Fade sections in once when entering the viewport + track active pill
  if ('IntersectionObserver' in window) {
    const revealObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );

    const activeObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            for (const pill of pills) {
              const isMatch = pill.dataset.section === id;
              pill.classList.toggle('is-active', isMatch);
              if (isMatch) {
                pill.setAttribute('aria-current', 'true');
                scrollPillIntoView(pill);
              } else {
                pill.removeAttribute('aria-current');
              }
            }
          }
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: 0 }
    );

    for (const section of sections) {
      if (reducedMotion) {
        section.classList.add('is-visible');
      } else {
        revealObs.observe(section);
      }
      activeObs.observe(section);
    }
  } else {
    for (const section of sections) {
      section.classList.add('is-visible');
    }
  }
}

function initPwa() {
  const slot = document.getElementById('drawer-install-slot');
  let deferredPrompt = null;

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  const renderInstallUi = () => {
    if (!slot) return;
    slot.innerHTML = '';

    if (deferredPrompt) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cta-btn drawer-install-btn';
      btn.textContent = 'Install app';
      btn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        renderInstallUi();
      });
      slot.appendChild(btn);
    } else if (isIos && !isStandalone) {
      const hint = document.createElement('p');
      hint.className = 'drawer-install-hint';
      hint.textContent = 'To install: tap Share, then Add to Home Screen.';
      slot.appendChild(hint);
    }
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    renderInstallUi();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    renderInstallUi();
  });

  renderInstallUi();

  try {
    const updateSW = registerSW({
      onOfflineReady() {
        showToast({
          type: 'info',
          title: 'Ready to work offline',
          message: 'Alignment Visualizer is cached on this device.',
        });
      },
      onNeedRefresh() {
        showToast({
          type: 'info',
          title: 'New version available',
          message: 'Reload to update to the latest version.',
          duration: 10000,
          action: {
            label: 'Reload',
            onClick: () => updateSW(true),
          },
        });
      },
    });
  } catch {
    // Ignore SW registration errors in unsupported/dev environments.
  }
}

function initMobileActionBar() {
  const bar = document.getElementById('mobile-action-bar');
  const alignBtn = document.getElementById('mobile-align-btn');
  const summaryEl = document.getElementById('mobile-action-summary');
  const algoSelect = document.getElementById('algorithm');
  const resultArea = document.getElementById('result-area');
  const analysisPage = document.getElementById('page-analysis');
  if (!bar || !alignBtn || !summaryEl || !algoSelect || !analysisPage) return;

  let inputFocused = false;
  let resultsVisible = false;

  const updateSummary = () => {
    const typeLabel =
      selectedTypeOption === 'auto'
        ? 'Auto'
        : selectedTypeOption === 'protein'
          ? 'Protein'
          : selectedTypeOption;
    const algoLabel =
      algoSelect.value === 'sw' ? 'Local' : algoSelect.value === 'both' ? 'Compare' : 'Global';
    summaryEl.textContent = `${typeLabel} · ${algoLabel}`;
  };

  const syncBar = () => {
    const isPhone = window.innerWidth <= 600;
    const onAnalysis = !analysisPage.hidden;
    const shouldHide = !isPhone || !onAnalysis || inputFocused || resultsVisible;
    bar.classList.toggle('is-hidden', shouldHide);

    const h = !shouldHide ? Math.ceil(bar.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty('--sticky-bar-h', `${h}px`);
  };

  alignBtn.addEventListener('click', () => {
    const mainAlignBtn = document.getElementById('align-btn');
    if (mainAlignBtn) mainAlignBtn.click();
  });

  algoSelect.addEventListener('change', updateSummary);
  document.querySelectorAll('#seq-type-group .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setTimeout(updateSummary, 0));
  });

  analysisPage.addEventListener('focusin', (e) => {
    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'textarea' || (tag === 'input' && e.target.type !== 'file')) {
      inputFocused = true;
      syncBar();
    }
  });

  analysisPage.addEventListener('focusout', () => {
    setTimeout(() => {
      const ae = document.activeElement;
      const tag = ae && ae.tagName ? ae.tagName.toLowerCase() : '';
      inputFocused = tag === 'textarea' || (tag === 'input' && ae.type !== 'file');
      syncBar();
    }, 60);
  });

  if (resultArea && 'IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        resultsVisible = entries.some((entry) => entry.isIntersecting && resultArea.children.length > 0);
        syncBar();
      },
      { threshold: 0.25 }
    );
    obs.observe(resultArea);
  }

  window.addEventListener('hashchange', () => setTimeout(syncBar, 0));
  window.addEventListener('resize', syncBar, { passive: true });
  updateSummary();
  syncBar();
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
  initAccentPicker();
  initMobileDrawerAndHeader();
  initMobileActionBar();
  initPwa();

  initHeroPreview();
  initBackground();
  initHistorySection();
  initLearnShell();
  initLearnWidgets({ renderOdometer });
  initTypeSelector();
  initFastaInputs();
  initSampleLibrary({
    onLoadSample: (sample) => loadSample(sample, { runAlignment: true }),
  });

  const gapInput = document.getElementById('gap');
  if (gapInput) {
    gapInput.addEventListener('input', () => {
      gapEditedByUser = true;
    });
  }

  seq1.addEventListener('input', syncPreviewsAndBackground);
  seq2.addEventListener('input', syncPreviewsAndBackground);
  alignBtn.addEventListener('click', handleAlignClick);
  window.addEventListener('hashchange', () => navigateToRoute(true));

  renderExampleChips();

  navigateToRoute(false);
  syncPreviewsAndBackground();

  // Check for shared analysis parameters in the URL query string
  if (location.search && location.search.length > 1) {
    const decoded = decodeAnalysis(location.search);
    if (!decoded.ok) {
      showToast({
        type: 'error',
        title: 'Invalid link',
        message: 'That link is not valid',
      });
    } else {
      const s = decoded.state;
      const validation = validateForAlignment(s.seq1, s.seq2, s.typeOption);
      if (!validation.ok) {
        showToast({
          type: 'error',
          title: 'Invalid link',
          message: 'That link is not valid',
        });
      } else {
        setSequenceTypeOption(s.typeOption);
        seq1.value = s.seq1;
        seq2.value = s.seq2;
        const matchEl = document.getElementById('match');
        const mismatchEl = document.getElementById('mismatch');
        const gapEl = document.getElementById('gap');
        const algoEl = document.getElementById('algorithm');
        if (matchEl) matchEl.value = String(s.match);
        if (mismatchEl) mismatchEl.value = String(s.mismatch);
        if (gapEl) {
          gapEl.value = String(s.gap);
          gapEditedByUser = true;
        }
        if (algoEl) {
          algoEl.value = s.algorithm === 'local' ? 'sw' : s.algorithm === 'both' ? 'both' : 'nw';
        }
        syncPreviewsAndBackground();
        location.hash = '#analysis';
        navigateToRoute(false);
        handleAlignClick();
        showToast({
          type: 'info',
          title: 'Shared analysis loaded',
          message: 'Loaded sequences and settings from the link.',
        });
      }
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
