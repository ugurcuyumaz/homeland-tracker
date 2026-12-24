import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog, readJson } from './catalog.mjs';
import { upgradeMaterials } from './upgrade-materials.mjs';

const catalog = loadCatalog();
const step = (plan, item) => plan.steps.find((s) => s.item === item);

test('uses the stock at every step before going down the chain', () => {
  const plan = upgradeMaterials(catalog, {
    targets: [{ item: 'Densified Timber Component', quantity: 10 }],
    stock: { 'Densified Timber Component': 4, 'Laminated Beams': 4, 'Standard Planks': 100, 'Wood Block': 1000 },
    machines: { 'Woodworking Bench': 2 }, electric: true, incomePerHour: { 'Wood Block': 1000 },
  });
  // 6 missing -> 24 beams, 20 missing -> 160 planks, 60 missing -> 480 lumber -> 3,840 wood.
  assert.deepEqual(plan.steps.map((s) => [s.item, s.batches]), [['Densified Timber Component', 6], ['Laminated Beams', 20], ['Standard Planks', 60], ['Rough Lumber', 480]]);
  assert.deepEqual(plan.raw, [{ item: 'Wood Block', needed: 3840, stock: 1000, missing: 2840, hoursToGather: 2.8 }]);
  const bench = plan.facilities['Woodworking Bench'];
  assert.ok(Math.abs(bench.machineHours - 566 * 27 / 3600) < 0.2);
  assert.ok(Math.abs(bench.hours - bench.machineHours / 2) < 0.1);
});

test('adds up a part that two targets share before using its stock', () => {
  const plan = upgradeMaterials(catalog, {
    targets: [{ item: 'Standard Planks', quantity: 10 }, { item: 'Laminated Beams', quantity: 1 }], stock: { 'Standard Planks': 18 },
  });
  assert.equal(step(plan, 'Standard Planks').needed, 18);
  assert.equal(step(plan, 'Standard Planks').batches, 0);
  assert.equal(plan.raw.length, 0);
});

test('power above 100% speeds electric machines up, to 120% at most', () => {
  const hours = (powerRate, electric = true) => upgradeMaterials(catalog, { targets: [{ item: 'Rough Lumber', quantity: 4000 }], electric, powerRate }).facilities['Woodworking Bench'].machineHours;
  assert.equal(hours(1), 30);
  assert.equal(hours(1.2), 25);
  assert.equal(hours(2), 25);
  assert.equal(hours(2, false), hours(1, false), 'worker time does not depend on power');
});

test('a finished target needs nothing, bad input is refused, and the example runs', () => {
  const done = upgradeMaterials(catalog, { targets: [{ item: 'Refined Ore', quantity: 5 }], stock: { 'Refined Ore': 9 } });
  assert.equal(done.steps[0].batches, 0);
  assert.equal(done.raw.length, 0);
  assert.throws(() => upgradeMaterials(catalog, {}), /at least one target/);
  assert.throws(() => upgradeMaterials(catalog, { targets: [{ item: 'Refined Ore' }] }), /positive quantity/);
  const example = upgradeMaterials(catalog, readJson(new URL('./upgrade-example.json', import.meta.url)));
  assert.equal(example.steps.length, 8);
  assert.deepEqual(example.raw.map((r) => r.item).sort(), ['Mineral Sand', 'Wood Block']);
});
