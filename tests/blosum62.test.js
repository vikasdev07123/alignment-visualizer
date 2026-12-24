import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOSUM62, BLOSUM62_ORDER, blosum62Score } from '../blosum62.js';
import {
  needlemanWunschWith,
  smithWatermanWith,
  explainCell,
  compareAlignments,
} from '../alignment.js';

test('BLOSUM62: symmetric for all 20 standard amino acids', () => {
  for (const a of BLOSUM62_ORDER) {
    for (const b of BLOSUM62_ORDER) {
      assert.equal(BLOSUM62[a][b], BLOSUM62[b][a], `${a}-${b} not symmetric`);
    }
  }
});

test('BLOSUM62: diagonal and spot values match specification exactly', () => {
  const diag = {
    A: 4, R: 5, N: 6, D: 6, C: 9, Q: 5, E: 5, G: 6, H: 8, I: 4,
    L: 4, K: 5, M: 5, F: 6, P: 7, S: 4, T: 5, W: 11, Y: 7, V: 4,
  };
  for (const [aa, expected] of Object.entries(diag)) {
    assert.equal(blosum62Score(aa, aa), expected, `${aa}-${aa}`);
  }

  assert.equal(blosum62Score('W', 'W'), 11);
  assert.equal(blosum62Score('C', 'C'), 9);
  assert.equal(blosum62Score('I', 'L'), 2);
  assert.equal(blosum62Score('I', 'V'), 3);
  assert.equal(blosum62Score('D', 'E'), 2);
  assert.equal(blosum62Score('K', 'R'), 2);
  assert.equal(blosum62Score('F', 'Y'), 3);
  assert.equal(blosum62Score('W', 'F'), 1);
  assert.equal(blosum62Score('L', 'D'), -4);
  assert.equal(blosum62Score('P', 'F'), -4);
  assert.equal(blosum62Score('W', 'G'), -2);
  assert.equal(blosum62Score('X', 'X'), -1);
  assert.equal(blosum62Score('i', 'l'), 2); // case-insensitive
  assert.equal(blosum62Score('B', 'A'), undefined);
});

test('BLOSUM62 alignments with gap -4', () => {
  const r1 = needlemanWunschWith('MKTAYIAKQR', 'MKTAYLAKQR', blosum62Score, -4);
  assert.equal(r1.score, 47);

  const r2 = needlemanWunschWith('MKTAYIAKQR', 'MKTAYDAKQR', blosum62Score, -4);
  assert.equal(r2.score, 42);

  const r3 = needlemanWunschWith('MKTAYIAKQR', 'MKTAYAKQR', blosum62Score, -4);
  assert.equal(r3.score, 41);
  assert.equal(r3.alignedSeq2, 'MKTAY-AKQR');

  assert.equal(needlemanWunschWith('AAAA', 'AAAA', blosum62Score, -4).score, 16);
  assert.equal(needlemanWunschWith('WWW', 'WWW', blosum62Score, -4).score, 33);

  const textbook = compareAlignments('HEAGAWGHEE', 'PAWHEAE', blosum62Score, -4);
  assert.equal(textbook.global.score, 12);
  assert.equal(textbook.local.score, 25);

  const tag = compareAlignments('GSMKTAYIAKQRQISFVK', 'MKTAYIAKQRQ', blosum62Score, -4);
  assert.equal(tag.global.score, 26);
  assert.equal(tag.local.score, 54);
});

test('explainCell with BLOSUM62 for MKTAYIAKQR vs MKTAYLAKQR cell (6,6)', () => {
  const r = needlemanWunschWith('MKTAYIAKQR', 'MKTAYLAKQR', blosum62Score, -4);
  const info = explainCell(r, 'MKTAYIAKQR', 'MKTAYLAKQR', 6, 6, blosum62Score, -4, 'global');
  assert.equal(info.chosen, 'diagonal');
  assert.equal(info.substitutionScore, 2);
  assert.equal(info.similar, true);
  assert.equal(info.identical, false);
  assert.equal(info.best, 28);
});
