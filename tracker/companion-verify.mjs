import { win32 } from 'node:path';

const unknown = reason => ({ status: 'inconclusive', reason });
const clean = value => typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/gu, ' ') : '';

function rectangle(bounds) {
  return Array.isArray(bounds) && bounds.length === 4
    && bounds.every(value => Number.isFinite(value) && value >= 0 && value <= 1)
    && bounds[0] < bounds[2] && bounds[1] < bounds[3];
}

function contains(outer, inner) {
  return outer[0] <= inner[0] && outer[1] <= inner[1]
    && outer[2] >= inner[2] && outer[3] >= inner[3];
}

function overlaps(left, right) {
  return left[0] < right[2] && left[1] < right[3] && right[0] < left[2] && right[1] < left[3];
}

// Inspect complete OCR lines. A word clipped at the edge can change the meaning of a number.
function geometry(image) {
  if (!Number.isFinite(image?.width) || image.width <= 0 || !Number.isFinite(image.height)
      || image.height <= 0 || !Array.isArray(image.lines) || image.error) return null;
  const rows = [];
  for (const line of image.lines) {
    if (!Array.isArray(line?.words) || !line.words.length) return null;
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const word of line.words) {
      if (!word || !clean(word.text) || ![word.x, word.y, word.width, word.height].every(Number.isFinite)
          || word.width <= 0 || word.height <= 0 || word.x < 0 || word.y < 0
          || word.x + word.width > image.width || word.y + word.height > image.height) return null;
      box[0] = Math.min(box[0], word.x / image.width);
      box[1] = Math.min(box[1], word.y / image.height);
      box[2] = Math.max(box[2], (word.x + word.width) / image.width);
      box[3] = Math.max(box[3], (word.y + word.height) / image.height);
    }
    rows.push({ text: clean(line.text), box });
  }
  return rows;
}

function fieldValue(image, check) {
  const rows = geometry(image);
  if (!rows) return null;
  const panel = rows.filter(row => contains(check.panel, row.box));
  for (const label of [check.context, check.target]) {
    if (panel.filter(row => row.text === clean(label)).length !== 1) return null;
  }
  const field = rows.filter(row => overlaps(check.field, row.box));
  return field.length === 1 && contains(check.field, field[0].box) ? field[0].text : null;
}

function absoluteTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/i.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? { basis: 'absolute', time } : null;
}

function captureTime(image) {
  if (image.capturedAt != null || image.observedAt != null) return absoluteTime(image.capturedAt ?? image.observedAt);
  const name = win32.basename(image.file ?? '');
  const audit = /^(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d\.\d{3}Z)_/.exec(name);
  if (audit) return absoluteTime(audit[1] + ':' + audit[2] + ':' + audit[3]);
  // Steam filenames encode local wall time. Compare only within the same source folder.
  const steam = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)_\d+\.(?:png|jpe?g)$/i.exec(name);
  if (!steam) return null;
  const iso = steam[1] + '-' + steam[2] + '-' + steam[3] + 'T' + steam[4] + ':' + steam[5] + ':' + steam[6] + '.000Z';
  const time = Date.parse(iso);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== iso) return null;
  return { basis: 'steam:' + win32.dirname(image.file).toLowerCase(), time };
}

/**
 * Compare two saved OCR readings of the same field. Rectangles use normalized screen edges
 * [left, top, right, bottom]. Both labels must uniquely identify the panel in each frame.
 * Optional check.actionAt must be an absolute ISO timestamp bracketed by both capture times.
 * A confirmed change describes the displayed field, independent of what caused it.
 */
export function verifyChange(beforeImage, afterImage, check) {
  if (!rectangle(check?.panel) || !rectangle(check.field) || !contains(check.panel, check.field)) {
    throw new Error('Provide normalized panel and field rectangles with the field inside the panel.');
  }
  const labels = [check.context, check.target, check.before, check.after].map(clean);
  if (labels.some(label => !label) || new Set(labels).size !== labels.length) {
    throw new Error('Provide distinct nonempty context, target, before, and after text.');
  }
  const action = check.actionAt == null ? null : absoluteTime(check.actionAt);
  if (check.actionAt != null && !action) throw new Error('actionAt must be an ISO timestamp with a time zone.');
  if (!beforeImage || !afterImage) return unknown('Two saved frames are required.');
  if (beforeImage.sourceId && afterImage.sourceId && beforeImage.sourceId !== afterImage.sourceId) {
    return unknown('The captures identify different sources.');
  }
  if ((beforeImage.id && beforeImage.id === afterImage.id)
      || (beforeImage.file && beforeImage.file === afterImage.file && !(beforeImage.id && afterImage.id))) {
    return unknown('The evidence identifies the same saved frame.');
  }
  const first = captureTime(beforeImage);
  const last = captureTime(afterImage);
  if (!first || !last || first.basis !== last.basis || first.time >= last.time) {
    return unknown('Distinct, chronologically ordered capture times are required.');
  }
  if (action && (first.basis !== 'absolute' || first.time > action.time || last.time < action.time)) {
    return unknown('The capture times do not bracket the specified action time.');
  }
  const before = fieldValue(beforeImage, check);
  if (before !== labels[2]) return unknown('The first frame does not establish the expected starting field and panel.');
  const after = fieldValue(afterImage, check);
  if (after === labels[3]) return { status: 'confirmed', reason: 'The named panel shows the expected field change.' };
  if (after === before) {
    if (!(beforeImage.id && afterImage.id) && JSON.stringify(beforeImage.lines) === JSON.stringify(afterImage.lines)) {
      return unknown('Identical OCR without distinct image hashes cannot establish independent captures.');
    }
    return { status: 'unchanged', reason: 'The named panel still shows the starting value in the second frame.' };
  }
  return unknown('The second frame does not establish either expected value in the named panel.');
}
