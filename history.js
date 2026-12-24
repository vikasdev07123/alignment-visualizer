export const HISTORY_KEY = 'av.history.v1';
export const HISTORY_VERSION = 1;
export const MAX_HISTORY_ITEMS = 20;

// In-memory fallback per storage object when localStorage is blocked or full.
const memoryFallbacks = new WeakMap();
let defaultMemoryFallback = [];

function getFallback(storage) {
  if (storage && typeof storage === 'object') {
    if (!memoryFallbacks.has(storage)) {
      memoryFallbacks.set(storage, []);
    }
    return memoryFallbacks.get(storage);
  }
  return defaultMemoryFallback;
}

function setFallback(storage, items) {
  const copy = items.slice(0, MAX_HISTORY_ITEMS);
  if (storage && typeof storage === 'object') {
    memoryFallbacks.set(storage, copy);
  } else {
    defaultMemoryFallback = copy;
  }
  return copy;
}

function writeItems(storage, items) {
  const trimmed = items.slice(0, MAX_HISTORY_ITEMS);
  setFallback(storage, trimmed);

  if (!storage || typeof storage.setItem !== 'function') {
    return trimmed;
  }

  try {
    storage.setItem(
      HISTORY_KEY,
      JSON.stringify({ version: HISTORY_VERSION, items: trimmed })
    );
  } catch {
    // Storage blocked or quota exceeded: keep the in-memory fallback for this session.
  }

  return trimmed;
}

function isSameAnalysis(a, b) {
  return (
    a.seq1 === b.seq1 &&
    a.seq2 === b.seq2 &&
    a.algorithm === b.algorithm &&
    a.match === b.match &&
    a.mismatch === b.mismatch &&
    a.gap === b.gap
  );
}

export function loadHistory(storage) {
  if (!storage || typeof storage.getItem !== 'function') {
    return [...getFallback(storage)];
  }

  try {
    const raw = storage.getItem(HISTORY_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.version !== HISTORY_VERSION ||
      !Array.isArray(parsed.items)
    ) {
      return [];
    }

    return parsed.items.slice(0, MAX_HISTORY_ITEMS);
  } catch {
    // Corrupted JSON or blocked storage read: return empty list (or session fallback if read threw).
    return [...getFallback(storage)];
  }
}

export function addEntry(storage, entry) {
  const current = loadHistory(storage);
  const normalized = {
    id: entry.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: entry.createdAt ?? Date.now(),
    seq1: entry.seq1,
    seq2: entry.seq2,
    algorithm: entry.algorithm === 'local' ? 'local' : 'global',
    match: entry.match,
    mismatch: entry.mismatch,
    gap: entry.gap,
    score: entry.score,
    identity: entry.identity,
    length: entry.length,
    ...(entry.kind ? { kind: entry.kind } : {}),
    ...(entry.matrix !== undefined ? { matrix: entry.matrix } : {}),
  };

  // Dedupe: remove any existing entry with the same sequences, algorithm, and scoring.
  const withoutDuplicate = current.filter((item) => !isSameAnalysis(item, normalized));
  const next = [normalized, ...withoutDuplicate].slice(0, MAX_HISTORY_ITEMS);

  return writeItems(storage, next);
}

export function removeEntry(storage, id) {
  const current = loadHistory(storage);
  const next = current.filter((item) => item.id !== id);
  return writeItems(storage, next);
}

export function restoreEntry(storage, entry, index) {
  const current = loadHistory(storage).filter((item) => item.id !== entry.id);
  const safeIndex = Math.max(0, Math.min(index, current.length));
  current.splice(safeIndex, 0, entry);
  return writeItems(storage, current.slice(0, MAX_HISTORY_ITEMS));
}

export function clearHistory(storage) {
  return writeItems(storage, []);
}
