import { needlemanWunsch, explainCell } from './alignment.js';
import { BLOSUM62_ORDER, blosum62Score } from './blosum62.js';
import { getLetterClass } from './colors.js';
import { attachMatrixScaler } from './matrix-scale.js';
import {
  scoreManual,
  gapPlacementScores,
  scoringExperiment,
  GLOSSARY,
  buildQuiz,
} from './learn.js';
import { showToast } from './toast.js';

function createTile(ch, kind = 'DNA', extraClass = '') {
  const span = document.createElement('span');
  span.className = `base ${getLetterClass(ch, kind)}${extraClass ? ` ${extraClass}` : ''}`;
  span.textContent = ch;
  return span;
}

function createCheckmarkSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'toast-icon toast-icon-success learn-check-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('class', 'toast-draw-circle');
  circle.setAttribute('cx', '12');
  circle.setAttribute('cy', '12');
  circle.setAttribute('r', '9.5');
  circle.setAttribute('pathLength', '1');

  const mark = document.createElementNS(ns, 'path');
  mark.setAttribute('class', 'toast-draw-mark');
  mark.setAttribute('d', 'M7.5 12.5l3 3 6-6.5');
  mark.setAttribute('pathLength', '1');

  svg.append(circle, mark);
  return svg;
}

/* ---------------- Section 1: Align by hand ---------------- */
function initAlignByHand(renderOdometerFn) {
  const host = document.getElementById('learn-hand-widget');
  if (!host) return;

  const TOP = 'GATTACA';
  const BOTTOM_RAW = 'GATACA';
  const scoring = { match: 1, mismatch: -1, gap: -2 };
  const allScores = gapPlacementScores(TOP, BOTTOM_RAW, scoring);
  const bestScore = needlemanWunsch(TOP, BOTTOM_RAW, scoring.match, scoring.mismatch, scoring.gap).score;
  const bestPositions = allScores
    .map((s, idx) => (s === bestScore ? idx : -1))
    .filter((idx) => idx >= 0);

  let currentPos = 0;
  let revealBest = false;
  let animTimer = null;

  const board = document.createElement('div');
  board.className = 'hand-board';

  const scoreHeader = document.createElement('div');
  scoreHeader.className = 'hand-score-bar';
  const scoreLabel = document.createElement('span');
  scoreLabel.className = 'stat-label';
  scoreLabel.textContent = 'Your score';
  const scoreValue = document.createElement('span');
  scoreValue.className = 'stat-value stat-value-accent';
  scoreHeader.append(scoreLabel, scoreValue);

  const sliderRow = document.createElement('div');
  sliderRow.className = 'hand-slider-row';

  const leftBtn = document.createElement('button');
  leftBtn.type = 'button';
  leftBtn.className = 'player-btn';
  leftBtn.setAttribute('aria-label', 'Move gap left');
  leftBtn.textContent = '‹';

  const sliderWrap = document.createElement('div');
  sliderWrap.className = 'hand-slider-wrap';

  const sliderLabel = document.createElement('label');
  sliderLabel.setAttribute('for', 'hand-gap-slider');
  sliderLabel.className = 'sr-only';
  sliderLabel.textContent = 'Where should the gap go?';

  const slider = document.createElement('input');
  slider.id = 'hand-gap-slider';
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(BOTTOM_RAW.length);
  slider.step = '1';
  slider.value = '0';

  const markers = document.createElement('div');
  markers.className = 'hand-best-markers';
  markers.hidden = true;
  for (let p = 0; p <= BOTTOM_RAW.length; p++) {
    const dot = document.createElement('span');
    dot.className = bestPositions.includes(p) ? 'hand-marker is-best' : 'hand-marker';
    dot.textContent = bestPositions.includes(p) ? '★' : '·';
    markers.appendChild(dot);
  }

  sliderWrap.append(sliderLabel, slider, markers);

  const rightBtn = document.createElement('button');
  rightBtn.type = 'button';
  rightBtn.className = 'player-btn';
  rightBtn.setAttribute('aria-label', 'Move gap right');
  rightBtn.textContent = '›';

  sliderRow.append(leftBtn, sliderWrap, rightBtn);

  const actions = document.createElement('div');
  actions.className = 'hand-actions';

  const revealBtn = document.createElement('button');
  revealBtn.type = 'button';
  revealBtn.className = 'secondary-btn';
  revealBtn.textContent = 'Reveal the best positions';

  const optimalBtn = document.createElement('button');
  optimalBtn.type = 'button';
  optimalBtn.className = 'player-btn player-btn-primary';
  optimalBtn.textContent = 'Show optimal';

  actions.append(revealBtn, optimalBtn);

  const feedback = document.createElement('div');
  feedback.className = 'hand-feedback';
  feedback.setAttribute('aria-live', 'polite');

  host.append(scoreHeader, board, sliderRow, actions, feedback);

  function render() {
    const bottom = BOTTOM_RAW.slice(0, currentPos) + '-' + BOTTOM_RAW.slice(currentPos);
    const scored = scoreManual(TOP, bottom, scoring);

    board.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'hand-columns';

    for (const col of scored.columns) {
      const colEl = document.createElement('div');
      colEl.className = 'hand-col';

      const topTile = createTile(col.a, 'DNA');
      const botTile = createTile(col.b, 'DNA');
      const pts = document.createElement('span');
      pts.className = `hand-pts hand-pts-${col.kind}`;
      pts.textContent = col.score > 0 ? `+${col.score}` : String(col.score);

      colEl.append(topTile, botTile, pts);
      grid.appendChild(colEl);
    }
    board.appendChild(grid);

    if (typeof renderOdometerFn === 'function') {
      renderOdometerFn(scoreValue, scored.total);
    } else {
      scoreValue.textContent = String(scored.total);
    }

    slider.value = String(currentPos);
    leftBtn.disabled = currentPos === 0;
    rightBtn.disabled = currentPos === BOTTOM_RAW.length;

    feedback.innerHTML = '';
    if (scored.total === bestScore) {
      const wrap = document.createElement('span');
      wrap.className = 'hand-success';
      wrap.appendChild(createCheckmarkSvg());
      const txt = document.createElement('span');
      txt.textContent = "That's the best possible: the algorithm finds it for you.";
      wrap.appendChild(txt);
      feedback.appendChild(wrap);
    } else if (revealBest) {
      const msg = document.createElement('span');
      msg.textContent =
        bestPositions.length > 1
          ? `Two placements tie for the best score (${bestPositions.join(' and ')}).`
          : `Best placement: position ${bestPositions[0]}.`;
      feedback.appendChild(msg);
    } else {
      const msg = document.createElement('span');
      msg.textContent = `Gap before index ${currentPos} (best possible is ${bestScore}).`;
      feedback.appendChild(msg);
    }
  }

  slider.addEventListener('input', () => {
    clearInterval(animTimer);
    currentPos = Number(slider.value);
    render();
  });

  leftBtn.addEventListener('click', () => {
    clearInterval(animTimer);
    currentPos = Math.max(0, currentPos - 1);
    render();
  });

  rightBtn.addEventListener('click', () => {
    clearInterval(animTimer);
    currentPos = Math.min(BOTTOM_RAW.length, currentPos + 1);
    render();
  });

  revealBtn.addEventListener('click', () => {
    revealBest = true;
    markers.hidden = false;
    render();
  });

  optimalBtn.addEventListener('click', () => {
    clearInterval(animTimer);
    const target = bestPositions[0];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || currentPos === target) {
      currentPos = target;
      render();
      return;
    }

    animTimer = setInterval(() => {
      if (currentPos < target) currentPos += 1;
      else if (currentPos > target) currentPos -= 1;
      render();
      if (currentPos === target) {
        clearInterval(animTimer);
        animTimer = null;
      }
    }, 140);
  });

  render();
}

