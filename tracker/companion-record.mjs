import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { saveReviewedBatch } from './observation-files.mjs';
import { rosterPageBatch } from './roster-page.mjs';
import { Tracker } from './store.mjs';

/** Save only fields reviewed against the original screenshot. */
export function recordReviewedImage(image, review, path) {
  if (!/^[0-9a-f]{64}$/.test(image?.id ?? '') || !image.file || !review || typeof review !== 'object') {
    throw new Error('Provide a cached image and an object of reviewed fields.');
  }
  const { scope, rosterPage, records } = review;
  const observedAt = review.observedAt ?? image.capturedAt;
  if (image.capturedAt && observedAt !== image.capturedAt) {
    throw new Error('Review time must match the capture time recorded with the original frame.');
  }
  const time = Date.parse(observedAt);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== observedAt || time > Date.now()) {
    throw new Error('Provide the reviewed screenshot capture time in UTC, including milliseconds.');
  }
  if ((rosterPage != null) === (records != null)) throw new Error('Provide exactly one of rosterPage or records.');
  const id = 'reviewed-shot-' + createHash('sha256')
    .update(JSON.stringify([image.id, observedAt, scope, rosterPage, records]))
    .digest('hex').slice(0, 24);
  const reference = `${image.file} (sha256 ${image.id})`;
  const batch = rosterPage != null
    ? { ...rosterPageBatch({ ...rosterPage, id, observedAt }), reference }
    : { schemaVersion: 1, id, observedAt, source: 'screen', reference, scope, records };
  const kinds = ['aniimo', 'stock', 'facility', 'account', 'upgrade', 'event', 'mutation'];
  if (rosterPage == null && (!Array.isArray(records) || !records.every(row => kinds.includes(row?.kind)))) {
    throw new Error('Review only roster, account, stock, facility, upgrade, event or mutation fields beside the original screenshot.');
  }
  const validator = new Tracker(':memory:');
  try {
    validator.record(batch);
  } finally {
    validator.close();
  }
  const tracker = new Tracker(path, { readOnly: true });
  tracker.close();
  saveReviewedBatch(batch);
  const writer = new Tracker(path);
  try {
    return { ...writer.record(batch), image: basename(image.file), observedAt };
  } finally {
    writer.close();
  }
}
