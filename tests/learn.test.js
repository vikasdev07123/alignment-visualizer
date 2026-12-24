import test from 'node:test';
import assert from 'node:assert/strict';
import { needlemanWunsch } from '../alignment.js';
import { blosum62Score } from '../blosum62.js';
import {
  scoreManual,
  gapPlacementScores,
  scoringExperiment,
  GLOSSARY,
  buildQuiz,
} from '../learn.js';

test('gapPlacementScores: GATTACA vs GATACA matches expected array and NW best score', () => {
  const scoring = { match: 1, mismatch: -1, gap: -2 };
  const scores = gapPlacementScores('GATTACA', 'GATACA', scoring);
  assert.deepEqual(scores, [0, 2, 4, 4, 2, 0, -2]);
  assert.equal(Math.max(...scores), needlemanWunsch('GATTACA', 'GATACA', 1, -1, -2).score);
});

test('scoreManual: position 3 returns 4 and position 0 returns 0', () => {
  const scoring = { match: 1, mismatch: -1, gap: -2 };
  assert.equal(scoreManual('GATTACA', 'GAT-ACA', scoring).total, 4);
  assert.equal(scoreManual('GATTACA', '-GATACA', scoring).total, 0);
});

test('scoringExperiment: ATGCATGC vs ATGGCATC gap sweep', () => {
  const g1 = scoringExperiment('ATGCATGC', 'ATGGCATC', -1, -1, 1);
  assert.equal(g1.score, 5);
  assert.equal(g1.gaps, 2);

  const g2 = scoringExperiment('ATGCATGC', 'ATGGCATC', -1, -2, 1);
  assert.equal(g2.score, 3);
  assert.equal(g2.gaps, 2);

  const g3 = scoringExperiment('ATGCATGC', 'ATGGCATC', -1, -3, 1);
  assert.equal(g3.score, 1);
  assert.equal(g3.gaps, 2);

  const g4 = scoringExperiment('ATGCATGC', 'ATGGCATC', -1, -4, 1);
  assert.equal(g4.score, 0);
  assert.equal(g4.gaps, 0);
});

test('BLOSUM62 spot lookups used by Section 4', () => {
  assert.equal(blosum62Score('I', 'L'), 2);
  assert.equal(blosum62Score('I', 'D'), -3);
  assert.equal(blosum62Score('W', 'W'), 11);
});

test('GLOSSARY: 10 terms with definitions under 140 chars', () => {
  assert.equal(GLOSSARY.length, 10);
  for (const item of GLOSSARY) {
    assert.ok(item.term && item.definition);
    assert.ok(
      item.definition.length < 140,
      `${item.term} definition too long (${item.definition.length})`
    );
  }
});

test('buildQuiz: 5 questions, unique options, computed answers', () => {
  const quiz = buildQuiz();
  assert.equal(quiz.length, 5);

  for (const q of quiz) {
    assert.equal(new Set(q.options).size, q.options.length, `${q.id} has duplicate options`);
    assert.equal(q.options.filter((o) => o === q.answer).length, 1, `${q.id} must have 1 correct option`);
  }

  assert.equal(quiz[0].answer, '3');
  assert.equal(quiz[1].answer, '4');
  assert.equal(quiz[4].answer, 'I to L');
});
