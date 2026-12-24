import { getLetterColorVar } from './colors.js';

const AMBIENT_COUNT = 20;
const MAX_TOTAL_ORBS = 120;
const MAX_SEQ_ORBS = MAX_TOTAL_ORBS - AMBIENT_COUNT;
const PULSE_DURATION_MS = 1000;
const VALID_BASES = new Set(['A', 'T', 'G', 'C', 'U']);
const VALID_PROTEIN = new Set([
  'A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L',
  'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'Y', 'X',
]);
let currentKind = 'DNA';

let maxOpacity = 0.22;
let blendMode = 'source-over';
let canvas = null;
let ctx = null;
let width = 0;
let height = 0;
let rafId = null;
let lastFrameTime = 0;
let reducedMotionQuery = null;

let palette = {};
let ambientOrbs = [];
let sequenceOrbs = [];
const activePulses = new Map();

function readPaletteFromCSS() {
  const styles = getComputedStyle(document.documentElement);
  const read = (varName) => styles.getPropertyValue(varName).trim();
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  blendMode = isDark ? 'lighter' : 'source-over';
  maxOpacity = isDark ? 0.35 : 0.22;

  palette = {
    A: read('--base-A'),
    T: read('--base-T'),
    G: read('--base-G'),
    C: read('--base-C'),
    U: read('--base-U'),
    gap: read('--base-gap'),
    ambient: read('--primary') || read('--accent-teal'),
  };
}

