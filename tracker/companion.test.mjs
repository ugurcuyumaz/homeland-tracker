import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tracker } from './store.mjs';

test('normal CLI returns only changed sections for a second read and exposes duplicate card sightings', t => {
  const temp = mkdtempSync(join(tmpdir(), 'aniimo-briefing-'));
  const database = join(temp, 'db.sqlite');
  const writer = new Tracker(database);
  t.after(() => {
    writer.close();
    rmSync(temp, {recursive:true, force:true});
  });
  function save(id, records) {
    writer.record({schemaVersion:1, id, observedAt:'2026-11-15T12:00:00.000Z', scope:id, source:'screen', records});
  }
  save('grid', [{kind:'roster-page', id:'storage-1', fields:{cards:[
    {slot:3,species:'Glacy',cp:21}, {slot:4,species:'Glacy',cp:21}, {slot:5,species:null,cp:30}
  ]}}]);
  const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url));
  function run(...args) {
    const out = execFileSync(process.execPath, [cli,'companion',...args], {encoding:'utf8', env:{...process.env, ANIIMO_TRACKER_DB:database}});
    return JSON.parse(out);
  }
  const first = run();
  assert.equal(first.changes.roster.recordedCardSightings, 3);
  assert.equal(first.changes.roster.unlabeledSightings, 1);
  assert.deepEqual(run('--since', first.cursor).changes, {});
  const search = run('roster','gLaCy');
  assert.deepEqual(search.items.map(x => x.slot), [3,4]);
  save('upgrade', [{kind:'upgrade',id:'u',fields:{label:'Example',status:'planned',requirements:[{item:'ore',quantity:1}]}}]);
  assert.deepEqual(Object.keys(run('--since', first.cursor).changes), ['lastGameObservation','materials']);
});
