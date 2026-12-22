import test from 'node:test';
import assert from 'node:assert/strict';
import { needlemanWunsch, smithWaterman, explainCell } from '../alignment.js';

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
