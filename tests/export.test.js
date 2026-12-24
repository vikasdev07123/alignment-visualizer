import test from 'node:test';
import assert from 'node:assert/strict';
import { needlemanWunsch, compareAlignments } from '../alignment.js';
import {
  csvEscape,
  buildTextReport,
  buildSummaryCsv,
  buildMatrixCsv,
} from '../export.js';

test('csvEscape: handles comma, quote, line break, and formula injection', () => {
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape('line1\nline2'), '"line1\nline2"');
  assert.equal(csvEscape('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvEscape('+1+1'), "'+1+1");
  assert.equal(csvEscape('-bad'), "'-bad");
  assert.equal(csvEscape('@cmd'), "'@cmd");
  assert.equal(csvEscape(-2, { isNumeric: true }), '-2');
});

test('buildTextReport: GATTACA vs GATACA (1, -1, -2, global) contains Score: 4', () => {
  const result = needlemanWunsch('GATTACA', 'GATACA', 1, -1, -2);
  const report = buildTextReport({
    algorithm: 'global',
    seq1: 'GATTACA',
    seq2: 'GATACA',
    id1: 'seq1',
    id2: 'seq2',
    match: 1,
    mismatch: -1,
    gap: -2,
    date: '2026-12-23',
    result,
  });

  assert.ok(report.includes('Score: 4'));
  assert.ok(report.includes('GATTACA'));
  assert.ok(report.includes('GA-TACA'));
  assert.ok(report.includes('Date: 2026-12-23'));
});

test('buildSummaryCsv: produces header and right number of columns', () => {
  const result = needlemanWunsch('GATTACA', 'GATACA', 1, -1, -2);
  const csv = buildSummaryCsv({
    algorithm: 'global',
    seq1: 'GATTACA',
    seq2: 'GATACA',
    id1: 'seq1',
    id2: 'seq2',
    match: 1,
    mismatch: -1,
    gap: -2,
    result,
  });

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0].split(',').length, 20);
  assert.equal(lines[1].split(',').length, 20);
  assert.ok(lines[0].endsWith('type,substitution_matrix,similar,similarity_percent'));
});

test('buildSummaryCsv: compare mode outputs global and local rows', () => {
  const cmp = compareAlignments('TGTTACGG', 'GGTTGACTA', 3, -3, -2);
  const csv = buildSummaryCsv({
    algorithm: 'compare',
    seq1: 'TGTTACGG',
    seq2: 'GGTTGACTA',
    id1: 's1',
    id2: 's2',
    match: 3,
    mismatch: -3,
    gap: -2,
    globalResult: cmp.global,
    localResult: cmp.local,
  });

  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].startsWith('global,'));
  assert.ok(lines[2].startsWith('local,'));
});

test('buildMatrixCsv: GATTACA vs GATACA has 8 data rows and 7 data columns plus labels', () => {
  const result = needlemanWunsch('GATTACA', 'GATACA', 1, -1, -2);
  const csv = buildMatrixCsv({
    seq1: 'GATTACA',
    seq2: 'GATACA',
    matrix: result.matrix,
  });

  const lines = csv.split('\n');
  assert.equal(lines.length, 9); // 1 header + 8 data rows
  assert.equal(lines[0].split(',').length, 8); // 1 label + 7 data columns
  assert.equal(lines[1].split(',').length, 8);
  assert.equal(lines[0].split(',')[0], '');
  assert.equal(lines[0].split(',')[1], '-');
  assert.equal(lines[1].split(',')[0], '-');
});