function handleThemeChange() {
  if (!ctx) {
    return;
  }

  readPaletteFromCSS();
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  for (const orb of ambientOrbs) {
    orb.color = palette.ambient;
    orb.targetAlpha = isDark ? randomBetween(0.06, 0.11) : randomBetween(0.04, 0.07);
    if (reducedMotionQuery?.matches) {
      orb.alpha = orb.targetAlpha;
    }
  }

  for (const orb of sequenceOrbs) {
    if (orb.base) {
      const varName = getLetterColorVar(orb.base, currentKind);
      const cssColor = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
      orb.color = cssColor || palette[orb.base] || palette.gap;
    }
    if (!orb.exiting) {
      orb.targetAlpha = isDark ? randomBetween(0.16, 0.25) : randomBetween(0.1, 0.16);
      if (reducedMotionQuery?.matches) {
        orb.alpha = orb.targetAlpha;
      }
    }
  }

  // Redraw statically if reduced motion is active; otherwise the running loop picks up the new palette.
  if (reducedMotionQuery?.matches) {
    drawFrame(performance.now());
  }
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function createOrb(base, color, isAmbient = false) {
  const radius = isAmbient ? randomBetween(70, 140) : randomBetween(55, 115);
  const speed = isAmbient ? randomBetween(8, 18) : randomBetween(14, 34);
  const angle = Math.random() * Math.PI * 2;
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const targetAlpha = isAmbient
    ? isDark
      ? randomBetween(0.06, 0.11)
      : randomBetween(0.04, 0.07)
    : isDark
      ? randomBetween(0.16, 0.25)
      : randomBetween(0.1, 0.16);

  return {
    base,
    color,
    isAmbient,
    x: randomBetween(0, Math.max(width, 1)),
    y: randomBetween(0, Math.max(height, 1)),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    alpha: isAmbient ? targetAlpha : 0,
    targetAlpha,
    exiting: false,
  };
}

function sampleEvenly(letters, maxCount) {
  if (letters.length <= maxCount) {
    return letters;
  }

  const sampled = [];
  for (let i = 0; i < maxCount; i++) {
    const index = Math.floor((i * letters.length) / maxCount);
    sampled.push(letters[index]);
  }
  return sampled;
}

function resizeCanvas() {
  if (!canvas || !ctx) {
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Keep existing orbs inside the new viewport bounds after resize.
  for (const orb of [...ambientOrbs, ...sequenceOrbs]) {
    orb.x = Math.min(Math.max(orb.x, 0), width);
    orb.y = Math.min(Math.max(orb.y, 0), height);
  }

  if (reducedMotionQuery?.matches) {
    drawFrame(performance.now());
  }
}

function getPulseFactor(base, now) {
  if (!base || !activePulses.has(base)) {
    return 0;
  }

  const startTime = activePulses.get(base);
  const elapsed = now - startTime;

  if (elapsed >= PULSE_DURATION_MS) {
    activePulses.delete(base);
    return 0;
  }

  // Smooth rise-and-fall curve (0 -> 1 -> 0) over 1 second.
  return Math.sin((elapsed / PULSE_DURATION_MS) * Math.PI);
}

function updateOrbs(dt) {
  const fadeRate = 1.6; // Alpha change per second (~0.15s fade for typical orbs)

  const allOrbs = [...ambientOrbs, ...sequenceOrbs];
  for (const orb of allOrbs) {
    // Move orb slowly and bounce softly off the screen edges.
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;

    if (orb.x < 0) {
      orb.x = 0;
      orb.vx = Math.abs(orb.vx);
    } else if (orb.x > width) {
      orb.x = width;
      orb.vx = -Math.abs(orb.vx);
    }

    if (orb.y < 0) {
      orb.y = 0;
      orb.vy = Math.abs(orb.vy);
    } else if (orb.y > height) {
      orb.y = height;
      orb.vy = -Math.abs(orb.vy);
    }

    // Smoothly fade alpha toward targetAlpha (fade in for new, fade out for removed).
    if (orb.alpha < orb.targetAlpha) {
      orb.alpha = Math.min(orb.targetAlpha, orb.alpha + fadeRate * dt);
    } else if (orb.alpha > orb.targetAlpha) {
      orb.alpha = Math.max(orb.targetAlpha, orb.alpha - fadeRate * dt);
    }
  }

  // Remove orbs that have completely faded out.
  sequenceOrbs = sequenceOrbs.filter((orb) => !(orb.exiting && orb.alpha <= 0.005));
}

function drawFrame(now) {
  if (!ctx) {
    return;
  }

  ctx.clearRect(0, 0, width, height);

  const allOrbs = [...ambientOrbs, ...sequenceOrbs];
  for (const orb of allOrbs) {
    if (orb.alpha <= 0.002) {
      continue;
    }

    const pulse = reducedMotionQuery?.matches ? 0 : getPulseFactor(orb.base, now);
    const drawRadius = orb.radius * (1 + pulse * 0.4);
    const drawAlpha = Math.min(orb.alpha + pulse * (blendMode === 'lighter' ? 0.14 : 0.08), maxOpacity);

    const gradient = ctx.createRadialGradient(
      orb.x,
      orb.y,
      0,
      orb.x,
      orb.y,
      drawRadius
    );
    gradient.addColorStop(0, orb.color);
    gradient.addColorStop(1, 'transparent');

    ctx.save();
    // Additive ("lighter") in dark mode for soft glow, normal ("source-over") in light mode.
    ctx.globalCompositeOperation = blendMode;
    ctx.globalAlpha = drawAlpha;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, drawRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function loop(now) {
  if (document.hidden || reducedMotionQuery?.matches) {
    rafId = null;
    return;
  }

  const dt = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.05) : 0.016;
  lastFrameTime = now;

  updateOrbs(dt);
  drawFrame(now);

  rafId = requestAnimationFrame(loop);
}

function startLoop() {
  if (rafId !== null || document.hidden || reducedMotionQuery?.matches) {
    return;
  }

  lastFrameTime = 0;
  rafId = requestAnimationFrame(loop);
}

function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopLoop();
  } else if (reducedMotionQuery?.matches) {
    drawFrame(performance.now());
  } else {
    startLoop();
  }
}

function handleReducedMotionChange() {
  if (reducedMotionQuery?.matches) {
    stopLoop();
    for (const orb of sequenceOrbs) {
      if (!orb.exiting) {
        orb.alpha = orb.targetAlpha;
      }
    }
    sequenceOrbs = sequenceOrbs.filter((orb) => !orb.exiting);
    drawFrame(performance.now());
  } else {
    startLoop();
  }
}

export function initBackground() {
  canvas = document.getElementById('bg-canvas');
  if (!canvas) {
    return;
  }

  ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  readPaletteFromCSS();
  reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  resizeCanvas();

  ambientOrbs = [];
  for (let i = 0; i < AMBIENT_COUNT; i++) {
    ambientOrbs.push(createOrb(null, palette.ambient, true));
  }

  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('themechange', handleThemeChange);
  window.addEventListener('accentchange', handleThemeChange);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  reducedMotionQuery.addEventListener('change', handleReducedMotionChange);

  if (reducedMotionQuery.matches) {
    drawFrame(performance.now());
  } else {
    startLoop();
  }
}

export function updateBackground(seq1 = '', seq2 = '', kind = 'DNA') {
  if (!ctx) {
    return;
  }

  currentKind = kind;
  if (!palette.ambient) {
    readPaletteFromCSS();
  }

  const allowed = kind === 'protein' ? VALID_PROTEIN : VALID_BASES;
  const combined = [...`${seq1}${seq2}`.toUpperCase()].filter((ch) => allowed.has(ch));
  const targetLetters = sampleEvenly(combined, MAX_SEQ_ORBS);

  // Count how many active orbs we need per base letter.
  const needed = new Map();
  for (const letter of targetLetters) {
    needed.set(letter, (needed.get(letter) || 0) + 1);
  }

  // Keep existing matching orbs where possible, and smoothly fade out extras.
  const activeCounts = new Map();
  for (const orb of sequenceOrbs) {
    if (orb.exiting) {
      continue;
    }

    const want = needed.get(orb.base) || 0;
    const have = activeCounts.get(orb.base) || 0;

    if (have < want) {
      activeCounts.set(orb.base, have + 1);
    } else {
      orb.exiting = true;
      orb.targetAlpha = 0;
    }
  }

  // Create new orbs (starting at alpha 0 so they fade in) for missing letters.
  const styles = getComputedStyle(document.documentElement);
  for (const [base, want] of needed.entries()) {
    const have = activeCounts.get(base) || 0;
    const toAdd = want - have;
    const varName = getLetterColorVar(base, kind);
    const color = styles.getPropertyValue(varName).trim() || palette[base] || palette.gap;

    for (let i = 0; i < toAdd; i++) {
      sequenceOrbs.push(createOrb(base, color, false));
    }
  }

  // In reduced-motion mode, snap directly to final visibility and redraw once.
  if (reducedMotionQuery?.matches) {
    sequenceOrbs = sequenceOrbs.filter((orb) => !orb.exiting);
    for (const orb of sequenceOrbs) {
      orb.alpha = orb.targetAlpha;
    }
    drawFrame(performance.now());
  } else {
    startLoop();
  }
}

export function pulseBackground(bases = []) {
  if (!ctx || reducedMotionQuery?.matches) {
    return;
  }

  const now = performance.now();
  const allowed = currentKind === 'protein' ? VALID_PROTEIN : VALID_BASES;
  for (const base of bases) {
    const upper = String(base).toUpperCase();
    if (allowed.has(upper)) {
      activePulses.set(upper, now);
    }
  }

  startLoop();
}
