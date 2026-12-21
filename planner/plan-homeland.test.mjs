import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planHomeland } from './plan-homeland.mjs';

const sample = JSON.parse(readFileSync(new URL('./homeland-example.json', import.meta.url), 'utf8'));

test('preserves combat and unclassified copies across Production and Homebuilding', () => {
  const result = planHomeland(sample);
  assert.deepEqual(result.reserved, ['saved-slot-1', 'unknown-party-status', 'healer-1']);
  assert.deepEqual(result.teams[0].missingRoles, []);
  assert.equal(result.teams[0].hasAdvantage, true);
  assert.equal(result.production.headcount, 3);
  assert.deepEqual(result.wishstars.workerIds, ['spare-1']);
});

test('holds a future combat copy out of farm, Star, Homebuilding and worker evolution', () => {
  const input = structuredClone(sample);
  input.targets = [];
  const original = planHomeland(input);
  const futureCopy = {
    id: 'future-boss-substitute',
    reservation: 'spare',
    family: 'Celestis',
    abilities: { Earth: 4, Grass: 4, Hauling: 4, Water: 4, Dark: 4, Leisure: 4 },
    wishstarsPerDay: 500,
  };
  input.copies.push(futureCopy);
  input.protectedIds.push(futureCopy.id);
  input.evolutionPreviews.push({
    ...input.evolutionPreviews[0], id: 'future-copy-evolution', copyId: futureCopy.id,
  });

  const result = planHomeland(input);
  assert.ok(result.reserved.includes(futureCopy.id));
  assert.deepEqual(result.production, original.production);
  assert.deepEqual(result.wishstars, original.wishstars);
  assert.deepEqual(result.evolutions.filter(row => row.copyId !== futureCopy.id), original.evolutions);
  assert.equal(result.evolutions.find(row => row.copyId === futureCopy.id)?.status, 'copy_unavailable_for_production');
});

test('counts sequential roles once and refuses an overlapping second role', () => {
  const input = structuredClone(sample);
  input.jobs.find(job => job.id === 'bed-1/sow').start = 9;
  assert.equal(planHomeland(input).production.status, 'capacity_or_schedule_conflict');
  input.jobs.find(job => job.id === 'bed-1/sow').start = 10;
  assert.equal(planHomeland(input).evolutions[0].slotsSaved, 1);
});

test('keeps seed commitments above the floor, limits offers, and preserves unknowns', () => {
  const result = planHomeland(sample);
  assert.equal(result.seeds[0].shortfall, 32);
  assert.equal(result.seeds[0].purchase.remainingGap, 12);
  assert.equal(result.seeds[1].shortfall, null);
  assert.deepEqual(result.quotedSeedPurchases, { 'Home Coin': 240 });
});

test('caps collectible Wishstars to empty jar capacity and uses family for Star', () => {
  const input = structuredClone(sample);
  input.jar.fill = 490;
  assert.equal(planHomeland(input).wishstars.additionalCollectible, 10);
  input.copies.find(copy => copy.id === 'star-1').family = 'Other';
  assert.deepEqual(planHomeland(input).production.unstaffed, ['hammock/star']);
});
