const VALID_BASES = new Set(['A', 'T', 'G', 'C', 'U']);

function cleanSequence(text) {
  return text.replace(/\s+/g, '').toUpperCase();
}

function renderPreview(textareaId, previewId) {
  const textarea = document.getElementById(textareaId);
  const preview = document.getElementById(previewId);

  if (!textarea || !preview) {
    return;
  }

  const cleaned = cleanSequence(textarea.value);
  preview.innerHTML = '';

  const invalidChars = [];

  for (const char of cleaned) {
    const tile = document.createElement('span');
    tile.classList.add('base');
    tile.textContent = char;

    if (VALID_BASES.has(char)) {
      tile.classList.add(`base-${char}`);
    } else {
      tile.classList.add('base-invalid');
      if (!invalidChars.includes(char)) {
        invalidChars.push(char);
      }
    }

    preview.appendChild(tile);
  }

  const warningId = `${previewId}-warning`;
  let warning = document.getElementById(warningId);

  if (invalidChars.length > 0) {
    if (!warning) {
      warning = document.createElement('p');
      warning.id = warningId;
      warning.className = 'preview-warning';
      warning.setAttribute('role', 'alert');
      preview.insertAdjacentElement('afterend', warning);
    }
    warning.textContent = `Invalid character: ${invalidChars.join(', ')}`;
  } else if (warning) {
    warning.remove();
  }
}

function initPreviews() {
  const seq1 = document.getElementById('seq1');
  const seq2 = document.getElementById('seq2');

  if (!seq1 || !seq2) {
    return;
  }

  seq1.addEventListener('input', () => renderPreview('seq1', 'preview1'));
  seq2.addEventListener('input', () => renderPreview('seq2', 'preview2'));

  renderPreview('seq1', 'preview1');
  renderPreview('seq2', 'preview2');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPreviews);
} else {
  initPreviews();
}
