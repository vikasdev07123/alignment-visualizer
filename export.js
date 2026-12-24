export function csvEscape(value, { isNumeric = false } = {}) {
  let str = value === null || value === undefined ? '' : String(value);

  // Protect spreadsheet users against formula injection on TEXT fields (never numeric fields).
  if (!isNumeric && typeof value !== 'number' && /^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

function formatStats(alignedSeq1, alignedSeq2, columnTypes = null) {
  let matches = 0;
  let similar = 0;
  let mismatches = 0;
  let gaps = 0;
  const length = alignedSeq1.length;

  for (let i = 0; i < length; i++) {
    const c1 = alignedSeq1[i];
    const c2 = alignedSeq2[i];
    if (c1 === '-' || c2 === '-') {
      gaps += 1;
    } else if (c1 === c2) {
      matches += 1;
    } else if (columnTypes && columnTypes[i] === 'similar') {
      similar += 1;
    } else {
      mismatches += 1;
    }
  }

  const identity = length > 0 ? ((matches / length) * 100).toFixed(1) : '0.0';
  const similarity = length > 0 ? (((matches + similar) / length) * 100).toFixed(1) : '0.0';
  return { matches, similar, mismatches, gaps, length, identity, similarity };
}

function formatAlignmentBlocks(alignedSeq1, alignedSeq2, startPos1 = 1, startPos2 = 1, columnTypes = null) {
  if (!alignedSeq1.length) {
    return '  (no aligned region)';
  }

  const BLOCK_SIZE = 60;
  const lines = [];
  let pos1 = startPos1;
  let pos2 = startPos2;

  for (let start = 0; start < alignedSeq1.length; start += BLOCK_SIZE) {
    const s1 = alignedSeq1.slice(start, start + BLOCK_SIZE);
    const s2 = alignedSeq2.slice(start, start + BLOCK_SIZE);
    let m = '';
    for (let i = 0; i < s1.length; i++) {
      const idx = start + i;
      if (s1[i] !== '-' && s1[i] === s2[i]) {
        m += '|';
      } else if (columnTypes && columnTypes[idx] === 'similar') {
        m += ':';
      } else {
        m += ' ';
      }
    }

    const p1Label = String(pos1).padStart(5, ' ');
    const p2Label = String(pos2).padStart(5, ' ');
    lines.push(`${p1Label}  ${s1}`);
    lines.push(`       ${m}`);
    lines.push(`${p2Label}  ${s2}`);
    lines.push('');

    for (const ch of s1) {
      if (ch !== '-') pos1 += 1;
    }
    for (const ch of s2) {
      if (ch !== '-') pos2 += 1;
    }
  }

  return lines.join('\n').trimEnd();
}

function buildSingleReportSection(label, result, seq1, seq2, isLocal, isProtein = false) {
  const stats = formatStats(result.alignedSeq1, result.alignedSeq2, result.columnTypes);
  const startPos1 = isLocal && result.startCell ? result.startCell[0] : 1;
  const startPos2 = isLocal && result.startCell ? result.startCell[1] : 1;

  const lines = [
    `--- ${label} ---`,
    `Score: ${result.score}`,
    `Identity: ${stats.identity}%`,
  ];

  if (isProtein) {
    lines.push(`Similarity: ${stats.similarity}%`);
  }

  lines.push(`Alignment length: ${stats.length}`);
  lines.push(`Matches: ${stats.matches}`);
  if (isProtein) {
    lines.push(`Similar: ${stats.similar}`);
  }
  lines.push(`Mismatches: ${stats.mismatches}`);
  lines.push(`Gaps: ${stats.gaps}`);

  if (isLocal && result.startCell && result.endCell) {
    lines.push(
      `Aligned positions: Sequence 1 ${result.startCell[0]}-${result.endCell[0]}, Sequence 2 ${result.startCell[1]}-${result.endCell[1]}`
    );
  }

  lines.push('');
  lines.push(
    formatAlignmentBlocks(
      result.alignedSeq1,
      result.alignedSeq2,
      startPos1,
      startPos2,
      result.columnTypes
    )
  );
  return lines.join('\n');
}

export function buildTextReport(data) {
  const {
    algorithm,
    seq1,
    seq2,
    id1 = 'sequence_1',
    id2 = 'sequence_2',
    match,
    mismatch,
    gap,
    kind = 'DNA',
    substitutionMatrix = null,
    date = new Date().toISOString().slice(0, 10),
    result,
    globalResult,
    localResult,
  } = data;

  const isProtein = kind === 'protein';
  const scoringLine = isProtein
    ? `Scoring: matrix=${substitutionMatrix || 'BLOSUM62'}, gap=${gap}`
    : `Scoring: match=${match}, mismatch=${mismatch}, gap=${gap}`;

  const header = [
    'Alignment Visualizer Report',
    `Date: ${date}`,
    `Type: ${kind}`,
    `Algorithm: ${algorithm}`,
    scoringLine,
    `Sequence 1: ${id1} (${seq1.length} letters)`,
    `Sequence 2: ${id2} (${seq2.length} letters)`,
    '',
  ];

  if (algorithm === 'compare' && globalResult && localResult) {
    header.push(buildSingleReportSection('Global (Needleman-Wunsch)', globalResult, seq1, seq2, false, isProtein));
    header.push('');
    header.push(buildSingleReportSection('Local (Smith-Waterman)', localResult, seq1, seq2, true, isProtein));
  } else {
    const isLocal = algorithm === 'local';
    const label = isLocal ? 'Local (Smith-Waterman)' : 'Global (Needleman-Wunsch)';
    header.push(buildSingleReportSection(label, result, seq1, seq2, isLocal, isProtein));
  }

  return `${header.join('\n')}\n`;
}

const SUMMARY_HEADER = [
  'algorithm',
  'id1',
  'id2',
  'length1',
  'length2',
  'match',
  'mismatch',
  'gap',
  'score',
  'identity_percent',
  'alignment_length',
  'matches',
  'mismatches',
  'gaps',
  'aligned_seq1',
  'aligned_seq2',
  'type',
  'substitution_matrix',
  'similar',
  'similarity_percent',
];

function buildSummaryRow(algoName, data, result) {
  const isProtein = data.kind === 'protein';
  const stats = formatStats(result.alignedSeq1, result.alignedSeq2, result.columnTypes);
  const cells = [
    csvEscape(algoName),
    csvEscape(data.id1 || 'sequence_1'),
    csvEscape(data.id2 || 'sequence_2'),
    csvEscape(data.seq1.length, { isNumeric: true }),
    csvEscape(data.seq2.length, { isNumeric: true }),
    csvEscape(isProtein ? '' : data.match, { isNumeric: !isProtein }),
    csvEscape(isProtein ? '' : data.mismatch, { isNumeric: !isProtein }),
    csvEscape(data.gap, { isNumeric: true }),
    csvEscape(result.score, { isNumeric: true }),
    csvEscape(Number(stats.identity), { isNumeric: true }),
    csvEscape(stats.length, { isNumeric: true }),
    csvEscape(stats.matches, { isNumeric: true }),
    csvEscape(stats.mismatches, { isNumeric: true }),
    csvEscape(stats.gaps, { isNumeric: true }),
    csvEscape(result.alignedSeq1),
    csvEscape(result.alignedSeq2),
    csvEscape(data.kind || ''),
    csvEscape(isProtein ? data.substitutionMatrix || 'BLOSUM62' : ''),
    csvEscape(isProtein ? stats.similar : '', { isNumeric: isProtein }),
    csvEscape(isProtein ? Number(stats.similarity) : '', { isNumeric: isProtein }),
  ];
  return cells.join(',');
}

export function buildSummaryCsv(data) {
  const rows = [SUMMARY_HEADER.join(',')];

  if (data.algorithm === 'compare' && data.globalResult && data.localResult) {
    rows.push(buildSummaryRow('global', data, data.globalResult));
    rows.push(buildSummaryRow('local', data, data.localResult));
  } else {
    rows.push(buildSummaryRow(data.algorithm, data, data.result));
  }

  return rows.join('\n');
}

export function buildMatrixCsv(data) {
  const { seq1, seq2, matrix } = data;
  const header = ['', '-', ...[...seq2].map((ch) => csvEscape(ch))];
  const rows = [header.join(',')];

  for (let i = 0; i < matrix.length; i++) {
    const rowLabel = i === 0 ? '-' : csvEscape(seq1[i - 1]);
    const rowCells = [
      rowLabel,
      ...matrix[i].map((val) => csvEscape(val, { isNumeric: true })),
    ];
    rows.push(rowCells.join(','));
  }

  return rows.join('\n');
}
