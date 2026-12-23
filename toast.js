const MAX_TOASTS = 3;
const STACK_GAP_PX = 10;
const EXIT_DURATION_MS = 220;

let stackEl = null;
let liveRegionEl = null;
let isPaused = false;
const activeToasts = [];

function createIconSvg(type) {
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs = {}) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  };

  const svg = make('svg', {
    class: `toast-icon toast-icon-${type}`,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
  });

  if (type === 'success') {
    svg.appendChild(
      make('circle', {
        class: 'toast-draw-circle',
        cx: 12,
        cy: 12,
        r: 9.5,
        pathLength: 1,
      })
    );
    svg.appendChild(
      make('path', {
        class: 'toast-draw-mark',
        d: 'M7.5 12.5l3 3 6-6.5',
        pathLength: 1,
      })
    );
  } else if (type === 'error') {
    svg.appendChild(
      make('circle', {
        class: 'toast-draw-circle',
        cx: 12,
        cy: 12,
        r: 9.5,
        pathLength: 1,
      })
    );
    svg.appendChild(
      make('path', {
        class: 'toast-draw-mark',
        d: 'M9 9l6 6',
        pathLength: 1,
      })
    );
    svg.appendChild(
      make('path', {
        class: 'toast-draw-mark toast-draw-mark-late',
        d: 'M15 9l-6 6',
        pathLength: 1,
      })
    );
  } else {
    svg.appendChild(
      make('circle', {
        class: 'toast-draw-circle',
        cx: 12,
        cy: 12,
        r: 9.5,
        pathLength: 1,
      })
    );
    svg.appendChild(
      make('path', {
        class: 'toast-draw-mark',
        d: 'M12 11v5',
        pathLength: 1,
      })
    );
    svg.appendChild(
      make('circle', {
        cx: 12,
        cy: 7.75,
        r: 1.05,
        fill: 'currentColor',
        stroke: 'none',
      })
    );
  }

  return svg;
}

function ensureContainer() {
  if (stackEl) {
    return;
  }

  stackEl = document.createElement('div');
  stackEl.className = 'toast-stack';
  stackEl.setAttribute('role', 'region');
  stackEl.setAttribute('aria-label', 'Notifications');

  liveRegionEl = document.createElement('div');
  liveRegionEl.className = 'toast-live-region';
  liveRegionEl.setAttribute('aria-live', 'polite');
  liveRegionEl.setAttribute('aria-relevant', 'additions');
  stackEl.appendChild(liveRegionEl);

  stackEl.addEventListener('pointerenter', pauseAllTimers);
  stackEl.addEventListener('pointerleave', resumeIfUnfocused);
  stackEl.addEventListener('focusin', pauseAllTimers);
  stackEl.addEventListener('focusout', () => {
    // Wait a tick so focus moving between buttons inside the stack stays paused.
    setTimeout(resumeIfUnfocused, 0);
  });

  document.body.appendChild(stackEl);
}

function isStackInteracted() {
  if (!stackEl) {
    return false;
  }
  return stackEl.matches(':hover') || stackEl.contains(document.activeElement);
}

function startToastTimer(entry) {
  if (entry.removing || entry.timeoutId !== null || entry.remainingMs <= 0) {
    return;
  }
  entry.startedAt = performance.now();
  entry.timeoutId = setTimeout(() => {
    entry.timeoutId = null;
    entry.remainingMs = 0;
    dismissToast(entry);
  }, entry.remainingMs);
}

function clearToastTimer(entry) {
  if (entry.timeoutId !== null) {
    clearTimeout(entry.timeoutId);
    entry.timeoutId = null;
  }
}

function pauseAllTimers() {
  if (isPaused) {
    return;
  }
  isPaused = true;
  const now = performance.now();
  for (const entry of activeToasts) {
    if (entry.timeoutId !== null) {
      const elapsed = now - entry.startedAt;
      entry.remainingMs = Math.max(0, entry.remainingMs - elapsed);
      clearToastTimer(entry);
    }
  }
}

function resumeIfUnfocused() {
  if (isStackInteracted()) {
    return;
  }
  isPaused = false;
  for (const entry of activeToasts) {
    startToastTimer(entry);
  }
}

function updateStackLayout() {
  // activeToasts[0] is newest (front), activeToasts[len - 1] is oldest (back).
  let expandedOffset = 0;
  for (let i = 0; i < activeToasts.length; i++) {
    const entry = activeToasts[i];
    entry.el.style.setProperty('--index', String(i));
    entry.el.style.setProperty('--offset-y', `${expandedOffset}px`);
    expandedOffset += entry.el.offsetHeight + STACK_GAP_PX;
  }
}

function dismissToast(entry, immediate = false) {
  if (entry.removing) {
    return;
  }
  entry.removing = true;
  clearToastTimer(entry);

  const idx = activeToasts.indexOf(entry);
  if (idx !== -1) {
    activeToasts.splice(idx, 1);
  }
  updateStackLayout();

  if (immediate) {
    entry.el.remove();
    return;
  }

  entry.el.classList.remove('is-entered');
  entry.el.classList.add('is-exiting');

  setTimeout(() => {
    entry.el.remove();
  }, EXIT_DURATION_MS);
}

export function showToast({ type = 'info', title = '', message = '', duration = 4000, action = null } = {}) {
  const safeType = type === 'success' || type === 'error' ? type : 'info';
  ensureContainer();

  // Keep at most 3 active toasts; drop the oldest when adding a 4th.
  while (activeToasts.length >= MAX_TOASTS) {
    const oldest = activeToasts[activeToasts.length - 1];
    dismissToast(oldest, false);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${safeType}`;
  if (safeType === 'error') {
    toast.setAttribute('role', 'alert');
  }

  const iconWrap = document.createElement('div');
  iconWrap.className = 'toast-icon-wrap';
  iconWrap.appendChild(createIconSvg(safeType));
  toast.appendChild(iconWrap);

  const content = document.createElement('div');
  content.className = 'toast-content';

  if (title) {
    const titleEl = document.createElement('p');
    titleEl.className = 'toast-title';
    titleEl.textContent = title;
    content.appendChild(titleEl);
  }

  if (message) {
    const msgEl = document.createElement('p');
    msgEl.className = 'toast-message';
    msgEl.textContent = message;
    content.appendChild(msgEl);
  }

  const entry = {
    el: toast,
    remainingMs: Math.max(500, duration),
    startedAt: 0,
    timeoutId: null,
    removing: false,
  };

  if (action && action.label && typeof action.onClick === 'function') {
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'toast-action';
    actionBtn.textContent = action.label;
    actionBtn.addEventListener('click', () => {
      action.onClick();
      dismissToast(entry);
    });
    content.appendChild(actionBtn);
  }

  toast.appendChild(content);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.textContent = '×';

  closeBtn.addEventListener('click', () => dismissToast(entry));
  toast.appendChild(closeBtn);

  activeToasts.unshift(entry);
  liveRegionEl.appendChild(toast);
  updateStackLayout();

  // Enter on next frame so CSS transitions slide up and fade in smoothly.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!entry.removing) {
        toast.classList.add('is-entered');
        updateStackLayout();
      }
    });
  });

  if (!isPaused && !isStackInteracted()) {
    startToastTimer(entry);
  }
}
