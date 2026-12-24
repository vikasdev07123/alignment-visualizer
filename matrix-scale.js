/**
 * Scales a matrix wrapper's --cell-size CSS variable to fit its container width:
 *   clamp(26px, floor(containerWidth / numCols), 56px)
 * Also toggles a "Swipe to see more" hint when the matrix overflows at minimum size.
 */
export function attachMatrixScaler(wrapper, numCols, { minSize = 26, maxSize = 56, showHint = true } = {}) {
  if (!wrapper || !numCols) {
    return null;
  }

  let hintEl = null;
  let dismissedHint = false;

  if (showHint) {
    hintEl = document.createElement('p');
    hintEl.className = 'matrix-scroll-hint';
    hintEl.textContent = 'Swipe to see more';
    hintEl.hidden = true;
    wrapper.appendChild(hintEl);

    wrapper.addEventListener(
      'scroll',
      () => {
        if (!dismissedHint && wrapper.scrollLeft > 4) {
          dismissedHint = true;
          if (hintEl) hintEl.hidden = true;
        }
      },
      { passive: true }
    );
  }

  const update = () => {
    if (!wrapper.isConnected) return;
    const width = wrapper.clientWidth;
    if (width <= 0) return;

    const computed = Math.floor(width / numCols);
    const cellSize = Math.max(minSize, Math.min(maxSize, computed));
    wrapper.style.setProperty('--cell-size', `${cellSize}px`);

    if (hintEl && !dismissedHint) {
      const overflows = wrapper.scrollWidth > wrapper.clientWidth + 2;
      hintEl.hidden = !overflows;
    }
  };

  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(update);
    observer.observe(wrapper);
  }

  requestAnimationFrame(update);
  return { update };
}
