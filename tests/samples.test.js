import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLES } from '../samples.js';
import { needlemanWunsch, smithWaterman, compareAlignments } from '../alignment.js';

const VALID_LETTERS = /^[ACGTU]+$/;

test('samples: all samples have valid letters, kind consistency, and numeric scoring', () => {
  assert.equal(SAMPLES.length, 9);

  for (const sample of SAMPLES) {
    assert.ok(sample.id && sample.title && sample.description);
    assert.match(sample.seq1, VALID_LETTERS, `${sample.id} seq1 invalid`);
    assert.match(sample.seq2, VALID_LETTERS, `${sample.id} seq2 invalid`);

    assert.equal(typeof sample.match, 'number');
    assert.equal(typeof sample.mismatch, 'number');
    assert.equal(typeof sample.gap, 'number');
    assert.ok(
      sample.algorithm === 'global' ||
        sample.algorithm === 'local' ||
        sample.algorithm === 'both'
    );
    assert.ok(sample.kind === 'DNA' || sample.kind === 'RNA');

    const combined = sample.seq1 + sample.seq2;
    if (sample.kind === 'RNA') {
      assert.ok(combined.includes('U'), `${sample.id} RNA sample must contain U`);
      assert.ok(!combined.includes('T'), `${sample.id} RNA sample must not contain T`);
    } else {
      assert.ok(combined.includes('T'), `${sample.id} DNA sample must contain T`);
      assert.ok(!combined.includes('U'), `${sample.id} DNA sample must not contain U`);
    }
  }
});

test('samples: every sample runs through its algorithm and local samples score > 0', () => {
  for (const sample of SAMPLES) {
    if (sample.algorithm === 'both') {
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
