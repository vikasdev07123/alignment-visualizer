import test from 'node:test';
import assert from 'node:assert/strict';
import { needlemanWunsch, smithWaterman } from '../alignment.js';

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
