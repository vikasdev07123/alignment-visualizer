import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCENTS } from '../accents.js';
import { contrastRatio } from '../color-utils.js';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

test('accents: has exactly 7 entries with unique ids, names, and valid hex colors', () => {
  assert.equal(ACCENTS.length, 7);
  const ids = new Set();
  const names = new Set();

  for (const accent of ACCENTS) {
    assert.ok(accent.id && !ids.has(accent.id), `duplicate or empty id: ${accent.id}`);
    assert.ok(accent.name && !names.has(accent.name), `duplicate or empty name: ${accent.name}`);
    ids.add(accent.id);
    names.add(accent.name);

    assert.match(accent.light.primary, HEX_RE);
    assert.match(accent.light.onPrimary, HEX_RE);
    assert.match(accent.dark.primary, HEX_RE);
    assert.match(accent.dark.onPrimary, HEX_RE);
  }
});

test('contrastRatio: matches WCAG reference values', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#FFFFFF') * 100) / 100, 21);
  const pass = contrastRatio('#767676', '#FFFFFF');
  const fail = contrastRatio('#777777', '#FFFFFF');
  assert.ok(pass >= 4.5 && Math.abs(pass - 4.54) < 0.03, `expected ~4.54, got ${pass}`);
  assert.ok(fail < 4.5 && Math.abs(fail - 4.48) < 0.03, `expected ~4.48, got ${fail}`);
});

test('accents: every accent meets WCAG AA (4.5:1) contrast in light and dark themes', () => {
  for (const accent of ACCENTS) {
    const lightOnPrimary = contrastRatio(accent.light.onPrimary, accent.light.primary);
    const darkOnPrimary = contrastRatio(accent.dark.onPrimary, accent.dark.primary);
    const lightOnWhite = contrastRatio(accent.light.primary, '#FFFFFF');
    const lightOnPale = contrastRatio(accent.light.primary, '#F4F8FF');
    const darkOnSurface = contrastRatio(accent.dark.primary, '#111A2E');

    assert.ok(lightOnPrimary >= 4.5, `${accent.id} light onPrimary ${lightOnPrimary.toFixed(2)}`);
    assert.ok(darkOnPrimary >= 4.5, `${accent.id} dark onPrimary ${darkOnPrimary.toFixed(2)}`);
    assert.ok(lightOnWhite >= 4.5, `${accent.id} light primary on #FFFFFF ${lightOnWhite.toFixed(2)}`);
    assert.ok(lightOnPale >= 4.5, `${accent.id} light primary on #F4F8FF ${lightOnPale.toFixed(2)}`);
    assert.ok(darkOnSurface >= 4.5, `${accent.id} dark primary on #111A2E ${darkOnSurface.toFixed(2)}`);
  }
});
