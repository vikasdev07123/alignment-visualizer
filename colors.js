export const PROTEIN_GROUPS = {
  A: 'hydrophobic',
  I: 'hydrophobic',
  L: 'hydrophobic',
  M: 'hydrophobic',
  F: 'hydrophobic',
  W: 'hydrophobic',
  V: 'hydrophobic',
  C: 'cysteine',
  K: 'positive',
  R: 'positive',
  D: 'negative',
  E: 'negative',
  N: 'polar',
  Q: 'polar',
  S: 'polar',
  T: 'polar',
  G: 'glycine',
  P: 'proline',
  H: 'aromatic-polar',
  Y: 'aromatic-polar',
  X: 'unknown',
};

export const PROTEIN_LEGEND = [
  { group: 'hydrophobic', label: 'Hydrophobic (A I L M F W V)', sample: 'A' },
  { group: 'cysteine', label: 'Cysteine (C)', sample: 'C' },
  { group: 'positive', label: 'Positive (K R)', sample: 'K' },
  { group: 'negative', label: 'Negative (D E)', sample: 'D' },
  { group: 'polar', label: 'Polar (N Q S T)', sample: 'N' },
  { group: 'glycine', label: 'Glycine (G)', sample: 'G' },
  { group: 'proline', label: 'Proline (P)', sample: 'P' },
  { group: 'aromatic-polar', label: 'H / Y (H Y)', sample: 'H' },
  { group: 'unknown', label: 'Unknown (X)', sample: 'X' },
];

/**
 * Returns the CSS class name for a sequence letter given its kind ("DNA", "RNA", or "protein").
 * Because A, C, G, and T mean different things in DNA vs protein, kind is required.
 */
export function getLetterClass(letter, kind = 'DNA') {
  if (letter === '-') return 'base-gap';
  const upper = String(letter || '').toUpperCase();

  if (kind === 'protein') {
    const group = PROTEIN_GROUPS[upper];
    return group ? `aa-${group}` : 'base-invalid';
  }

  if (upper === 'A' || upper === 'T' || upper === 'G' || upper === 'C' || upper === 'U') {
    return `base-${upper}`;
  }
  return 'base-invalid';
}

/**
 * Returns the CSS custom property name for a letter's base/group color.
 */
export function getLetterColorVar(letter, kind = 'DNA') {
  if (letter === '-') return '--base-gap';
  const upper = String(letter || '').toUpperCase();

  if (kind === 'protein') {
    const group = PROTEIN_GROUPS[upper];
    return group ? `--aa-${group}` : '--base-gap';
  }

  if (upper === 'A' || upper === 'T' || upper === 'G' || upper === 'C' || upper === 'U') {
    return `--base-${upper}`;
  }
  return '--base-gap';
}
