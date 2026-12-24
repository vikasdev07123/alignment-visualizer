import { needlemanWunsch } from './alignment.js';
import { blosum62Score } from './blosum62.js';

export function scoreManual(top, bottom, scoring = { match: 1, mismatch: -1, gap: -2 }) {
  const { match, mismatch, gap } = scoring;
  const len = Math.max(top.length, bottom.length);
  const columns = [];
  let total = 0;

  for (let i = 0; i < len; i++) {
    const a = top[i] ?? '-';
    const b = bottom[i] ?? '-';
    let pts;
    let kind;

    if (a === '-' || b === '-') {
      pts = gap;
      kind = 'gap';
    } else if (a === b) {
      pts = match;
      kind = 'match';
    } else {
      pts = mismatch;
      kind = 'mismatch';
    }

    total += pts;
    columns.push({ a, b, score: pts, kind });
  }

  return { total, columns };
}

export function gapPlacementScores(top, bottomWithoutGap, scoring = { match: 1, mismatch: -1, gap: -2 }) {
  const scores = [];
  for (let pos = 0; pos <= bottomWithoutGap.length; pos++) {
    const bottom =
      bottomWithoutGap.slice(0, pos) + '-' + bottomWithoutGap.slice(pos);
    scores.push(scoreManual(top, bottom, scoring).total);
  }
  return scores;
}

export function scoringExperiment(top, bottom, mismatch, gap, match = 1) {
  const result = needlemanWunsch(top, bottom, match, mismatch, gap);
  let gaps = 0;
  for (let i = 0; i < result.alignedSeq1.length; i++) {
    if (result.alignedSeq1[i] === '-' || result.alignedSeq2[i] === '-') {
      gaps += 1;
    }
  }
  return {
    score: result.score,
    alignedSeq1: result.alignedSeq1,
    alignedSeq2: result.alignedSeq2,
    gaps,
    matrix: result.matrix,
    path: result.path,
  };
}

export const GLOSSARY = [
  { term: 'Alignment', definition: 'Lining up two sequences so similar letters share a column.' },
  { term: 'Gap', definition: 'A dash that marks a missing letter.' },
  { term: 'Score', definition: 'The sum of the points of every column; higher is better.' },
  { term: 'Substitution matrix', definition: 'A table of scores for every pair of letters, such as BLOSUM62 for proteins.' },
  { term: 'Global alignment', definition: 'Aligns both sequences from end to end (Needleman-Wunsch).' },
  { term: 'Local alignment', definition: 'Finds only the best matching region (Smith-Waterman).' },
  { term: 'Traceback', definition: 'Walking back through the matrix from the final cell to rebuild the alignment.' },
  { term: 'Identity', definition: 'The share of columns with identical letters.' },
  { term: 'Similarity', definition: 'The share of columns that are identical or score above 0 (proteins).' },
  { term: 'Dynamic programming', definition: 'Solving a big problem by filling a table of small ones.' },
];

export function buildQuiz() {
  const q1Correct = needlemanWunsch('GAT', 'GAT', 1, -1, -2).score;
  const q2Correct = needlemanWunsch('GATTACA', 'GATACA', 1, -1, -2).score;

  const swapCandidates = [
    { label: 'I to L', a: 'I', b: 'L', score: blosum62Score('I', 'L') },
    { label: 'I to D', a: 'I', b: 'D', score: blosum62Score('I', 'D') },
    { label: 'W to G', a: 'W', b: 'G', score: blosum62Score('W', 'G') },
  ];
  const bestSwap = swapCandidates.reduce((best, item) => (item.score > best.score ? item : best));

  return [
    {
      id: 'q1',
      prompt: 'Global score of GAT vs GAT (match 1, mismatch -1, gap -2)?',
      options: [String(q1Correct - 2), String(q1Correct), String(q1Correct + 2)],
      answer: String(q1Correct),
      explanation: `Each of the 3 matching letters adds +1, so the score is ${q1Correct}.`,
      linkHref: '#learn-hand',
      linkLabel: 'Review Align by hand',
    },
    {
      id: 'q2',
      prompt: 'Global score of GATTACA vs GATACA with the same scoring?',
      options: [String(q2Correct - 2), String(q2Correct), String(q2Correct + 1)],
      answer: String(q2Correct),
      explanation: `Six matches (+6) and one gap (-2) give a score of ${q2Correct}.`,
      linkHref: '#learn-hand',
      linkLabel: 'Try placing the gap',
    },
    {
      id: 'q3',
      prompt: 'In Smith-Waterman, what is the lowest value a cell can have?',
      options: ['-2', '0', '1'],
      answer: '0',
      explanation: 'Local alignment floors every cell at 0 so poor stretches reset.',
      linkHref: '#learn-matrix',
      linkLabel: 'Watch the matrix fill',
    },
    {
      id: 'q4',
      prompt: 'Which cell holds the final score of a global alignment?',
      options: ['top-left', 'highest cell', 'bottom-right'],
      answer: 'bottom-right',
      explanation: 'Needleman-Wunsch aligns both sequences end to end, finishing at the bottom-right corner.',
      linkHref: '#learn-matrix',
      linkLabel: 'Watch the matrix fill',
    },
    {
      id: 'q5',
      prompt: 'Which swap scores higher in BLOSUM62?',
      options: swapCandidates.map((s) => s.label),
      answer: bestSwap.label,
      explanation: `${bestSwap.label} scores +${bestSwap.score} in BLOSUM62 because both are similar hydrophobic residues.`,
      linkHref: '#learn-swaps',
      linkLabel: 'Explore substitution scores',
    },
  ];
}
