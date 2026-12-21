import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Tracker } from './store.mjs';
import { rosterPageBatch } from './roster-page.mjs';
import { catchQueue, checkProduction, planShortages, reviewRoster } from './workflows.mjs';

const record = (kind, id, fields) => ({ kind, id, fields });
const entity = (id, fields, evidence = {}) => ({ id, fields, evidence });
const day = number => `2026-11-${number}T12:00:00.000Z`;
const batch = (id, date, ...records) => ({
  schemaVersion: 1, id, scope: 'test', observedAt: day(date), source: 'screen', records,
});
const ordinary = {
  species: 'Chirpi', form: 'Basic', status: 'owned', special: false,
  specialTags: [], favorite: false, trained: false, roles: [], rating: 'Good',
};

test('imports are idempotent and partial, out-of-order observations retain history', t => {
  const tracker = new Tracker(':memory:');
  t.after(() => tracker.close());
  const initial = batch('initial', 10,
    record('aniimo', 'a', { ...ordinary, box: 1 }),
    record('aniimo', 'b', { ...ordinary, box: 2 }));
  assert.equal(tracker.record(initial).imported, true);
  assert.equal(tracker.record({ records: initial.records, ...initial }).imported, false);
  assert.throws(() => tracker.record({ ...initial, scope: 'changed' }), /different content/);
  tracker.record(batch('move', 12, record('aniimo', 'a', { box: 3 })));
  tracker.record(batch('late', 11, record('aniimo', 'a', { box: 4 })));
  tracker.record(batch('unknown', 13, record('aniimo', 'a', { rating: null })));
  assert.equal(tracker.latest('aniimo').length, 2);
  assert.equal(tracker.latest('aniimo', 'a')[0].fields.box, 3);
  assert.equal(tracker.latest('aniimo', 'a')[0].fields.rating, null);
  assert.equal(tracker.latest('aniimo', 'b')[0].fields.box, 2);
  assert.deepEqual(tracker.history('aniimo', 'a').map(row => row.batch), ['unknown', 'move', 'late', 'initial']);
});

test('invalid batches leave no partial data and guide records stay out of account state', t => {
  const tracker = new Tracker(':memory:');
  t.after(() => tracker.close());
  assert.throws(() => tracker.record(batch('duplicate', 12,
    record('stock', 'same', { count: 5 }), record('stock', 'same', { count: 1 }))), /Duplicate record/);
  assert.throws(() => tracker.record({
    ...batch('guide', 12, record('stock', 'same', { count: 5 })), source: 'guide',
  }), /reference records/);
  assert.deepEqual(tracker.latest('stock'), []);
});

test('page scans preserve same-CP copies and refresh without changing owned records', t => {
  const tracker = new Tracker(':memory:');
  t.after(() => tracker.close());
  tracker.record(batch('owned', 10, record('aniimo', 'sparki', { species: 'Sparki', status: 'owned' })));
  const scan = {
    id: 'storage-6-first', observedAt: day(11), area: 'storage', page: 6, occupied: 2,
    rows: [
      [938, null, 938, null],
      [null, null, null, null, null],
      [null, null, null, null, null, null],
      [null, null, null, null, null],
      [null, null, null, null],
    ],
    speciesBySlot: { 1: 'Sparki' },
  };
  assert.throws(() => rosterPageBatch({ ...scan, occupied: 3 }), /contains 2 cards/);
  assert.throws(() => rosterPageBatch({ ...scan, speciesBySlot: { 2: 'Sparki' } }), /slot 2/);
  assert.equal(tracker.record(rosterPageBatch(scan)).imported, true);
  assert.equal(tracker.record(rosterPageBatch(scan)).imported, false);
  assert.deepEqual(tracker.latest('roster-page', 'storage-6')[0].fields.cards, [
    { slot: 1, cp: 938, species: 'Sparki' }, { slot: 3, cp: 938, species: null },
  ]);

  const empty = { ...scan, id: 'storage-6-empty', observedAt: day(12), occupied: 0,
    rows: scan.rows.map(row => row.map(() => null)), speciesBySlot: {} };
  tracker.record(rosterPageBatch(empty));
  assert.deepEqual(tracker.latest('roster-page', 'storage-6')[0].fields.cards, []);
  assert.equal(tracker.history('roster-page', 'storage-6').length, 2);
  assert.equal(tracker.latest('aniimo', 'sparki')[0].fields.status, 'owned');
});

test('every special copy and unclear form are excluded from release review', () => {
  const roster = [
    entity('a', { ...ordinary, potentialScore: 10 }),
    entity('b', { ...ordinary, potentialScore: 20 }),
    entity('c', { ...ordinary, potentialScore: 30 }),
    entity('sparkling', { ...ordinary, special: true, rating: 'Common' }),
    entity('umbral', { ...ordinary, specialTags: ['Umbral'] }),
    entity('worker', { ...ordinary, roles: ['Home'] }),
    entity('weather', { ...ordinary, form: 'Thunderstorm' }),
    entity('unknown', { ...ordinary, special: null }),
  ];
  const byId = new Map(reviewRoster(roster).map(row => [row.id, row]));
  assert.deepEqual(['a', 'b'].map(id => byId.get(id).replacement), ['c', 'c']);
  for (const id of ['c', 'sparkling', 'umbral', 'worker']) assert.equal(byId.get(id).decision, 'keep');
  for (const id of ['weather', 'unknown']) assert.equal(byId.get(id).decision, 'pending');
});

