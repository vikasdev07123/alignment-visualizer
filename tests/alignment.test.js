import test from 'node:test';
import assert from 'node:assert/strict';
import { needlemanWunsch, smithWaterman, explainCell, compareAlignments } from '../alignment.js';
import { blosum62Score } from '../blosum62.js';
import { SAMPLES } from '../samples.js';

test('needlemanWunsch: GATTACA vs GATACA (1, -1, -2) returns score 4', () => {
  const result = needlemanWunsch('GATTACA', 'GATACA', 1, -1, -2);
  assert.equal(result.score, 4);
});

test('needlemanWunsch: A vs T (1, -1, -2) returns expected matrix and score -1', () => {
  const result = needlemanWunsch('A', 'T', 1, -1, -2);
  assert.deepEqual(result.matrix, [
    [0, -2],
    [-2, -1],
  ]);
  assert.equal(result.score, -1);
});

test('needlemanWunsch: GAT vs GAT (1, -1, -2) returns score 3', () => {
  const result = needlemanWunsch('GAT', 'GAT', 1, -1, -2);
  assert.equal(result.score, 3);
});

test('smithWaterman: TGTTACGG vs GGTTGACTA (3, -3, -2) returns score 13 and GTT-AC / GTTGAC', () => {
  const result = smithWaterman('TGTTACGG', 'GGTTGACTA', 3, -3, -2);
  assert.equal(result.score, 13);
  assert.equal(result.alignedSeq1, 'GTT-AC');
  assert.equal(result.alignedSeq2, 'GTTGAC');
  assert.ok(result.startCell);
  assert.ok(result.endCell);
  assert.equal(result.matrix[result.endCell[0]][result.endCell[1]], 13);
});

test('smithWaterman: GAT vs GAT (1, -1, -2) returns score 3 and GAT / GAT', () => {
  const result = smithWaterman('GAT', 'GAT', 1, -1, -2);
  assert.equal(result.score, 3);
  assert.equal(result.alignedSeq1, 'GAT');
  assert.equal(result.alignedSeq2, 'GAT');
});

test('smithWaterman: AAAA vs TTTT (1, -1, -2) returns score 0 and empty alignment', () => {
  const result = smithWaterman('AAAA', 'TTTT', 1, -1, -2);
  assert.equal(result.score, 0);
  assert.equal(result.alignedSeq1, '');
  assert.equal(result.alignedSeq2, '');
  assert.deepEqual(result.path, []);
  assert.equal(result.startCell, null);
  assert.equal(result.endCell, null);
});

test('explainCell: needlemanWunsch GATTACA vs GCATGCT (1, -1, -2) cell (1,1)', () => {
  const result = needlemanWunsch('GATTACA', 'GCATGCT', 1, -1, -2);
  const info = explainCell(result, 'GATTACA', 'GCATGCT', 1, 1, 1, -1, -2, 'global');
  assert.equal(info.type, 'cell');
  assert.equal(info.char1, 'G');
  assert.equal(info.char2, 'G');
  assert.equal(info.isMatch, true);
  assert.equal(info.best, 1);
  assert.equal(info.chosen, 'diagonal');
});

test('explainCell: needlemanWunsch GATTACA vs GCATGCT (1, -1, -2) cell (1,2)', () => {
  const result = needlemanWunsch('GATTACA', 'GCATGCT', 1, -1, -2);
  const info = explainCell(result, 'GATTACA', 'GCATGCT', 1, 2, 1, -1, -2, 'global');
  assert.equal(info.type, 'cell');
  assert.equal(info.best, -1);
  assert.equal(info.chosen, 'left');
  assert.equal(info.candidates.diagonal.value, -3);
  assert.equal(info.candidates.up.value, -6);
  assert.equal(info.candidates.left.value, -1);
});

test('explainCell: smithWaterman GATTACA vs GCATGCT (1, -1, -2) cell (1,2)', () => {
  const result = smithWaterman('GATTACA', 'GCATGCT', 1, -1, -2);
  const info = explainCell(result, 'GATTACA', 'GCATGCT', 1, 2, 1, -1, -2, 'local');
  assert.equal(info.type, 'cell');
  assert.equal(info.best, 0);
  assert.equal(info.chosen, 'zero');
  assert.equal(info.zero, 0);
  assert.equal(info.candidates.diagonal.value, -1);
  assert.equal(info.candidates.up.value, -2);
  assert.equal(info.candidates.left.value, -1);
});

test('explainCell: row 0 or col 0 returns initialization explanation', () => {
  const nw = needlemanWunsch('GAT', 'GAT', 1, -1, -2);
  const initCell = explainCell(nw, 'GAT', 'GAT', 0, 2, 1, -1, -2, 'global');
  assert.equal(initCell.type, 'init');
  assert.equal(initCell.best, -4);
  assert.match(initCell.reason, /gap/i);
});

test('compareAlignments: TGTTACGG vs GGTTGACTA (3, -3, -2)', () => {
  const cmp = compareAlignments('TGTTACGG', 'GGTTGACTA', 3, -3, -2);
  assert.equal(cmp.summary.globalScore, 4);
  assert.equal(cmp.summary.localScore, 13);
  assert.equal(cmp.summary.localAtLeastGlobal, true);
  assert.deepEqual(cmp.summary.region, {
    seq1: { start: 2, end: 6 },
    seq2: { start: 2, end: 7 },
  });
  assert.equal(cmp.summary.coverage.seq1, 5 / 8);
  assert.equal(cmp.summary.coverage.seq2, 6 / 9);
});

test('compareAlignments: GCGTATAAAGCG vs TATAAA (1, -1, -2)', () => {
  const cmp = compareAlignments('GCGTATAAAGCG', 'TATAAA', 1, -1, -2);
  assert.equal(cmp.summary.globalScore, -6);
  assert.equal(cmp.summary.localScore, 6);
  assert.equal(cmp.summary.localAtLeastGlobal, true);
  assert.deepEqual(cmp.summary.region, {
    seq1: { start: 4, end: 9 },
    seq2: { start: 1, end: 6 },
  });
});

test('compareAlignments: AAAA vs TTTT (1, -1, -2) gives no local region', () => {
  const cmp = compareAlignments('AAAA', 'TTTT', 1, -1, -2);
  assert.equal(cmp.summary.globalScore, -4);
  assert.equal(cmp.summary.localScore, 0);
  assert.equal(cmp.summary.localAtLeastGlobal, true);
  assert.equal(cmp.summary.region, null);
  assert.equal(cmp.summary.coverage, null);
});

test('compareAlignments: GATTACA vs GATACA (1, -1, -2) equal scores', () => {
  const cmp = compareAlignments('GATTACA', 'GATACA', 1, -1, -2);
  assert.equal(cmp.summary.globalScore, 4);
  assert.equal(cmp.summary.localScore, 4);
  assert.equal(cmp.summary.localAtLeastGlobal, true);
});

test('compareAlignments: localScore >= globalScore for all global/local samples', () => {
  for (const sample of SAMPLES) {
    if (sample.algorithm === 'global' || sample.algorithm === 'local') {
      const cmp =
        sample.kind === 'protein'
          ? compareAlignments(sample.seq1, sample.seq2, blosum62Score, sample.gap)
          : compareAlignments(
              sample.seq1,
              sample.seq2,
              sample.match,
              sample.mismatch,
              sample.gap
            );
      assert.equal(cmp.summary.localAtLeastGlobal, true, `${sample.id} violated local >= global`);
    }
  }
});
