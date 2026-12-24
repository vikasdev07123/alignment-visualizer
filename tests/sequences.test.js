import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LENGTH,
  parseFasta,
  detectType,
  validateForAlignment,
  convertToDna,
  convertToRna,
} from '../sequences.js';

test('parseFasta: parses two records with descriptions', () => {
  const input = `>seq1 First sequence\nGATTACA\nACGT\n\n>seq2 Second one\nGCATGCT\n`;
  const records = parseFasta(input);
  assert.equal(records.length, 2);
  assert.deepEqual(records[0], {
    id: 'seq1',
    description: 'First sequence',
    sequence: 'GATTACAACGT',
  });
  assert.deepEqual(records[1], {
    id: 'seq2',
    description: 'Second one',
    sequence: 'GCATGCT',
  });
});

test('parseFasta: handles Windows line endings, spaces, and lowercase', () => {
  const input = '>id1 desc here\r\n  gat taca \r\n ac gt \r\n';
  const records = parseFasta(input);
  assert.equal(records.length, 1);
  assert.deepEqual(records[0], {
    id: 'id1',
    description: 'desc here',
    sequence: 'GATTACAACGT',
  });
});

test('parseFasta: text with no header becomes one record with id "sequence"', () => {
  const records = parseFasta('gatt aca\nct');
  assert.deepEqual(records, [
    { id: 'sequence', description: '', sequence: 'GATTACACT' },
  ]);
});

test('parseFasta: empty input returns empty array', () => {
  assert.deepEqual(parseFasta(''), []);
  assert.deepEqual(parseFasta('   \n\r\n  '), []);
});

test('parseFasta: header only returns record with empty sequence', () => {
  const records = parseFasta('>emptySeq No bases yet\n');
  assert.deepEqual(records, [
    { id: 'emptySeq', description: 'No bases yet', sequence: '' },
  ]);
});

test('detectType: returns all five outcomes accurately', () => {
  assert.equal(detectType('ACGT'), 'DNA');
  assert.equal(detectType('ACGU'), 'RNA');
  assert.equal(detectType('MKTVRQERLK'), 'protein');
  assert.equal(detectType('ACGTU'), 'mixed');
  assert.equal(detectType('ACG123!'), 'invalid');
  assert.equal(detectType(''), 'invalid');
});

test('validateForAlignment: empty sequences', () => {
  const res = validateForAlignment('', 'GATTACA');
  assert.equal(res.ok, false);
  assert.ok(res.errors.length > 0);
});

test('validateForAlignment: mixed T and U', () => {
  const res = validateForAlignment('ACGTU', 'ACGT');
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => /both T and U/i.test(e)));
});

test('validateForAlignment: invalid letters', () => {
  const res = validateForAlignment('ACGX9', 'ACGT');
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('X') && e.includes('9')));
});

test('validateForAlignment: protein is accepted in auto and protein modes', () => {
  const resAuto = validateForAlignment('MKTVRQERLK', 'MKTVKQERLK', 'auto');
  assert.equal(resAuto.ok, true);
  assert.equal(resAuto.resolvedType, 'protein');

  const resAcgtProtein = validateForAlignment('ACGT', 'ACGT', 'protein');
  assert.equal(resAcgtProtein.ok, true);
  assert.equal(resAcgtProtein.resolvedType, 'protein');
});

test('validateForAlignment: DNA vs protein in auto returns different-types error', () => {
  const res = validateForAlignment('GATTACA', 'MKTVRQERLK', 'auto');
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.includes(
      'The sequences look like different types (DNA and protein). Choose a type above to continue.'
    )
  );
});

test('validateForAlignment: invalid letters like B in protein mode are listed', () => {
  const res = validateForAlignment('MKTVB', 'MKT', 'protein');
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('B') && /B, Z, J, O and U/.test(e)));
});

test('validateForAlignment: too long sequence', () => {
  const res = validateForAlignment('A'.repeat(MAX_LENGTH + 1), 'ACGT');
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => /maximum/i.test(e)));
});

test('validateForAlignment: DNA vs RNA warns with canConvert true', () => {
  const res = validateForAlignment('GATTACA', 'GAUUACA');
  assert.equal(res.ok, true);
  assert.equal(res.errors.length, 0);
  assert.ok(res.warnings.includes('U and T will not match'));
  assert.equal(res.canConvert, true);
});

test('convertToDna and convertToRna replace U/T correctly', () => {
  assert.equal(convertToDna('GAUUACA'), 'GATTACA');
  assert.equal(convertToRna('GATTACA'), 'GAUUACA');
  assert.equal(convertToDna('gauu'), 'gatt');
  assert.equal(convertToRna('gatt'), 'gauu');
});
