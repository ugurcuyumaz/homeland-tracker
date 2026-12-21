import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { readTracker } from './companion-data.mjs';
import { Tracker } from './store.mjs';

function temporaryDirectory(t) {
  const directory = mkdtempSync(join(tmpdir(), 'aniimo-tracker-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('reads full pages, evidence and existing planning results in the same snapshot', t => {
  const path = join(temporaryDirectory(t), 'tracker.sqlite');
  const writer = new Tracker(path);
  const observedAt = '2026-01-02T03:04:05.000Z';
  const pages = Array.from({ length: 14 }, (_, i) => ({
    kind: 'roster-page', id: `storage-${i + 1}`,
    fields: { cards: [{ slot: 1, species: null, cp: 10 }], occupied: 1, capacity: 24 },
  }));
  try {
    writer.record({
      schemaVersion: 1, id: 'observed', source: 'screen', observedAt, scope: 'Test fixture',
      records: [
        ...pages,
        { kind: 'aniimo', id: 'a', fields: { species: 'Example', favorite: true, status: 'owned' } },
        { kind: 'account', id: 'main', fields: { rvLevel: 3 } },
        { kind: 'facility', id: 'mill', fields: { inputsReady: false } },
        { kind: 'stock', id: 'ore', fields: { count: 3 } },
        { kind: 'upgrade', id: 'u', fields: { status: 'planned', requirements: [{ item: 'ore', quantity: 5 }] } },
      ],
    });
    // A companion read can proceed while an active writer holds its write reservation.
    writer.db.exec('BEGIN IMMEDIATE');
    writer.db.prepare("UPDATE fields SET value = '7' WHERE kind = 'stock' AND name = 'count'").run();
    const snapshot = readTracker(path);
    assert.equal(snapshot.status.account.rvLevel, 3);
    assert.equal(snapshot.pages.details.length, pages.length);
    assert.equal(snapshot.pages.details[0].fields.cards[0].species, null);
    assert.equal(snapshot.pages.details[0].evidence.cards.at, observedAt);
    assert.equal(snapshot.aniimos[0].id, 'a');
    assert.equal(snapshot.upgrades[0].id, 'u');
    assert.equal(snapshot.stock[0].fields.count, 3);
    assert.equal(snapshot.facilities[0].id, 'mill');
    assert.equal(snapshot.needs[0].items[0].missing, 2);
    assert.equal(snapshot.production[0].status, 'blocker recorded');
    assert.equal(snapshot.review[0].decision, 'keep');
  } finally {
    writer.close();
  }
});

test('read-only mode rejects writes and never creates missing directories or migrates a database', t => {
  const directory = temporaryDirectory(t);
  const missing = join(directory, 'missing');
  assert.throws(() => readTracker(join(missing, 'tracker.sqlite')));
  assert.equal(existsSync(missing), false);

  const path = join(directory, 'tracker.sqlite');
  const blank = new DatabaseSync(path);
  blank.close();
  assert.throws(() => readTracker(path), /Unsupported tracker database version 0/);
  const original = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(original.prepare('PRAGMA user_version').get().user_version, 0);
  } finally {
    original.close();
  }

  new Tracker(path).close();
  const reader = new Tracker(path, { readOnly: true });
  try {
    assert.throws(() => reader.db.exec('CREATE TABLE changed (value INTEGER)'), /readonly/i);
  } finally {
    reader.close();
  }
});
