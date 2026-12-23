import { SAMPLES } from './samples.js';
import { needlemanWunsch, smithWaterman, compareAlignments } from './alignment.js';

const VALID_BASES = new Set(['A', 'T', 'G', 'C', 'U']);

function createBaseTile(char) {
  const tile = document.createElement('span');
  tile.className = 'base base-mini';
  tile.textContent = char;
  if (VALID_BASES.has(char)) {
    tile.classList.add(`base-${char}`);
  } else {
    tile.classList.add('base-invalid');
  }
  return tile;
}

function createSequencePreview(seq) {
  const row = document.createElement('div');
  row.className = 'library-seq-row';
  const shown = seq.slice(0, 14);
  for (const ch of shown) {
    row.appendChild(createBaseTile(ch));
  }
  if (seq.length > 14) {
    const more = document.createElement('span');
    more.className = 'history-seq-more';
    more.textContent = '…';
    row.appendChild(more);
  }
  return row;
}

function computeSampleMetrics(sample) {
  if (sample.algorithm === 'both') {
    const cmp = compareAlignments(
      sample.seq1,
      sample.seq2,
      sample.match,
      sample.mismatch,
      sample.gap
    );
    return {
      isCompare: true,
      globalScore: cmp.summary.globalScore,
      localScore: cmp.summary.localScore,
    };
  }

  const result =
    sample.algorithm === 'local'
      ? smithWaterman(sample.seq1, sample.seq2, sample.match, sample.mismatch, sample.gap)
      : needlemanWunsch(sample.seq1, sample.seq2, sample.match, sample.mismatch, sample.gap);

  let matches = 0;
  const len = result.alignedSeq1.length;
  for (let i = 0; i < len; i++) {
    if (
      result.alignedSeq1[i] !== '-' &&
      result.alignedSeq1[i] === result.alignedSeq2[i]
    ) {
      matches += 1;
    }
  }
  const identity = len > 0 ? ((matches / len) * 100).toFixed(1) : '0.0';
  return { isCompare: false, score: result.score, identity };
}

