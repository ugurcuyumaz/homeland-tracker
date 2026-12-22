import test from 'node:test';
import assert from 'node:assert/strict';
import { batchSeconds, chooseRecipe, climateSpeed, isIngredient, isRawMaterial, loadCatalog } from './catalog.mjs';
import { expandDemand, rankCrops, rankRecipes } from './demand-chain.mjs';
import { adviseSales } from './sell-advisor.mjs';
import { checkLayout, planLayout, renderSvg } from './farm-layout.mjs';
import { readJson } from './catalog.mjs';

const catalog = loadCatalog();

test('catalog tells raw materials from processed ingredients', () => {
  assert.equal(isRawMaterial(catalog, 'Strawberry'), true);
  assert.equal(isRawMaterial(catalog, 'Strawberry Seed'), true);
  assert.equal(isRawMaterial(catalog, 'Quartz Ore'), true);
  assert.equal(isRawMaterial(catalog, 'Dried Cranberries'), false);
  assert.equal(isIngredient(catalog, 'Dried Cranberries'), true);
  assert.equal(isIngredient(catalog, 'Cranberry Chocolate'), false);
});

test('climate speed follows the published 80% / 50% / no-light rules', () => {
  const cranberry = chooseRecipe(catalog, 'Cranberry', { maxLevels: { Farmland: 7 } });
  assert.equal(climateSpeed(cranberry, { temperature: -2 }), 1);
  assert.equal(climateSpeed(cranberry, { temperature: -1 }), 0.8);
  assert.equal(climateSpeed(cranberry, {}), 0.5);
  assert.equal(climateSpeed(cranberry, { temperature: 2 }), 0.5);
  const grapes = chooseRecipe(catalog, 'Grapes', {});
  assert.equal(climateSpeed(grapes, {}), 0);
  assert.equal(climateSpeed(grapes, { light: true }), 1);
  assert.equal(climateSpeed({ light: 'required', outputs: [{ name: 'Frostpine Needles' }] }, {}), 0.8);
});

test('recipe choice respects facility level and module gates', () => {
  const plain = chooseRecipe(catalog, 'Strawberry', { maxLevels: { Farmland: 7 } });
  assert.equal(plain.outputs[0].quantity, 8);
  const quick = chooseRecipe(catalog, 'Strawberry', { maxLevels: { Farmland: 7 }, modules: { 'Ecological Module': 7 } });
  assert.equal(quick.outputs[0].quantity, 26);
  assert.equal(chooseRecipe(catalog, 'Cranberry', { maxLevels: { Farmland: 6 } }), null);
  assert.equal(batchSeconds(quick), 2400);
});

test('demand expands Cranberry Chocolate down to fields, trees and wells', () => {
  const plan = expandDemand(catalog, {
    targets: [{ item: 'Cranberry Chocolate', perHour: 6 }],
    maxLevels: { Farmland: 7, Woodland: 6 },
    climate: { Cranberry: { temperature: -2 }, Cocoa: { temperature: 2 } },
    stock: { 'Milled Rice': 1 },
    owned: { Well: 2 },
  });
  const line = name => plan.lines.find(row => row.recipe === name);
  assert.equal(line('Cranberry').copiesNeeded, 4);
  assert.equal(line('Cocoa + Wood Block').copiesNeeded, 4);
  assert.equal(line('Cranberry Chocolate').copiesNeeded, 0.68);
  assert.ok(plan.bottlenecks.some(row => row.facility === 'Well'));
  assert.equal(plan.raw.find(row => row.item === 'Milled Rice').hours, 0.1);
});

test('missing climate doubles the beds needed', () => {
  const plan = expandDemand(catalog, { targets: [{ item: 'Cranberry', perHour: 42 }], maxLevels: { Farmland: 7 } });
  assert.equal(plan.lines[0].copiesNeeded, 8);
});

test('recipe and crop rankings return sorted values', () => {
  const stove = rankRecipes(catalog, { facility: 'Blazing Stove', limit: 5 });
  assert.ok(stove.length > 0);
  for (let i = 1; i < stove.length; i++) assert.ok(stove[i - 1].valueAddedPerHour >= stove[i].valueAddedPerHour);
  const bare = rankCrops(catalog, { maxLevels: { Farmland: 7 } });
  assert.equal(bare[0].item, 'Premium Wheat');
  const crops = rankCrops(catalog, { maxLevels: { Farmland: 7 }, climate: { Cranberry: { temperature: -2 } } });
  assert.equal(crops[0].item, 'Cranberry');
  assert.ok(crops.find(row => row.item === 'Grapes').coinPerHour === 0);
});

test('sale advice never sells raw materials or ingredients and keeps 50', () => {
  const advice = adviseSales(catalog, {
    Strawberry: 9000, 'Dried Cranberries': 900, 'Cranberry Chocolate': 230, 'Pine Needle Wreath': 500,
    'Rubber Duck': 40, 'Mystery Thing': 99,
  });
  const row = name => [...advice.sales, ...advice.kept].find(r => r.item === name);
  assert.equal(row('Strawberry').status, 'keep');
  assert.equal(row('Dried Cranberries').status, 'keep');
  assert.equal(row('Pine Needle Wreath').status, 'keep');
  assert.equal(row('Mystery Thing').status, 'keep');
  assert.equal(row('Rubber Duck').status, 'keep');
  assert.equal(row('Cranberry Chocolate').sell, 180);
  assert.equal(advice.totalRevenue, 180 * 13480);
  assert.throws(() => adviseSales(catalog, {}, { reserve: 20 }));
});

test('layout keeps every climate bed in range of its unit', () => {
  const result = planLayout(catalog, readJson(new URL('./farm-layout-example.json', import.meta.url)));
  assert.equal(result.check.bedsTotal, 44);
  assert.equal(result.check.bedsAtFullSpeed, 44);
  assert.deepEqual(result.check.problems, []);
  assert.ok(result.units.filter(u => u.type === 'Cooling Unit').length <= 3);
  assert.ok(result.map.includes('C'));
  assert.match(renderSvg(result), /^<svg/);
});

test('layout reports beds it cannot cover when units run out', () => {
  const result = planLayout(catalog, {
    plots: [{ id: 'P1', x: 0, y: 0, width: 30, height: 12 }],
    units: { 'Cooling Unit': 0 },
    beds: [{ crop: 'Strawberry', count: 2 }],
  });
  assert.equal(result.check.bedsAtFullSpeed, 0);
  assert.equal(result.warnings.length, 1);
});

test('layout check flags opposite climate and overlap in a measured layout', () => {
  const check = checkLayout({
    range: 9,
    plots: [{ id: 'P1', x: 0, y: 0, width: 20, height: 20 }],
    units: [{ type: 'Heat Furnace', x: 0, y: 0, width: 2, height: 2, temperature: 2 }],
    beds: [
      { crop: 'Strawberry', x: 2, y: 0, width: 3, height: 3, needs: { temperature: -1, light: false } },
      { crop: 'Wheat', x: 3, y: 1, width: 3, height: 3, needs: { temperature: null, light: false } },
    ],
  });
  assert.equal(check.beds[0].speed, 0.5);
  assert.ok(check.problems.some(text => text.startsWith('Overlap')));
});

test('post-snapshot patch moves Agave Syrup to Natural Mineral Spring', () => {
  const syrup = catalog.byOutput.get('Agave Syrup')[0];
  assert.ok(syrup.inputs.some(row => row.name === 'Natural Mineral Spring'));
  assert.ok(!syrup.inputs.some(row => row.name === 'Plain Fresh Water'));
});
