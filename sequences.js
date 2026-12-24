export const MAX_LENGTH = 2000;

const DNA_REGEX = /^[ACGT]+$/;
const RNA_REGEX = /^[ACGU]+$/;
const NUCLEOTIDE_CHARS = new Set(['A', 'C', 'G', 'T', 'U']);
const PROTEIN_CHARS = new Set([
  'A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L',
  'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'Y',
  'X',
]);

export function parseFasta(text) {
  if (typeof text !== 'string') {
    return [];
  }

  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmedAll = normalized.trim();
  if (!trimmedAll) {
    return [];
  }

  const lines = normalized.split('\n');
  const hasHeader = lines.some((line) => line.trim().startsWith('>'));

  if (!hasHeader) {
    const seq = trimmedAll.replace(/\s+/g, '').toUpperCase();
    return seq ? [{ id: 'sequence', description: '', sequence: seq }] : [];
  }

  const records = [];
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    if (line.startsWith('>')) {
      if (current) {
        records.push(current);
      }
      const headerBody = line.slice(1).trim();
      if (!headerBody) {
        current = { id: 'sequence', description: '', sequence: '' };
      } else {
        const spaceIdx = headerBody.search(/\s/);
        if (spaceIdx === -1) {
          current = { id: headerBody, description: '', sequence: '' };
        } else {
          current = {
            id: headerBody.slice(0, spaceIdx),
            description: headerBody.slice(spaceIdx).trim(),
            sequence: '',
          };
        }
      }
    } else if (current) {
      current.sequence += line.replace(/\s+/g, '').toUpperCase();
    }
  }

  if (current) {
    records.push(current);
  }

  return records;
}

export function detectType(sequence) {
  if (typeof sequence !== 'string') {
    return 'invalid';
  }

  const cleaned = sequence.replace(/\s+/g, '').toUpperCase();
  if (!cleaned) {
    return 'invalid';
  }

  const hasT = cleaned.includes('T');
  const hasU = cleaned.includes('U');

  if (hasT && hasU) {
    return 'mixed';
  }

  if (DNA_REGEX.test(cleaned)) {
    return 'DNA';
  }

  if (RNA_REGEX.test(cleaned)) {
    return 'RNA';
  }

  // Only reached when letters exist outside pure A/C/G/T or A/C/G/U
  if ([...cleaned].every((ch) => PROTEIN_CHARS.has(ch))) {
    return 'protein';
  }

  return 'invalid';
}

export function convertToDna(seq) {
  return String(seq || '').replace(/u/gi, (ch) => (ch === 'u' ? 't' : 'T'));
}

export function convertToRna(seq) {
  return String(seq || '').replace(/t/gi, (ch) => (ch === 't' ? 'u' : 'U'));
}

function getInvalidNucleotideChars(seq) {
  const seen = [];
  for (const ch of seq) {
    if (!NUCLEOTIDE_CHARS.has(ch) && !seen.includes(ch)) {
      seen.push(ch);
    }
  }
  return seen;
}

function getInvalidProteinChars(seq) {
  const seen = [];
  for (const ch of seq) {
    if (!PROTEIN_CHARS.has(ch) && !seen.includes(ch)) {
      seen.push(ch);
    }
  }
  return seen;
}

export function validateForAlignment(rawSeq1, rawSeq2, typeOption = 'auto') {
  const seq1 = String(rawSeq1 ?? '').replace(/\s+/g, '').toUpperCase();
  const seq2 = String(rawSeq2 ?? '').replace(/\s+/g, '').toUpperCase();
  const errors = [];
  const warnings = [];
  let canConvert = false;

  if (!seq1 || !seq2) {
    errors.push('Please enter both Sequence 1 and Sequence 2 before aligning.');
    return { ok: false, errors, warnings, canConvert, resolvedType: null };
  }

  if (seq1.length > MAX_LENGTH) {
    errors.push(`Sequence 1 is too long (${seq1.length} letters). Maximum is ${MAX_LENGTH}.`);
  }
  if (seq2.length > MAX_LENGTH) {
    errors.push(`Sequence 2 is too long (${seq2.length} letters). Maximum is ${MAX_LENGTH}.`);
  }

  if (typeOption === 'protein') {
    const checkProtein = (label, seq) => {
      const bad = getInvalidProteinChars(seq);
      if (bad.length > 0) {
        errors.push(
          `${label} contains invalid protein characters: ${bad.join(', ')}. B, Z, J, O and U are not supported.`
        );
      }
    };
    checkProtein('Sequence 1', seq1);
    checkProtein('Sequence 2', seq2);
    return {
      ok: errors.length === 0,
      errors,
      warnings,
      canConvert: false,
      resolvedType: 'protein',
    };
  }

  if (typeOption === 'DNA' || typeOption === 'RNA') {
    const allowed = typeOption === 'DNA' ? DNA_REGEX : RNA_REGEX;
    const checkNuc = (label, seq) => {
      if (!allowed.test(seq)) {
        const bad = getInvalidNucleotideChars(seq);
        if (typeOption === 'DNA' && seq.includes('U') && bad.length === 0) {
          errors.push(`${label} contains U, which is RNA. Switch type to RNA or convert to DNA.`);
        } else if (typeOption === 'RNA' && seq.includes('T') && bad.length === 0) {
          errors.push(`${label} contains T, which is DNA. Switch type to DNA or convert to RNA.`);
        } else {
          errors.push(
            `${label} contains invalid ${typeOption} characters: ${(bad.length ? bad : ['?']).join(', ')}.`
          );
        }
      }
    };
    checkNuc('Sequence 1', seq1);
    checkNuc('Sequence 2', seq2);
    return {
      ok: errors.length === 0,
      errors,
      warnings,
      canConvert: false,
      resolvedType: typeOption,
    };
  }

  // Auto mode
  const type1 = detectType(seq1);
  const type2 = detectType(seq2);

  const checkAuto = (label, seq, type) => {
    if (type === 'mixed') {
      errors.push(`${label} contains both T and U. Use either DNA (T) or RNA (U).`);
    } else if (type === 'invalid') {
      const bad = getInvalidNucleotideChars(seq);
      errors.push(
        bad.length > 0
          ? `${label} contains invalid characters: ${bad.join(', ')}.`
          : `${label} is invalid.`
      );
    }
  };

  checkAuto('Sequence 1', seq1, type1);
  checkAuto('Sequence 2', seq2, type2);

  const isNuc1 = type1 === 'DNA' || type1 === 'RNA';
  const isNuc2 = type2 === 'DNA' || type2 === 'RNA';
  if ((isNuc1 && type2 === 'protein') || (type1 === 'protein' && isNuc2)) {
    const nucType = isNuc1 ? type1 : type2;
    errors.push(
      `The sequences look like different types (${nucType} and protein). Choose a type above to continue.`
    );
  }

  let resolvedType = 'DNA';
  if (type1 === 'protein' && type2 === 'protein') {
    resolvedType = 'protein';
  } else if (type1 === 'RNA' && type2 === 'RNA') {
    resolvedType = 'RNA';
  }

  if (
    errors.length === 0 &&
    ((type1 === 'DNA' && type2 === 'RNA') || (type1 === 'RNA' && type2 === 'DNA'))
  ) {
    warnings.push('U and T will not match');
    canConvert = true;
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    canConvert,
    resolvedType,
  };
}
