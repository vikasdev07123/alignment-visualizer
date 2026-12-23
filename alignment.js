export function needlemanWunsch(seq1, seq2, match, mismatch, gap) {
  // 1. Determine matrix dimensions (+1 row and +1 column for the leading gap row/column).
  const rows = seq1.length + 1;
  const cols = seq2.length + 1;

  // 2. Create a 2D array filled with 0s of size (seq1.length + 1) by (seq2.length + 1).
  const matrix = Array.from({ length: rows }, () => Array(cols).fill(0));

  // 3. Fill the first column with cumulative gap penalties: 0, gap, 2*gap, 3*gap...
  for (let i = 1; i < rows; i++) {
    matrix[i][0] = i * gap;
  }

  // 4. Fill the first row with cumulative gap penalties: 0, gap, 2*gap, 3*gap...
  for (let j = 1; j < cols; j++) {
    matrix[0][j] = j * gap;
  }

  // 5. Fill every remaining cell with the best of three moves: diagonal, up, or left.
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const diagonalScore = seq1[i - 1] === seq2[j - 1] ? match : mismatch;
      const fromDiagonal = matrix[i - 1][j - 1] + diagonalScore;
      const fromUp = matrix[i - 1][j] + gap;
      const fromLeft = matrix[i][j - 1] + gap;

      matrix[i][j] = Math.max(fromDiagonal, fromUp, fromLeft);
    }
  }

  // 6. The final global alignment score is in the bottom-right cell.
  const score = matrix[rows - 1][cols - 1];

  // 7. Traceback: start at the bottom-right cell and walk back to (0, 0).
  const aligned1Chars = [];
  const aligned2Chars = [];
  const path = [];

  let i = seq1.length;
  let j = seq2.length;

  while (i > 0 || j > 0) {
    // Record the cell we are currently visiting on the path.
    path.push([i, j]);

    const diagScore =
      i > 0 && j > 0 ? (seq1[i - 1] === seq2[j - 1] ? match : mismatch) : null;

    if (
      i > 0 &&
      j > 0 &&
      matrix[i][j] === matrix[i - 1][j - 1] + diagScore
    ) {
      // Diagonal move: align seq1[i - 1] with seq2[j - 1] (match or mismatch).
      aligned1Chars.push(seq1[i - 1]);
      aligned2Chars.push(seq2[j - 1]);
      i -= 1;
      j -= 1;
    } else if (i > 0 && matrix[i][j] === matrix[i - 1][j] + gap) {
      // Up move: consume a letter from seq1 and place a gap ("-") in seq2.
      aligned1Chars.push(seq1[i - 1]);
      aligned2Chars.push('-');
      i -= 1;
    } else {
      // Left move: place a gap ("-") in seq1 and consume a letter from seq2.
      aligned1Chars.push('-');
      aligned2Chars.push(seq2[j - 1]);
      j -= 1;
    }
  }

  // Include the top-left origin cell at the end of the traceback path.
  path.push([0, 0]);

  // Reverse the collected characters because we built them from end to start.
  const alignedSeq1 = aligned1Chars.reverse().join('');
  const alignedSeq2 = aligned2Chars.reverse().join('');

  return { matrix, score, alignedSeq1, alignedSeq2, path };
}

export function smithWaterman(seq1, seq2, match, mismatch, gap) {
  // 1. Determine matrix dimensions (+1 row and +1 column for the leading 0 row/column).
  const rows = seq1.length + 1;
  const cols = seq2.length + 1;

  // 2. Create a 2D array filled with 0s (first row and first column stay 0).
  const matrix = Array.from({ length: rows }, () => Array(cols).fill(0));

  // Track the highest score and the first cell (row by row) that achieves it.
  let maxScore = 0;
  let endCell = null;

  // 3. Fill every inner cell with max(0, diagonal, up, left).
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const diagonalScore = seq1[i - 1] === seq2[j - 1] ? match : mismatch;
      const fromDiagonal = matrix[i - 1][j - 1] + diagonalScore;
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

  // 4. If no positive local similarity exists, return an empty alignment with score 0.
  if (maxScore === 0 || !endCell) {
    return {
      matrix,
      score: 0,
      alignedSeq1: '',
      alignedSeq2: '',
      path: [],
      startCell: null,
      endCell: null,
    };
  }

  // 5. Traceback: start at endCell and stop as soon as the cell value reaches 0.
  const aligned1Chars = [];
  const aligned2Chars = [];
  const path = [];

  let [i, j] = endCell;

  while (i > 0 && j > 0 && matrix[i][j] > 0) {
    path.push([i, j]);

    const diagScore = seq1[i - 1] === seq2[j - 1] ? match : mismatch;

    if (matrix[i][j] === matrix[i - 1][j - 1] + diagScore) {
      // Diagonal move: align seq1[i - 1] with seq2[j - 1] (match or mismatch).
      aligned1Chars.push(seq1[i - 1]);
      aligned2Chars.push(seq2[j - 1]);
      i -= 1;
      j -= 1;
    } else if (matrix[i][j] === matrix[i - 1][j] + gap) {
      // Up move: consume a letter from seq1 and place a gap ("-") in seq2.
      aligned1Chars.push(seq1[i - 1]);
      aligned2Chars.push('-');
      i -= 1;
    } else {
      // Left move: place a gap ("-") in seq1 and consume a letter from seq2.
      aligned1Chars.push('-');
      aligned2Chars.push(seq2[j - 1]);
      j -= 1;
    }
  }

  // startCell is the last positive-scoring cell visited before hitting 0.
  const startCell = path[path.length - 1];

  // Reverse the collected characters because we built them from end to start.
  const alignedSeq1 = aligned1Chars.reverse().join('');
  const alignedSeq2 = aligned2Chars.reverse().join('');

  return {
    matrix,
    score: maxScore,
    alignedSeq1,
    alignedSeq2,
    path,
    startCell,
    endCell,
  };
}

export function explainCell(result, seq1, seq2, row, col, match, mismatch, gap, mode = 'global') {
  const isLocal = mode === 'local';
  const matrix = result.matrix;
  const best = matrix[row][col];

  // Initialization cells on row 0 or column 0 have no diagonal/up/left three-way choice.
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
  const diagDelta = isMatch ? match : mismatch;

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

  // Same tie-breaking priority as traceback: diagonal, then up, then left; "zero" only if 0 wins in local mode.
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

export function compareAlignments(seq1, seq2, match, mismatch, gap) {
  const global = needlemanWunsch(seq1, seq2, match, mismatch, gap);
  const local = smithWaterman(seq1, seq2, match, mismatch, gap);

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