/* ---------------- Section 2: Compact embedded step player ---------------- */
function initEmbeddedStepPlayer() {
  const host = document.getElementById('learn-matrix-widget');
  if (!host) return;

  const seq1 = 'GAT';
  const seq2 = 'GT';
  const match = 1;
  const mismatch = -1;
  const gap = -2;
  const result = needlemanWunsch(seq1, seq2, match, mismatch, gap);

  const steps = [{ type: 'init' }];
  for (let i = 1; i <= seq1.length; i++) {
    for (let j = 1; j <= seq2.length; j++) {
      steps.push({ type: 'cell', row: i, col: j });
    }
  }
  result.path.forEach(([row, col], idx) => {
    steps.push({
      type: 'traceback',
      row,
      col,
      from: idx === 0 ? null : result.path[idx - 1],
      pathIndex: idx,
    });
  });
  steps.push({ type: 'done' });

  let stepIndex = 0;
  let playing = false;
  let timer = null;

  const bar = document.createElement('div');
  bar.className = 'player-controls';

  const btnWrap = document.createElement('div');
  btnWrap.className = 'player-buttons';

  const makeBtn = (label, text, cls = 'player-btn') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.setAttribute('aria-label', label);
    b.textContent = text;
    return b;
  };

  const resetBtn = makeBtn('Reset demo', 'Reset');
  const prevBtn = makeBtn('Previous demo step', 'Prev');
  const playBtn = makeBtn('Play demo', 'Play', 'player-btn player-btn-primary');
  const nextBtn = makeBtn('Next demo step', 'Next');
  btnWrap.append(resetBtn, prevBtn, playBtn, nextBtn);

  const stepLabel = document.createElement('span');
  stepLabel.className = 'player-step-label';
  bar.append(btnWrap, stepLabel);

  const explainEl = document.createElement('div');
  explainEl.className = 'explain-panel';
  explainEl.setAttribute('aria-live', 'polite');

  const wrapper = document.createElement('div');
  wrapper.className = 'matrix-wrapper';

  const table = document.createElement('table');
  table.className = 'matrix-table step-matrix';

  const thead = document.createElement('thead');
  const hrow = document.createElement('tr');
  hrow.append(document.createElement('th'), document.createElement('th'));
  for (const ch of seq2) {
    const th = document.createElement('th');
    th.appendChild(createTile(ch, 'DNA'));
    hrow.appendChild(th);
  }
  thead.appendChild(hrow);
  table.appendChild(thead);

  const cellEls = new Map();
  const tbody = document.createElement('tbody');
  for (let i = 0; i < result.matrix.length; i++) {
    const tr = document.createElement('tr');
    const rh = document.createElement('th');
    if (i > 0) rh.appendChild(createTile(seq1[i - 1], 'DNA'));
    tr.appendChild(rh);

    for (let j = 0; j < result.matrix[i].length; j++) {
      const td = document.createElement('td');
      cellEls.set(`${i},${j}`, td);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrapper.appendChild(table);
  attachMatrixScaler(wrapper, seq2.length + 2, { minSize: 34, maxSize: 52, showHint: false });

  host.append(bar, explainEl, wrapper);

  function render() {
    const max = steps.length - 1;
    const step = steps[stepIndex];
    const totalBody = seq1.length * seq2.length;

    let visibleBody = 0;
    let visiblePath = 0;
    let activeKey = null;
    let sourceKeys = new Set();

    if (step.type === 'cell') {
      visibleBody = stepIndex;
      activeKey = `${step.row},${step.col}`;
      sourceKeys = new Set([
        `${step.row - 1},${step.col - 1}`,
        `${step.row - 1},${step.col}`,
        `${step.row},${step.col - 1}`,
      ]);
    } else if (step.type === 'traceback') {
      visibleBody = totalBody;
      visiblePath = step.pathIndex + 1;
      activeKey = `${step.row},${step.col}`;
    } else if (step.type === 'done') {
      visibleBody = totalBody;
      visiblePath = result.path.length;
    }

    const pathSet = new Set();
    for (let p = 0; p < visiblePath; p++) {
      pathSet.add(`${result.path[p][0]},${result.path[p][1]}`);
    }

    for (let i = 0; i < result.matrix.length; i++) {
      for (let j = 0; j < result.matrix[i].length; j++) {
        const key = `${i},${j}`;
        const td = cellEls.get(key);
        const isInit = i === 0 || j === 0;
        const order = isInit ? 0 : (i - 1) * seq2.length + j;
        const visible = isInit || order <= visibleBody;
        const cls = [];

        if (visible) {
          td.textContent = String(result.matrix[i][j]);
          if (i >= 1 && j >= 1 && seq1[i - 1] === seq2[j - 1]) cls.push('cell-match');
        } else {
          td.textContent = '\u00a0';
          cls.push('cell-unrevealed');
        }

        if (pathSet.has(key)) cls.push('cell-path-step');
        if (sourceKeys.has(key)) cls.push('cell-source');
        if (key === activeKey) cls.push('cell-active');
        td.className = cls.join(' ');
      }
    }

    stepLabel.textContent = `Step ${stepIndex} of ${max}`;
    prevBtn.disabled = stepIndex === 0;
    resetBtn.disabled = stepIndex === 0 && !playing;
    nextBtn.disabled = stepIndex === max;
    playBtn.textContent = playing ? 'Pause' : stepIndex === max ? 'Replay' : 'Play';

    explainEl.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'explain-line';
    if (step.type === 'init') {
      p.textContent = 'First row and column start with cumulative gap penalties (-2).';
    } else if (step.type === 'cell') {
      const info = explainCell(result, seq1, seq2, step.row, step.col, match, mismatch, gap, 'global');
      p.textContent = `Cell (${info.row}, ${info.col}): ${info.char1} vs ${info.char2} (${info.isMatch ? 'match' : 'mismatch'}) → best = ${info.best} from ${info.chosen}.`;
    } else if (step.type === 'traceback') {
      p.textContent = `Traceback visits (${step.row}, ${step.col}) with score ${result.matrix[step.row][step.col]}.`;
    } else {
      p.textContent = `Done! ${result.alignedSeq1} over ${result.alignedSeq2} (score ${result.score}).`;
    }
    explainEl.appendChild(p);
  }

  function stop() {
    playing = false;
    clearTimeout(timer);
    timer = null;
  }

  function tick() {
    if (!playing) return;
    if (stepIndex >= steps.length - 1) {
      stop();
      render();
      return;
    }
    stepIndex += 1;
    render();
    timer = setTimeout(tick, steps[stepIndex].type === 'traceback' ? 420 : 340);
  }

  playBtn.addEventListener('click', () => {
    if (playing) {
      stop();
      render();
    } else {
      if (stepIndex >= steps.length - 1) stepIndex = 0;
      playing = true;
      render();
      timer = setTimeout(tick, 320);
    }
  });

  prevBtn.addEventListener('click', () => {
    stop();
    stepIndex = Math.max(0, stepIndex - 1);
    render();
  });

  nextBtn.addEventListener('click', () => {
    stop();
    stepIndex = Math.min(steps.length - 1, stepIndex + 1);
    render();
  });

  resetBtn.addEventListener('click', () => {
    stop();
    stepIndex = 0;
    render();
  });

  render();
}

/* ---------------- Section 3: Scoring experiment ---------------- */
function initScoringExperiment(renderOdometerFn) {
  const host = document.getElementById('learn-scoring-widget');
  if (!host) return;

  const TOP = 'ATGCATGC';
  const BOTTOM = 'ATGGCATC';
  let prevGaps = null;

  const slidersRow = document.createElement('div');
  slidersRow.className = 'exp-sliders';

  const makeSlider = (id, labelText, min, max, initial) => {
    const group = document.createElement('label');
    group.className = 'exp-slider-group';
    const top = document.createElement('span');
    top.textContent = `${labelText}: `;
    const val = document.createElement('strong');
    val.textContent = String(initial);
    top.appendChild(val);

    const input = document.createElement('input');
    input.id = id;
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = '1';
    input.value = String(initial);

    group.append(top, input);
    return { group, input, val };
  };

  const mis = makeSlider('exp-mismatch', 'Mismatch', -3, 0, -1);
  const gap = makeSlider('exp-gap', 'Gap', -6, 0, -1);
  slidersRow.append(mis.group, gap.group);

  const meta = document.createElement('div');
  meta.className = 'exp-meta';
  const scoreWrap = document.createElement('span');
  scoreWrap.className = 'exp-score-wrap';
  scoreWrap.append('Score: ');
  const scoreVal = document.createElement('span');
  scoreVal.className = 'stat-value-accent';
  scoreWrap.appendChild(scoreVal);
  const gapsText = document.createElement('span');
  gapsText.className = 'history-stat';
  meta.append(scoreWrap, gapsText);

  const tilesWrap = document.createElement('div');
  tilesWrap.className = 'alignment-wrapper exp-tiles';

  const changeNote = document.createElement('p');
  changeNote.className = 'exp-note';
  changeNote.hidden = true;

  host.append(slidersRow, meta, tilesWrap, changeNote);

  function render() {
    const mVal = Number(mis.input.value);
    const gVal = Number(gap.input.value);
    mis.val.textContent = String(mVal);
    gap.val.textContent = String(gVal);

    const res = scoringExperiment(TOP, BOTTOM, mVal, gVal, 1);

    if (typeof renderOdometerFn === 'function') {
      renderOdometerFn(scoreVal, res.score);
    } else {
      scoreVal.textContent = String(res.score);
    }
    gapsText.textContent = `Gaps: ${res.gaps}`;

    if (prevGaps !== null && prevGaps !== res.gaps) {
      changeNote.textContent =
        res.gaps > prevGaps
          ? `The alignment changed: ${res.gaps} gap(s) appeared.`
          : res.gaps === 0
            ? 'The alignment changed: gaps disappeared (direct substitution is now cheaper).'
            : `The alignment changed: gaps dropped from ${prevGaps} to ${res.gaps}.`;
      changeNote.hidden = false;
    }
    prevGaps = res.gaps;

    tilesWrap.classList.add('is-fading');
    requestAnimationFrame(() => {
      tilesWrap.innerHTML = '';
      const r1 = document.createElement('div');
      r1.className = 'alignment-row';
      const mr = document.createElement('div');
      mr.className = 'alignment-row';
      const r2 = document.createElement('div');
      r2.className = 'alignment-row';

      for (let i = 0; i < res.alignedSeq1.length; i++) {
        r1.appendChild(createTile(res.alignedSeq1[i], 'DNA'));
        r2.appendChild(createTile(res.alignedSeq2[i], 'DNA'));
        const mk = document.createElement('span');
        mk.className = 'match-marker';
        mk.textContent = res.alignedSeq1[i] !== '-' && res.alignedSeq1[i] === res.alignedSeq2[i] ? '|' : ' ';
        mr.appendChild(mk);
      }
      tilesWrap.append(r1, mr, r2);
      tilesWrap.classList.remove('is-fading');
    });
  }

  mis.input.addEventListener('input', render);
  gap.input.addEventListener('input', render);
  render();
}

/* ---------------- Section 4: Substitution explorer ---------------- */
function initSubstitutionExplorer() {
  const host = document.getElementById('learn-swaps-widget');
  if (!host) return;

  const controls = document.createElement('div');
  controls.className = 'swap-controls';

  const makeSelect = (id, labelText, initial) => {
    const field = document.createElement('div');
    field.className = 'field';
    const label = document.createElement('label');
    label.setAttribute('for', id);
    label.textContent = labelText;
    const select = document.createElement('select');
    select.id = id;
    for (const aa of BLOSUM62_ORDER) {
      const opt = document.createElement('option');
      opt.value = aa;
      opt.textContent = aa;
      if (aa === initial) opt.selected = true;
      select.appendChild(opt);
    }
    field.append(label, select);
    return { field, select };
  };

  const fromSel = makeSelect('swap-from', 'From residue', 'I');
  const toSel = makeSelect('swap-to', 'To residue', 'L');
  controls.append(fromSel.field, toSel.field);

  const presets = document.createElement('div');
  presets.className = 'example-chips';
  const presetList = [
    { label: 'I to L', a: 'I', b: 'L' },
    { label: 'I to D', a: 'I', b: 'D' },
    { label: 'W to W', a: 'W', b: 'W' },
  ];
  for (const p of presetList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'example-chip';
    btn.textContent = p.label;
    btn.addEventListener('click', () => {
      fromSel.select.value = p.a;
      toSel.select.value = p.b;
      render();
    });
    presets.appendChild(btn);
  }

  const resultBox = document.createElement('div');
  resultBox.className = 'swap-result';

  const openMatrixBtn = document.createElement('button');
  openMatrixBtn.type = 'button';
  openMatrixBtn.className = 'secondary-btn';
  openMatrixBtn.textContent = 'View full BLOSUM62 matrix';
  openMatrixBtn.addEventListener('click', () => {
    location.hash = '#analysis';
    const details = document.getElementById('blosum-details');
    if (details) {
      details.hidden = false;
      details.open = true;
      const btn = document.querySelector('#seq-type-group .seg-btn[data-type="protein"]');
      if (btn) btn.click();
      setTimeout(() => details.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    }
  });

  host.append(controls, presets, resultBox, openMatrixBtn);

  function render() {
    const a = fromSel.select.value;
    const b = toSel.select.value;
    const score = blosum62Score(a, b);
    const label = a === b ? 'identical' : score > 0 ? 'similar' : 'different';

    resultBox.innerHTML = '';
    const pair = document.createElement('div');
    pair.className = 'swap-pair';
    pair.append(createTile(a, 'protein'), document.createTextNode('→'), createTile(b, 'protein'));

    const scoreNum = document.createElement('strong');
    scoreNum.className = 'swap-score-num';
    scoreNum.textContent = score > 0 ? `+${score}` : String(score);

    const badge = document.createElement('span');
    badge.className = score > 0 ? 'badge badge-ready' : 'badge badge-soon';
    badge.textContent = label;

    const barTrack = document.createElement('div');
    barTrack.className = 'coverage-track swap-bar';
    const barFill = document.createElement('div');
    barFill.className = 'coverage-fill is-visible';
    // Scale -4..+11 across 0..100%
    const pct = Math.max(4, Math.min(100, ((score + 4) / 15) * 100));
    barFill.style.left = '0';
    barFill.style.width = `${pct.toFixed(1)}%`;
    if (score <= 0) {
      barFill.style.backgroundColor = 'var(--base-T)';
    }
    barTrack.appendChild(barFill);

    resultBox.append(pair, scoreNum, badge, barTrack);
  }

  fromSel.select.addEventListener('change', render);
  toSel.select.addEventListener('change', render);
  render();
}

/* ---------------- Section 5: Glossary ---------------- */
function initGlossary() {
  const host = document.getElementById('learn-glossary-widget');
  if (!host) return;

  const grid = document.createElement('div');
  grid.className = 'glossary-grid';

  for (const item of GLOSSARY) {
    const card = document.createElement('article');
    card.className = 'glossary-card';

    const dt = document.createElement('h3');
    dt.textContent = item.term;

    const dd = document.createElement('p');
    dd.textContent = item.definition;

    card.append(dt, dd);
    grid.appendChild(card);
  }

  host.appendChild(grid);
}

/* ---------------- Section 6: Quick quiz ---------------- */
function initQuiz() {
  const host = document.getElementById('learn-quiz-widget');
  if (!host) return;

  const questions = buildQuiz();
  let current = 0;
  let score = 0;
  let answered = false;

  function renderQuestion() {
    host.innerHTML = '';

    if (current >= questions.length) {
      const doneBox = document.createElement('div');
      doneBox.className = 'quiz-done';
      doneBox.appendChild(createCheckmarkSvg());

      const h = document.createElement('h3');
      h.textContent = `You scored ${score} out of ${questions.length}!`;

      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'cta-btn';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => {
        current = 0;
        score = 0;
        answered = false;
        renderQuestion();
      });

      doneBox.append(h, retry);
      host.appendChild(doneBox);

      showToast({
        type: 'success',
        title: 'Quiz complete',
        message: `You scored ${score} of ${questions.length}.`,
      });
      return;
    }

    const q = questions[current];
    answered = false;

    const progress = document.createElement('p');
    progress.className = 'quiz-progress';
    progress.textContent = `Question ${current + 1} of ${questions.length}`;

    const fieldset = document.createElement('fieldset');
    fieldset.className = 'quiz-fieldset';

    const legend = document.createElement('legend');
    legend.textContent = q.prompt;
    fieldset.appendChild(legend);

    const feedback = document.createElement('div');
    feedback.className = 'quiz-feedback';
    feedback.setAttribute('aria-live', 'polite');

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'player-btn player-btn-primary';
    nextBtn.textContent = current === questions.length - 1 ? 'See score' : 'Next question';
    nextBtn.hidden = true;
    nextBtn.addEventListener('click', () => {
      current += 1;
      renderQuestion();
    });

    q.options.forEach((opt, idx) => {
      const label = document.createElement('label');
      label.className = 'quiz-option';

      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = `quiz-${q.id}`;
      radio.value = opt;
      radio.id = `quiz-${q.id}-${idx}`;

      radio.addEventListener('change', () => {
        if (answered) return;
        answered = true;
        const isCorrect = opt === q.answer;
        if (isCorrect) score += 1;

        for (const r of fieldset.querySelectorAll('input[type="radio"]')) {
          r.disabled = true;
        }

        feedback.innerHTML = '';
        const msg = document.createElement('p');
        msg.className = isCorrect ? 'quiz-msg is-correct' : 'quiz-msg is-wrong';
        msg.textContent = isCorrect
          ? `Correct! ${q.explanation}`
          : `Not quite (answer: ${q.answer}). ${q.explanation}`;
        feedback.appendChild(msg);

        if (!isCorrect && q.linkHref) {
          const link = document.createElement('a');
          link.href = q.linkHref;
          link.className = 'hero-secondary-link';
          link.textContent = q.linkLabel;
          feedback.appendChild(link);
        }

        nextBtn.hidden = false;
      });

      const text = document.createElement('span');
      text.textContent = opt;
      label.append(radio, text);
      fieldset.appendChild(label);
    });

    host.append(progress, fieldset, feedback, nextBtn);
  }

  renderQuestion();
}

export function initLearnWidgets({ renderOdometer } = {}) {
  initAlignByHand(renderOdometer);
  initEmbeddedStepPlayer();
  initScoringExperiment(renderOdometer);
  initSubstitutionExplorer();
  initGlossary();
  initQuiz();
}