test('training and RV plans share stock, and missing observations stay unknown', () => {
  const goals = [
    entity('training', { status: 'planned', priority: 2, requirements: [
      { item: 'ore', quantity: 7 }, { item: 'unseen', quantity: 2 }, { item: 'coins', quantity: 3 },
    ] }),
    entity('rv', { status: 'planned', priority: 1, requirements: [
      { item: 'ore', quantity: 5 }, { item: 'ore', quantity: 2 },
    ] }),
  ];
  const result = planShortages(goals, [entity('ore', { count: 10 }), entity('coins', { count: 0 })]);
  assert.deepEqual(result[0].items[0], { item: 'ore', required: 7, allocated: 7, missing: 0 });
  assert.deepEqual(result[1].items.map(item => item.missing), [4, null, 3]);
});

test('production checks distinguish a mutation, full output, and newer running status', () => {
  const old = { at: day(11) };
  const fresh = { at: day(12) };
  const result = checkProduction([
    entity('farm', { awaitingMutation: true, status: 'idle' }, { awaitingMutation: fresh, status: fresh }),
    entity('mill', { outputFull: true }, { outputFull: fresh }),
    entity('mine', { outputFull: true, status: 'running' }, { outputFull: old, status: fresh }),
    entity('well', { status: 'idle' }, { status: fresh }),
  ]);
  assert.match(result[0].reason, /mutation/);
  assert.match(result[1].reason, /full/);
  assert.equal(result[2].status, 'running');
  assert.equal(result[3].status, 'needs check');
});

test('catch queue prioritizes deadlines and keeps catches that still need reporting', () => {
  const result = catchQueue([
    entity('worker', { priority: 1 }),
    entity('reported', { status: 'done' }),
    entity('limited', { deadline: day(20), status: 'caught', next: 'Report at outpost' }),
  ]);
  assert.deepEqual(result.map(row => row.id), ['limited', 'worker']);
  assert.equal(result[0].next, 'Report at outpost');
});

test('a SQLite backup reopens with the same account and history', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'aniimo-tracker-test-'));
  const db = join(folder, 'tracker.sqlite');
  const tracker = new Tracker(db);
  let backup;
  t.after(() => {
    tracker.close();
    if (backup) {
      unlinkSync(backup);
      rmdirSync(dirname(backup));
    }
    unlinkSync(db);
    rmdirSync(folder);
  });
  tracker.record(batch('live', 12, record('account', 'main', { rvLevel: 12 })));
  backup = await tracker.saveBackup();
  const restored = new Tracker(backup);
  try {
    assert.deepEqual(restored.status(), tracker.status());
    assert.deepEqual(restored.history('account', 'main'), tracker.history('account', 'main'));
  } finally {
    restored.close();
  }
});

test('the CLI repeats a review using just the fields refreshed on the second pass', t => {
  const folder = mkdtempSync(join(tmpdir(), 'aniimo-cli-test-'));
  const db = join(folder, 'tracker.sqlite');
  t.after(() => {
    rmSync(db, { force: true });
    rmdirSync(folder);
  });
  const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url));
  function run(args, input) {
    return JSON.parse(execFileSync(process.execPath, [cli, ...args], {
      encoding: 'utf8',
      env: { ...process.env, ANIIMO_TRACKER_DB: db },
      input: input === undefined ? undefined : JSON.stringify(input),
    }));
  }

  run(['import', '-'], batch('first-pass', 11,
    record('aniimo', 'duplicate', ordinary),
    record('aniimo', 'keeper', { ...ordinary, rating: 'Elite' }),
    record('aniimo', 'sparkling', { ...ordinary, specialTags: ['Sparkling'] }),
    record('facility', 'field', { status: 'idle', awaitingMutation: true }),
    record('stock', 'ore', { count: 5 }),
    record('upgrade', 'rv', { status: 'planned', requirements: [{ item: 'ore', quantity: 8 }] }),
    record('catch', 'worker', { status: 'caught', next: 'Report at outpost' })));
  assert.deepEqual(run(['review']).items.map(item => item.id), ['duplicate']);
  assert.equal(run(['needs', 'rv']).items[0].missing, 3);
  assert.match(run(['production', 'field']).reason, /mutation/);
  assert.equal(run(['catches', 'worker']).next, 'Report at outpost');

  run(['import', '-'], batch('second-pass', 12,
    record('stock', 'ore', { count: 9 }),
    record('facility', 'field', { status: 'running' })));
  assert.equal(run(['needs', 'rv']).items[0].missing, 0);
  assert.equal(run(['production', 'field']).status, 'running');
  assert.equal(run(['show', 'aniimo', 'keeper']).fields.rating, 'Elite');
  assert.deepEqual(run(['history', 'stock', 'ore']).map(observation => observation.fields.count), [9, 5]);
});
