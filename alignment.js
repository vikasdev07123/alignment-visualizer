function makeLinearScoreFn(match, mismatch) {
  return (a, b) => (a === b ? match : mismatch);
}

/**
 * Classifies one aligned column as "gap", "identical", "similar" (score > 0 and different), or "mismatch".
 */
export function classifyColumn(a, b, scoreFn) {
  if (a === '-' || b === '-') return 'gap';
  if (a === b) return 'identical';
  const s = typeof scoreFn === 'function' ? scoreFn(a, b) : -1;
  return s > 0 ? 'similar' : 'mismatch';
}

export function needlemanWunschWith(seq1, seq2, scoreFn, gap) {
  const rows = seq1.length + 1;
  const cols = seq2.length + 1;
  const matrix = Array.from({ length: rows }, () => Array(cols).fill(0));

  for (let i = 1; i < rows; i++) {
    matrix[i][0] = i * gap;
  }

  for (let j = 1; j < cols; j++) {
    matrix[0][j] = j * gap;
  }

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const subScore = scoreFn(seq1[i - 1], seq2[j - 1]);
      const fromDiagonal = matrix[i - 1][j - 1] + subScore;
      const fromUp = matrix[i - 1][j] + gap;
      const fromLeft = matrix[i][j - 1] + gap;

      matrix[i][j] = Math.max(fromDiagonal, fromUp, fromLeft);
    }
  }

  const score = matrix[rows - 1][cols - 1];

  const aligned1Chars = [];
  const aligned2Chars = [];
  const path = [];

  let i = seq1.length;
  let j = seq2.length;

  while (i > 0 || j > 0) {
    path.push([i, j]);

    const diagScore = i > 0 && j > 0 ? scoreFn(seq1[i - 1], seq2[j - 1]) : null;

    if (i > 0 && j > 0 && matrix[i][j] === matrix[i - 1][j - 1] + diagScore) {
      aligned1Chars.push(seq1[i - 1]);
      aligned2Chars.push(seq2[j - 1]);
      i -= 1;
      j -= 1;
    } else if (i > 0 && matrix[i][j] === matrix[i - 1][j] + gap) {
      aligned1Chars.push(seq1[i - 1]);
      aligned2Chars.push('-');
      i -= 1;
    } else {
      aligned1Chars.push('-');
      aligned2Chars.push(seq2[j - 1]);
      j -= 1;
    }
  }

  path.push([0, 0]);

  const alignedSeq1 = aligned1Chars.reverse().join('');
  const alignedSeq2 = aligned2Chars.reverse().join('');
  const columnTypes = [];
  for (let k = 0; k < alignedSeq1.length; k++) {
    columnTypes.push(classifyColumn(alignedSeq1[k], alignedSeq2[k], scoreFn));
  }

  return { matrix, score, alignedSeq1, alignedSeq2, path, columnTypes };
}

export function needlemanWunsch(seq1, seq2, match, mismatch, gap) {
  return needlemanWunschWith(seq1, seq2, makeLinearScoreFn(match, mismatch), gap);
}

export function smithWatermanWith(seq1, seq2, scoreFn, gap) {
  const rows = seq1.length + 1;
  const cols = seq2.length + 1;
  const matrix = Array.from({ length: rows }, () => Array(cols).fill(0));

  let maxScore = 0;
  let endCell = null;

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const subScore = scoreFn(seq1[i - 1], seq2[j - 1]);
      const fromDiagonal = matrix[i - 1][j - 1] + subScore;
      const fromUp = matrix[i - 1][j] + gap;
      const fromLeft = matrix[i][j - 1] + gap;

      const value = Math.max(0, fromDiagonal, fromUp, fromLeft);
      matrix[i][j] = value;

      if (value > maxScore) {
        maxScore = value;
        endCell = [i, j];
      }
    }
  }

  if (maxScore === 0 || !endCell) {
    return {
      matrix,
      score: 0,
      alignedSeq1: '',
      alignedSeq2: '',
      path: [],
      startCell: null,
      endCell: null,
      columnTypes: [],
    };
  }

  const aligned1Chars = [];
  const aligned2Chars = [];
  const path = [];

  let [i, j] = endCell;

  while (i > 0 && j > 0 && matrix[i][j] > 0) {
    path.push([i, j]);

    const diagScore = scoreFn(seq1[i - 1], seq2[j - 1]);

    if (matrix[i][j] === matrix[i - 1][j - 1] + diagScore) {
      aligned1Chars.push(seq1[i - 1]);
      aligned2Chars.push(seq2[j - 1]);
      i -= 1;
      j -= 1;
    } else if (matrix[i][j] === matrix[i - 1][j] + gap) {
      aligned1Chars.push(seq1[i - 1]);
      aligned2Chars.push('-');
      i -= 1;
    } else {
      aligned1Chars.push('-');
      aligned2Chars.push(seq2[j - 1]);
      j -= 1;
    }
  }

  const startCell = path[path.length - 1];
  const alignedSeq1 = aligned1Chars.reverse().join('');
  const alignedSeq2 = aligned2Chars.reverse().join('');
  const columnTypes = [];
  for (let k = 0; k < alignedSeq1.length; k++) {
    columnTypes.push(classifyColumn(alignedSeq1[k], alignedSeq2[k], scoreFn));
  }

  return {
    matrix,
    score: maxScore,
    alignedSeq1,
    alignedSeq2,
    path,
    startCell,
    endCell,
    columnTypes,
  };
}

