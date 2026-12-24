const MAX_SEQ_LEN = 2000;
const MAX_QUERY_LEN = 5000;
const VALID_MODES = new Set(['global', 'local', 'both']);
const VALID_TYPES = new Set(['auto', 'dna', 'rna', 'protein']);
const LETTERS_ONLY_RE = /^[A-Z]+$/;

function clampScore(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(-20, Math.min(20, Math.round(num)));
}

function cleanSeq(raw) {
  return String(raw ?? '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function encodeAnalysis(state = {}) {
  const params = new URLSearchParams();
  const a = cleanSeq(state.seq1);
  const b = cleanSeq(state.seq2);
  const mode = VALID_MODES.has(state.algorithm) ? state.algorithm : 'global';
  const rawType = String(state.typeOption || 'auto').toLowerCase();
  const type = VALID_TYPES.has(rawType) ? rawType : 'auto';
  const match = clampScore(state.match, 1);
  const mismatch = clampScore(state.mismatch, -1);
  const gap = clampScore(state.gap, type === 'protein' ? -4 : -2);

  params.set('a', a);
  params.set('b', b);
  params.set('m', mode);
  params.set('t', type);
  params.set('s', `${match},${mismatch},${gap}`);
  return params.toString();
}

export function decodeAnalysis(search = '') {
  try {
    const raw = String(search ?? '');
    const stripped = raw.startsWith('?') ? raw.slice(1) : raw;
    if (!stripped) {
      return { ok: false, state: null, errors: ['Empty query string.'] };
    }
    if (stripped.length > MAX_QUERY_LEN) {
      return { ok: false, state: null, errors: ['Share link is too long.'] };
    }

    const params = new URLSearchParams(stripped);
    const errors = [];

    const seq1 = cleanSeq(params.get('a'));
    const seq2 = cleanSeq(params.get('b'));

    if (!seq1 || !seq2) {
      errors.push('Both sequences are required.');
    }
    if (seq1.length > MAX_SEQ_LEN || seq2.length > MAX_SEQ_LEN) {
      errors.push(`Each sequence must be at most ${MAX_SEQ_LEN} letters.`);
    }
    if (seq1 && !LETTERS_ONLY_RE.test(seq1)) {
      errors.push('Sequence 1 contains non-letter characters.');
    }
    if (seq2 && !LETTERS_ONLY_RE.test(seq2)) {
      errors.push('Sequence 2 contains non-letter characters.');
    }

    if (errors.length > 0) {
      return { ok: false, state: null, errors };
    }

    const rawMode = String(params.get('m') || '').toLowerCase();
    const algorithm = VALID_MODES.has(rawMode) ? rawMode : 'global';

    const rawType = String(params.get('t') || '').toLowerCase();
    const typeLower = VALID_TYPES.has(rawType) ? rawType : 'auto';
    const typeOption =
      typeLower === 'dna' ? 'DNA' : typeLower === 'rna' ? 'RNA' : typeLower;

    const defaultGap = typeOption === 'protein' ? -4 : -2;
    const scoreParts = String(params.get('s') || '').split(',');
    const match = clampScore(scoreParts[0], 1);
    const mismatch = clampScore(scoreParts[1], -1);
    const gap = clampScore(scoreParts[2], defaultGap);

    return {
      ok: true,
      state: { seq1, seq2, algorithm, typeOption, match, mismatch, gap },
      errors: [],
    };
  } catch {
    return { ok: false, state: null, errors: ['Unable to parse share link.'] };
  }
}
