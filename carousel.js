import { SAMPLES } from './samples.js';
import { needlemanWunsch, smithWaterman } from './alignment.js';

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
  return { score: result.score, identity };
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
    const { score, identity } = computeSampleMetrics(sample);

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
    algoBadge.className = sample.algorithm === 'local' ? 'badge badge-soon' : 'badge badge-ready';
    algoBadge.textContent = sample.algorithm === 'local' ? 'Local' : 'Global';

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

    const scoreStat = document.createElement('span');
    scoreStat.textContent = `Score: ${score}`;

    const idStat = document.createElement('span');
    idStat.textContent = `Identity: ${identity}%`;

    metrics.append(scoreStat, idStat);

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