export function smithWaterman(seq1, seq2, match, mismatch, gap) {
  return smithWatermanWith(seq1, seq2, makeLinearScoreFn(match, mismatch), gap);
}

/**
 * Accepts either:
 *   explainCell(result, seq1, seq2, row, col, match, mismatch, gap, mode)
 * or with a scoring function:
 *   explainCell(result, seq1, seq2, row, col, scoreFn, gap, mode)
 */
export function explainCell(result, seq1, seq2, row, col, arg6, arg7, arg8 = 'global', arg9 = 'global') {
  let scoreFn;
  let gap;
  let mode;

  if (typeof arg6 === 'function') {
    scoreFn = arg6;
    gap = arg7;
    mode = arg8;
  } else {
    scoreFn = makeLinearScoreFn(arg6, arg7);
    gap = arg8;
    mode = arg9;
  }

  const isLocal = mode === 'local';
  const matrix = result.matrix;
  const best = matrix[row][col];

  if (row === 0 || col === 0) {
    let reason;
    if (row === 0 && col === 0) {
      reason = 'Origin cell (0, 0) starts at 0.';
    } else if (isLocal) {
      reason = `Boundary cell (${row}, ${col}) starts at 0 in local alignment.`;
    } else {
      const gapCount = Math.max(row, col);
      reason = `Boundary cell (${row}, ${col}) holds ${gapCount} leading gap(s): ${gapCount} × (${gap}) = ${best}.`;
    }

    return {
      type: 'init',
      row,
      col,
      best,
      mode: isLocal ? 'local' : 'global',
      reason,
    };
  }

  const char1 = seq1[row - 1];
  const char2 = seq2[col - 1];
  const isMatch = char1 === char2;
  const diagDelta = scoreFn(char1, char2);
  const similar = !isMatch && diagDelta > 0;

  const diagSource = matrix[row - 1][col - 1];
  const upSource = matrix[row - 1][col];
  const leftSource = matrix[row][col - 1];

  const candidates = {
    diagonal: {
      from: [row - 1, col - 1],
      sourceValue: diagSource,
      delta: diagDelta,
      value: diagSource + diagDelta,
    },
    up: {
      from: [row - 1, col],
      sourceValue: upSource,
      delta: gap,
      value: upSource + gap,
    },
    left: {
      from: [row, col - 1],
      sourceValue: leftSource,
      delta: gap,
      value: leftSource + gap,
    },
  };

  let chosen;
  if (candidates.diagonal.value === best) {
    chosen = 'diagonal';
  } else if (candidates.up.value === best) {
    chosen = 'up';
  } else if (candidates.left.value === best) {
    chosen = 'left';
  } else if (isLocal && best === 0) {
    chosen = 'zero';
  } else {
    chosen = 'diagonal';
  }

  const explanation = {
    type: 'cell',
    row,
    col,
    char1,
    char2,
    isMatch,
    identical: isMatch,
    similar,
    substitutionScore: diagDelta,
    candidates,
    best,
    chosen,
    mode: isLocal ? 'local' : 'global',
  };

  if (isLocal) {
    explanation.zero = 0;
  }

  return explanation;
}

/**
 * Accepts either:
 *   compareAlignments(seq1, seq2, match, mismatch, gap)
 * or with a scoring function:
 *   compareAlignments(seq1, seq2, scoreFn, gap)
 */
export function compareAlignments(seq1, seq2, arg3, arg4, arg5) {
  let scoreFn;
  let gap;

  if (typeof arg3 === 'function') {
    scoreFn = arg3;
    gap = arg4;
  } else {
    scoreFn = makeLinearScoreFn(arg3, arg4);
    gap = arg5;
  }

  const global = needlemanWunschWith(seq1, seq2, scoreFn, gap);
  const local = smithWatermanWith(seq1, seq2, scoreFn, gap);

  const hasLocalRegion =
    local.score > 0 && Array.isArray(local.startCell) && Array.isArray(local.endCell);

  const region = hasLocalRegion
    ? {
        seq1: { start: local.startCell[0], end: local.endCell[0] },
        seq2: { start: local.startCell[1], end: local.endCell[1] },
      }
    : null;

  const coverage = region
    ? {
        seq1: seq1.length > 0 ? (region.seq1.end - region.seq1.start + 1) / seq1.length : 0,
        seq2: seq2.length > 0 ? (region.seq2.end - region.seq2.start + 1) / seq2.length : 0,
      }
    : null;

  return {
    global,
    local,
    summary: {
      globalScore: global.score,
      localScore: local.score,
      localAtLeastGlobal: local.score >= global.score,
      region,
      coverage,
    },
  };
}
