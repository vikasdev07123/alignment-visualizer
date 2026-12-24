export const MAX_LENGTH = 2000;

const DNA_REGEX = /^[ACGT]+$/;
const RNA_REGEX = /^[ACGU]+$/;
const NUCLEOTIDE_CHARS = new Set(['A', 'C', 'G', 'T', 'U']);
const PROTEIN_CHARS = new Set([
  'A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L',
  'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'Y',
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

export function validateForAlignment(rawSeq1, rawSeq2) {
  const seq1 = String(rawSeq1 ?? '').replace(/\s+/g, '').toUpperCase();
  const seq2 = String(rawSeq2 ?? '').replace(/\s+/g, '').toUpperCase();
  const errors = [];
  const warnings = [];
  let canConvert = false;

  if (!seq1 || !seq2) {
    errors.push('Please enter both Sequence 1 and Sequence 2 before aligning.');
    return { ok: false, errors, warnings, canConvert };
  }

  const checkOne = (label, seq) => {
    const type = detectType(seq);
    if (seq.length > MAX_LENGTH) {
      errors.push(`${label} is too long (${seq.length} letters). Maximum is ${MAX_LENGTH}.`);
    }
    if (type === 'mixed') {
      errors.push(`${label} contains both T and U. Use either DNA (T) or RNA (U).`);
    } else if (type === 'protein') {
      errors.push('Protein sequences are not supported yet');
    } else if (type === 'invalid') {
      const bad = getInvalidNucleotideChars(seq);
      errors.push(
        bad.length > 0
          ? `${label} contains invalid characters: ${bad.join(', ')}.`
          : `${label} is invalid.`
      );
    }
    return type;
  };

  const type1 = checkOne('Sequence 1', seq1);
  const type2 = checkOne('Sequence 2', seq2);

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
  };
}
