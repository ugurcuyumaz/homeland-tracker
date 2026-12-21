import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requirements, staffingPlan } from './facility-staffing.mjs';
import { findForms, staffingCandidates } from './aniimo-evolutions.mjs';

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const reference = read('./aniimo-reference.json');
const catalog = read('../audits/2026-12-03/production-data.json');

test('catalogue reports duties and distinct recipe families, including Quick Pearl', () => {
  assert.equal(requirements(catalog).recipes.length, 263);
  assert.equal(requirements(catalog, 'Quick Formula: Pearl').recipes[0].family, 'Shelly');
  const star = requirements(catalog, 'Starfall Hammock').recipes.find(recipe => recipe.recipe === 'Star');
  assert.equal(star.family, 'Celestis');
  assert.equal(star.stages[0].ability, 'Leisure');
  assert.equal(star.stages[0].recommendedLevel, 3);
});

test('one multi-ability worker cannot take overlapping jobs and pending evidence stays provisional', () => {
  const snapshot = {
    observedAt: '2026-12-05T00:00:00Z',
    copies: [
      { id: 'combined', reservation: 'spare', abilities: { Water: 3, Hauling: 3 } },
      { id: 'hauler', reservation: 'spare', abilities: { Hauling: 3 } },
      { id: 'reserved', reservation: 'battle', abilities: { Water: 4, Hauling: 4 } },
    ],
    facilityWindows: [
      { id: 'water', facility: 'Farm Watering', liveMinimum: 2, start: 0, end: 5, evidence: 'frame-1' },
      { id: 'haul', facility: 'Warehouse Hauling', liveMinimum: 3, start: 2, end: 7, evidence: 'frame-2' },
    ],
  };
  assert.equal(staffingPlan(catalog, snapshot).production.headcount, 2);
  assert.equal(staffingPlan(catalog, snapshot).evidenceStatus, 'provisional');
  snapshot.facilityWindows[1].start = 5;
  assert.equal(staffingPlan(catalog, snapshot).production.headcount, 1);
});

test('worker catalogue keeps combat elements separate from actual ability ranks', () => {
  const result = findForms(reference, 'Stellarys');
  const rain = result.forms.find(form => form.form === 'Rainfall Form');
  const prismana = result.forms.find(form => form.form === 'Prismana Form');
  assert.deepEqual(rain.elements, ['Dark', 'Water']);
  assert.equal(rain.work.Water, 2);
  assert.equal(prismana.work.Leisure, 4);
  assert.equal(reference.forms.length, 263);
});

test('gap search can follow a multi-stage evolution and preserves reserved copies', () => {
  const results = staffingCandidates(reference, {
    gaps: [{ id: 'heat', abilities: { Fire: 3 } }],
    copies: [
      { id: 'spare-ember', formId: 1005100, reservation: 'spare', abilities: { Fire: 1 } },
      { id: 'protected-ember', formId: 1005100, reservation: 'spare', abilities: { Fire: 1 } },
    ],
    protectedIds: ['protected-ember'],
  })[0];
  assert.ok(results.evolutions.some(row => row.target.name === 'Scorchhowl' && row.steps.length === 2));
  assert.ok(results.evolutions.every(row => row.copyId === 'spare-ember'));
  assert.ok(results.referenceForms.every(row => !row.temporary));
});
