import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recipeUnlocks, reviewLayout } from './layout-review.mjs';

function observation() {
  const evidence = Object.fromEntries(
    ['placement', 'utilities', 'staffing', 'inputSequence', 'deliveries', 'priorities'].map(key => [key, 'fixture']),
  );
  const baseline = {
    id: 'existing', evidence, workerIds: ['worker'], operatingHomeCoin: 0, oneTimeHomeCoin: 0,
    footprints: [
      { id: 'mill', type: 'Mill', facilityLevel: 3, plot: '1', x: 0, y: 0, width: 2, height: 2 },
      { id: 'storage', type: 'Storage', facilityLevel: 1, plot: '1', x: 2, y: 2, width: 1, height: 2 },
    ],
    lines: [{
      station: 'mill', plot: '1', recipe: 'Example Flour', recipeTier: 3, minimumRecipeRV: 15,
      cycleMinutes: 20, firstDeliveryMinutes: 20, inputs: {}, delivered: { flour: 1 },
    }],
  };
  const closer = structuredClone(baseline);
  closer.id = 'closer';
  closer.oneTimeHomeCoin = 5;
  closer.footprints[0].x = 3;
  closer.lines[0].cycleMinutes = closer.lines[0].firstDeliveryMinutes = 10;
  return {
    observedAt: '2026-12-05T12:00:00Z', basis: 'live-measured', hours: 1,
    rvLevel: 16, rvEvidence: 'fixture', mapEvidence: 'fixture', baseline: baseline.id,
    openPlots: [
      { id: '1', x: 0, y: 0, width: 4, height: 4 },
      { id: '2', x: 4, y: 0, width: 4, height: 4 },
    ],
    ownedFacilities: { Mill: 1, Storage: 1 }, protectedIds: ['fighter'], spareIds: ['worker'],
    seedIds: ['grape-seed'], reserves: { 'grape-seed': 1000 }, opening: { 'grape-seed': 1000 },
    prices: { flour: { sell: true, unitHomeCoin: 10, maxUnits: 20 } }, scenarios: [baseline, closer],
  };
}

test('compares valid layout footprints, including a footprint across two unlocked parcels', () => {
  const result = reviewLayout(observation());
  assert.deepEqual(result.measuredOrder, ['closer', 'existing']);
  assert.deepEqual(result.scenarios[1].placedFacilityCounts, { Mill: 1, Storage: 1 });
  assert.equal(result.scenarios[1].homeCoinPerHour, 60);
  assert.equal(result.scenarios[1].netAfterInvestment, 55);
  assert.equal(result.scenarios[1].paybackHoursVsBaseline, 5 / 30);
});

test('rejects collisions, locked recipes, extra unowned facilities and reserved combat workers', () => {
  const input = observation();
  const candidate = input.scenarios[1];
  candidate.footprints.push(
    { id: 'other', type: 'Mill', facilityLevel: 2, minimumFacilityRV: 18, plot: '2', x: 4, y: 0, width: 5, height: 2 },
  );
  candidate.lines[0].minimumRecipeRV = 17;
  candidate.workerIds.push('fighter');
  const result = reviewLayout(input);
  assert.deepEqual(result.measuredOrder, ['existing']);
  const rejected = result.scenarios[1];
  assert.equal(rejected.homeCoinPerHour, null);
  for (const reason of [
    'Footprint outside unlocked plots: other',
    'Footprints overlap: mill / other',
    'Facility count exceeds owned and verified acquisitions: Mill',
    'Facility level is locked at current RV: other',
    'Recipe locked at current RV: mill',
    'Worker is reserved or unverified: fighter',
  ]) assert.ok(rejected.pending.includes(reason), reason);
});

test('keeps reference-only comparisons and checks missing delivery and seed floor', () => {
  const input = observation();
  input.basis = 'reference-estimate';
  const reference = reviewLayout(input);
  assert.deepEqual(reference.measuredOrder, []);
  assert.deepEqual(reference.referenceOrder, ['closer', 'existing']);
  delete input.scenarios[1].evidence.deliveries;
  input.reserves['grape-seed'] = 999;
  const partial = reviewLayout(input);
  assert.deepEqual(partial.referenceOrder, []);
  assert.ok(partial.scenarios[1].pending.includes('Verify full cycles, Hauling, and actual Warehouse receipts'));
  assert.ok(partial.scenarios[1].pending.includes('Set the 1,000 seed floor for grape-seed'));
});

test('lists only new recipe tiers between observed and planned RV levels', () => {
  const catalogue = { recipes: [
    { facility: 'Mill', recipeName: 'Existing', facilityLevel: 1, minimumFacilityRV: 14 },
    { facility: 'Mill', recipeName: 'Expansion', facilityLevel: 2, minimumFacilityRV: 17 },
    { facility: 'Mill', recipeName: 'Later', facilityLevel: 3, minimumFacilityRV: 21 },
    { facility: 'Mill', recipeName: 'Unknown', facilityLevel: 2, minimumFacilityRV: null },
  ] };
  const result = recipeUnlocks(catalogue, 16, 18);
  assert.deepEqual(result.recipeCountsWithinCurrentRV, { Mill: 1 });
  assert.deepEqual(result.newlyInScope.map(row => row.recipe), ['Expansion']);
  assert.deepEqual(result.rvUnverified.map(row => row.recipe), ['Unknown']);
});
