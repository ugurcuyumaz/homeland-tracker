import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rosterPageBatch } from './roster-page.mjs';
import { Tracker } from './store.mjs';

const directory = fileURLToPath(new URL('./observations/', import.meta.url));

export function saveReviewedBatch(batch) {
  const path = join(directory, `${batch.id}.json`);
  const content = JSON.stringify(batch, null, 2) + '\n';
  try {
    writeFileSync(path, content, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST' || readFileSync(path, 'utf8') !== content) throw error;
  }
}

export function recoverObservations(tracker) {
  if (Object.keys(tracker.status().recordedEntities).length) {
    throw new Error('Recovery expects an empty tracker. Select an empty database with ANIIMO_TRACKER_DB to test a restore.');
  }
  const files = readdirSync(directory).filter(name => name.endsWith('.json')).sort();
  const batches = files.map(name => {
    const raw = JSON.parse(readFileSync(join(directory, name), 'utf8').replace(/^\uFEFF/, ''));
    return Array.isArray(raw.records) ? raw : rosterPageBatch(raw);
  });
  const validator = new Tracker(':memory:');
  try {
    for (const batch of batches) validator.record(batch);
  } finally {
    validator.close();
  }
  const imported = batches.filter(batch => tracker.record(batch).imported).length;
  return { files: files.length, imported, status: tracker.status() };
}
