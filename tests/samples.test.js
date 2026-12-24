import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLES } from '../samples.js';
import {
  needlemanWunsch,
  smithWaterman,
  needlemanWunschWith,
  smithWatermanWith,
  compareAlignments,
} from '../alignment.js';
import { blosum62Score } from '../blosum62.js';

const VALID_NUC = /^[ACGTU]+$/;
const VALID_PROT = /^[ACDEFGHIKLMNPQRSTVWYX]+$/;

test('samples: all samples have valid letters, kind consistency, and numeric scoring', () => {
  assert.equal(SAMPLES.length, 14);

  for (const sample of SAMPLES) {
    assert.ok(sample.id && sample.title && sample.description);
    assert.ok(
      sample.algorithm === 'global' ||
        sample.algorithm === 'local' ||
        sample.algorithm === 'both'
    );
    assert.ok(sample.kind === 'DNA' || sample.kind === 'RNA' || sample.kind === 'protein');
    assert.equal(typeof sample.gap, 'number');

    if (sample.kind === 'protein') {
      assert.match(sample.seq1, VALID_PROT, `${sample.id} seq1 invalid protein`);
      assert.match(sample.seq2, VALID_PROT, `${sample.id} seq2 invalid protein`);
      assert.equal(sample.matrix, 'BLOSUM62');
    } else {
      assert.match(sample.seq1, VALID_NUC, `${sample.id} seq1 invalid nucleotide`);
      assert.match(sample.seq2, VALID_NUC, `${sample.id} seq2 invalid nucleotide`);
      assert.equal(typeof sample.match, 'number');
      assert.equal(typeof sample.mismatch, 'number');

      const combined = sample.seq1 + sample.seq2;
      if (sample.kind === 'RNA') {
        assert.ok(combined.includes('U'), `${sample.id} RNA sample must contain U`);
        assert.ok(!combined.includes('T'), `${sample.id} RNA sample must not contain T`);
      } else {
        assert.ok(combined.includes('T'), `${sample.id} DNA sample must contain T`);
        assert.ok(!combined.includes('U'), `${sample.id} DNA sample must not contain U`);
      }
    }
  }
});

test('samples: every sample runs through its algorithm and local samples score > 0', () => {
  for (const sample of SAMPLES) {
    if (sample.kind === 'protein') {
      if (sample.algorithm === 'both') {
        const cmp = compareAlignments(sample.seq1, sample.seq2, blosum62Score, sample.gap);
        assert.equal(typeof cmp.summary.globalScore, 'number');
        assert.equal(typeof cmp.summary.localScore, 'number');
      } else if (sample.algorithm === 'local') {
        const r = smithWatermanWith(sample.seq1, sample.seq2, blosum62Score, sample.gap);
        assert.ok(r.score > 0);
      } else {
        const r = needlemanWunschWith(sample.seq1, sample.seq2, blosum62Score, sample.gap);
        assert.equal(typeof r.score, 'number');
      }
    } else if (sample.algorithm === 'both') {
      const cmp = compareAlignments(
        sample.seq1,
        sample.seq2,
        sample.match,
        sample.mismatch,
        sample.gap
      );
      assert.equal(typeof cmp.summary.globalScore, 'number');
      assert.equal(typeof cmp.summary.localScore, 'number');
    } else if (sample.algorithm === 'local') {
      const result = smithWaterman(
        sample.seq1,
        sample.seq2,
        sample.match,
        sample.mismatch,
        sample.gap
      );
      assert.ok(result.score > 0, `${sample.id} local sample should score > 0`);
    } else {
      const result = needlemanWunsch(
        sample.seq1,
        sample.seq2,
        sample.match,
        sample.mismatch,
        sample.gap
      );
      assert.equal(typeof result.score, 'number');
    }
  }
});