export function initSampleLibrary({ onLoadSample } = {}) {
  const carousel = document.getElementById('sample-carousel');
  const track = document.getElementById('carousel-track');
  const prevBtn = document.getElementById('carousel-prev');
  const nextBtn = document.getElementById('carousel-next');
  const dotsContainer = document.getElementById('carousel-dots');

  if (!carousel || !track || !prevBtn || !nextBtn || !dotsContainer) {
    return null;
  }

  let activeIndex = 0;
  const total = SAMPLES.length;
  const cardEls = [];
  const loadBtnEls = [];
  const dotEls = [];

  track.innerHTML = '';
  dotsContainer.innerHTML = '';

  SAMPLES.forEach((sample, idx) => {
    const sampleMetrics = computeSampleMetrics(sample);

    const card = document.createElement('article');
    card.className = 'carousel-card';
    card.setAttribute('role', 'group');
    card.setAttribute('aria-roledescription', 'slide');
    card.setAttribute('aria-label', `${idx + 1} of ${total}`);
    card.dataset.index = String(idx);

    const badges = document.createElement('div');
    badges.className = 'library-badges';

    const kindBadge = document.createElement('span');
    kindBadge.className = 'badge badge-soon';
    kindBadge.textContent = sample.kind;

    const algoBadge = document.createElement('span');
    if (sample.algorithm === 'both') {
      algoBadge.className = 'badge badge-ready';
      algoBadge.textContent = 'Compare';
    } else if (sample.algorithm === 'local') {
      algoBadge.className = 'badge badge-soon';
      algoBadge.textContent = 'Local';
    } else {
      algoBadge.className = 'badge badge-ready';
      algoBadge.textContent = 'Global';
    }

    badges.append(kindBadge, algoBadge);

    const title = document.createElement('h2');
    title.className = 'library-card-title';
    title.textContent = sample.title;

    const desc = document.createElement('p');
    desc.className = 'library-card-desc';
    desc.textContent = sample.description;

    const seqs = document.createElement('div');
    seqs.className = 'library-seqs';
    seqs.append(createSequencePreview(sample.seq1), createSequencePreview(sample.seq2));

    const scoring = document.createElement('p');
    scoring.className = 'library-scoring';
    scoring.textContent = `Match ${sample.match} · Mismatch ${sample.mismatch} · Gap ${sample.gap}`;

    const metrics = document.createElement('div');
    metrics.className = 'library-metrics';

    if (sampleMetrics.isCompare) {
      const bothStat = document.createElement('span');
      bothStat.textContent = `Global ${sampleMetrics.globalScore}, Local ${sampleMetrics.localScore}`;
      metrics.appendChild(bothStat);
    } else {
      const scoreStat = document.createElement('span');
      scoreStat.textContent = `Score: ${sampleMetrics.score}`;

      const idStat = document.createElement('span');
      idStat.textContent = `Identity: ${sampleMetrics.identity}%`;

      metrics.append(scoreStat, idStat);
    }

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'cta-btn library-load-btn';
    loadBtn.textContent = 'Load in analysis';
    loadBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      if (idx !== activeIndex) {
        goTo(idx);
        return;
      }
      if (typeof onLoadSample === 'function') {
        onLoadSample(sample);
      }
    });

    card.addEventListener('click', () => {
      if (idx !== activeIndex) {
        goTo(idx);
      }
    });

    card.append(badges, title, desc, seqs, scoring, metrics, loadBtn);
    track.appendChild(card);
    cardEls.push(card);
    loadBtnEls.push(loadBtn);

    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'carousel-dot';
    dot.setAttribute('aria-label', `Go to slide ${idx + 1}: ${sample.title}`);
    dot.addEventListener('click', () => goTo(idx));
    dotsContainer.appendChild(dot);
    dotEls.push(dot);
  });

  function updateSlides(fractionalShift = 0) {
    cardEls.forEach((card, idx) => {
      const offset = idx - (activeIndex - fractionalShift);
      const abs = Math.abs(offset);
      card.style.setProperty('--offset', offset.toFixed(3));
      card.style.setProperty('--abs', abs.toFixed(3));

      const isActive = idx === activeIndex;
      card.classList.toggle('is-active', isActive);
      card.classList.toggle('is-far', abs > 2.25);

      const loadBtn = loadBtnEls[idx];
      if (loadBtn) {
        loadBtn.setAttribute('tabindex', isActive ? '0' : '-1');
      }
    });

    dotEls.forEach((dot, idx) => {
      const isCurrent = idx === activeIndex;
      dot.classList.toggle('is-active', isCurrent);
      dot.setAttribute('aria-current', isCurrent ? 'true' : 'false');
    });

    prevBtn.disabled = activeIndex === 0;
    nextBtn.disabled = activeIndex === total - 1;
  }

  function goTo(index) {
    activeIndex = Math.max(0, Math.min(index, total - 1));
    updateSlides(0);
  }

  prevBtn.addEventListener('click', () => goTo(activeIndex - 1));
  nextBtn.addEventListener('click', () => goTo(activeIndex + 1));

  carousel.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(activeIndex - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(activeIndex + 1);
    }
  });

  // Pointer drag / swipe with velocity snapping and lifted active card
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let dragPointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastX = 0;
  let lastTime = 0;
  let velocity = 0; // px per ms
  let isDragging = false;
  let suppressClick = false;
  let currentFraction = 0;

  track.addEventListener('pointerdown', (event) => {
    if (reducedMotionQuery.matches) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    dragPointerId = event.pointerId;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    lastX = event.clientX;
    lastTime = performance.now();
    velocity = 0;
    isDragging = false;
    suppressClick = false;
    currentFraction = 0;
  });

  track.addEventListener('pointermove', (event) => {
    if (dragPointerId !== event.pointerId) return;

    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;

    if (!isDragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        // Vertical scroll gesture; cancel horizontal drag.
        dragPointerId = null;
        return;
      }
      if (Math.abs(dx) < 5) {
        // Movement under 5px counts as a tap/click, not a drag.
        return;
      }
      isDragging = true;
      suppressClick = true;
      track.classList.add('is-dragging');
      if (cardEls[activeIndex]) {
        cardEls[activeIndex].classList.add('is-lifted');
      }
      if (track.setPointerCapture) {
        try {
          track.setPointerCapture(dragPointerId);
        } catch {
          // Ignore capture errors.
        }
      }
    }

    const now = performance.now();
    const dt = Math.max(now - lastTime, 1);
    const instantVelocity = (event.clientX - lastX) / dt;
    velocity = velocity * 0.65 + instantVelocity * 0.35;
    lastX = event.clientX;
    lastTime = now;

    // Tilt lifted card up to +-3deg based on horizontal velocity.
    const tiltDeg = Math.max(-3, Math.min(3, velocity * 3.5));
    if (cardEls[activeIndex]) {
      cardEls[activeIndex].style.setProperty('--drag-tilt', `${tiltDeg.toFixed(2)}deg`);
    }

    const cardWidth = cardEls[activeIndex]?.offsetWidth || 320;
    const spacing = Math.max(cardWidth * 0.68, 160);
    currentFraction = dx / spacing;

    // Slight resistance past the first/last slide.
    if (
      (activeIndex === 0 && currentFraction > 0) ||
      (activeIndex === total - 1 && currentFraction < 0)
    ) {
      currentFraction *= 0.35;
    }

    updateSlides(currentFraction);
  });

  const endDrag = (event) => {
    if (dragPointerId !== event.pointerId) return;
    dragPointerId = null;

    if (!isDragging) return;
    isDragging = false;
    track.classList.remove('is-dragging');

    for (const card of cardEls) {
      card.classList.remove('is-lifted');
      card.style.removeProperty('--drag-tilt');
    }

    // Factor in horizontal velocity so quick flicks advance cleanly.
    const momentumOffset = Math.max(-1.4, Math.min(1.4, velocity * 1.1));
    const projected = activeIndex - currentFraction - momentumOffset;
    const targetIndex = Math.max(0, Math.min(total - 1, Math.round(projected)));

    currentFraction = 0;
    goTo(targetIndex);
  };

  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);

  // Prevent accidental click/navigation immediately after a drag gesture.
  track.addEventListener(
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

  updateSlides(0);

  return {
    track,
    cardEls,
    getActiveIndex: () => activeIndex,
    getTotal: () => total,
    goTo,
    updateSlides,
  };
}
