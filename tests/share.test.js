import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeAnalysis, decodeAnalysis } from '../share.js';

test('share: round trip for DNA, RNA, and protein', () => {
  const cases = [
    { seq1: 'GATTACA', seq2: 'GATACA', algorithm: 'global', typeOption: 'DNA', match: 1, mismatch: -1, gap: -2 },
    { seq1: 'GAUUACA', seq2: 'GAUACA', algorithm: 'local', typeOption: 'RNA', match: 2, mismatch: -1, gap: -3 },
    { seq1: 'MKTAYIAKQR', seq2: 'MKTAYLAKQR', algorithm: 'both', typeOption: 'protein', match: 1, mismatch: -1, gap: -4 },
  ];

  for (const input of cases) {
    const qs = encodeAnalysis(input);
    const decoded = decodeAnalysis(`?${qs}`);
    assert.equal(decoded.ok, true);
    assert.deepEqual(decoded.state, input);
  }
});

test('share: rejects invalid letters', () => {
  const res = decodeAnalysis('?a=GAT123&b=GATACA&m=global&t=dna&s=1,-1,-2');
  assert.equal(res.ok, false);
  assert.equal(res.state, null);
});

test('share: clamps scoring numbers to -20..20', () => {
  const res = decodeAnalysis('?a=GATTACA&b=GATACA&m=global&t=dna&s=99,-50,42');
  assert.equal(res.ok, true);
  assert.equal(res.state.match, 20);
  assert.equal(res.state.mismatch, -20);
  assert.equal(res.state.gap, 20);
});

test('share: rejects very long input', () => {
  const longSeq = 'A'.repeat(2001);
  const res = decodeAnalysis(`?a=${longSeq}&b=GATACA`);
  assert.equal(res.ok, false);

  const hugeQuery = `a=A&b=A&x=${'z'.repeat(5001)}`;
  assert.equal(decodeAnalysis(hugeQuery).ok, false);
});

test('share: unknown algorithm falls back to global', () => {
  const res = decodeAnalysis('?a=GATTACA&b=GATACA&m=weird&t=dna&s=1,-1,-2');
  assert.equal(res.ok, true);
  assert.equal(res.state.algorithm, 'global');
});

test('share: script tags do not produce an ok state', () => {
  const res = decodeAnalysis('?a=<script>alert(1)</script>&b=GATACA');
  assert.equal(res.ok, false);
  assert.equal(res.state, null);
});
