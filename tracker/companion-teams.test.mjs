import assert from 'node:assert/strict';
import test from 'node:test';
import { planTeams } from './companion-teams.mjs';

const early = '2026-11-12T10:00:00.000Z';
const late = '2026-11-15T10:00:00.000Z';
const empty = () => ({ aniimos: [], pages: { details: [] }, needs: [], upgrades: [] });
const copy = (id, fields, at = early) => ({
  id, fields, asOf: late, evidence: Object.fromEntries(Object.keys(fields).map(field => [field, { at }])),
});
const page = (cards, at = early) => copy('storage-1', { cards }, at);

test('named sightings draft a team by skill fit and preserve their own evidence date', () => {
  const data = empty();
  data.pages.details.push(page([
    { slot: 1, species: null, cp: 9900 }, { slot: 2, species: 'Panpanta', cp: 5000 },
    { slot: 3, species: 'Irisalis', cp: 1 }, { slot: 4, species: 'Glacy', cp: 4 },
    { slot: 5, species: 'Somniwing', cp: 2 },
  ]));
  const plan = planTeams(data);
  assert.deepEqual(plan.slots.map(slot => slot.species), ['Irisalis', 'Somniwing', 'Glacy', 'Panpanta']);
  assert.equal(plan.slots[0].observedAt, early);
  assert.equal(plan.slots[0].copyId, null);
  assert.equal(plan.slots[0].slotOnPage, 3);
  assert.equal(plan.training[0].priority, 'lead first');
  assert.ok(plan.training.every(line => !line.budgets));
});

test('older page evidence after a release cannot supply a missing member', () => {
  const data = empty();
  data.aniimos.push(copy('g1', { species: 'Glacy', status: 'released' }, late));
  data.pages.details.push(page([{ slot: 1, species: 'Glacy' }]));
  assert.equal(planTeams(data).slots[2].species, null);
  data.pages.details[0] = page([{ slot: 1, species: 'Glacy' }], '2026-11-16T10:00:00.000Z');
  assert.equal(planTeams(data).slots[2].basis, 'named page sighting');
});

test('ambiguous duplicates and unmatched training or facility goals cannot inherit a budget', () => {
  const data = empty();
  data.aniimos = ['first', 'second'].map(id => copy(id, { species: 'Glacy', form: 'Basic', status: 'owned' }));
  data.upgrades = [copy('rv-15', { status: 'planned' }), copy('train-second', {
    status: 'planned', aniimoId: 'second', requirements: [{ item: 'coin', quantity: 5 }],
  })];
  data.needs = [{ id: 'train-second', items: [{ item: 'coin', allocated: 2, missing: 3 }] }];
  const ambiguous = planTeams(data);
  assert.equal(ambiguous.slots[2].copyId, null);
  assert.equal(ambiguous.training[0].budgets, undefined);
  data.aniimos.shift();
  const identified = planTeams(data);
  assert.equal(identified.slots[2].copyId, 'second');
  assert.deepEqual(identified.training[0].budgets, [{
    id: 'train-second', costObservedAt: early, budget: data.needs[0],
  }]);
});

test('an unsuitable known form and an ID that resembles a name do not establish a match', () => {
  const data = empty();
  data.aniimos.push(copy('party1-somniwing', { status: 'owned' }),
    copy('g1', { status: 'owned', form: 'Different', species: 'Glacy' }));
  data.pages.details.push(page([{ slot: 4, species: 'Leafy' }]));
  const plan = planTeams(data);
  assert.equal(plan.slots[1].species, 'Leafy');
  assert.equal(plan.slots[2].species, null);
  assert.equal(plan.training.length, 1);
});

test('reconstruct the saved party in recorded order from the original screen batch', () => {
  const data = empty();
  data.aniimos = ['Pawney', 'Magmarex', 'Scorchhowl', 'Sparki'].map((species, index) => {
    const member = copy(species, { species, status: 'owned', party: 1, partySlot: index + 1 });
    for (const field of ['party', 'partySlot']) member.evidence[field] = {
      batch: 'reconciled-party', at: early, reference: 'Aniimo > Combat > Battle Party 1',
    };
    return member;
  }).reverse();
  data.aniimos.push(copy('formerly-party', { party: null, partySlot: null, species: 'Panpanta' }));
  const battle = planTeams(data).savedBattle;
  assert.equal(battle.coverage, 'all four in one observation');
  assert.deepEqual(battle.slots.map(slot => slot.species), ['Pawney', 'Magmarex', 'Scorchhowl', 'Sparki']);
  assert.equal(battle.slots[0].observedAt, early);
  data.aniimos[0].evidence.partySlot.batch = 'individual-recheck';
  assert.equal(planTeams(data).savedBattle.coverage, 'assembled from separate observations');
});

test('show unresolved slots and avoid assigning unplaced, released or conflicting copies', () => {
  const data = empty();
  data.aniimos = [
    copy('a', { species: 'Pawney', party: 1, partySlot: 1, status: 'owned' }),
    copy('b', { species: 'Sparki', party: 1, partySlot: 1, status: 'owned' }),
    copy('c', { species: 'Magmarex', party: 1, partySlot: 2, status: 'released' }),
    copy('d', { species: 'Magmarex', roles: ['combat-party'], status: 'owned' }),
    copy('e', { party: 1, partySlot: 4, status: 'owned' }),
  ];
  const battle = planTeams(data).savedBattle;
  assert.equal(battle.coverage, 'partial or conflicting');
  assert.deepEqual(battle.slots.map(row => row.state), ['conflict', 'unobserved', 'unobserved', 'identity incomplete']);
  assert.deepEqual(battle.slots[0].copyIds, ['a', 'b']);
});
