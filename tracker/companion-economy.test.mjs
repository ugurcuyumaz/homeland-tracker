import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeEconomy } from './companion-economy.mjs';
import { planShortages } from './workflows.mjs';

const at = '2026-11-15T12:33:08.867Z';
function row(id, fields) {
  return { id, fields, evidence: Object.fromEntries(Object.keys(fields).map(k => [k, { at }])) };
}

function snapshot(stock, upgrades) {
  return { stock, upgrades, needs: planShortages(upgrades, stock), production: [], facilities: [] };
}

const goal = (id, priority, requirements) => row(id, { status: 'planned', priority,
  requirements: Object.entries(requirements).map(([item, quantity]) => ({ item, quantity })),
});

test('RV15 observed bill expands material chains, preserving recipe-panel evidence', () => {
  const s = snapshot([
    row('laminated-beams', { count: 0 }), row('refined-ore', { count: 0 }),
    row('standard-planks', { count: 1569 }), row('rough-lumber', { count: 5312 }),
    row('sintered-ore-brick', { recipeAvailableCount: 1627 }),
  ], [goal('rv-15', 1, { 'laminated-beams': 390, 'refined-ore': 150 })]);
  const result = summarizeEconomy(s).goals[0];
  const [beams, ore] = result.materialPlans;
  assert.equal(beams.inputRequired, 3120);
  assert.equal(beams.fromAvailableInput, 196);
  assert.equal(beams.precursor.wanted, 1551);
  assert.equal(beams.precursor.supportedUnits, 664);
  assert.equal(beams.supportedUnits, 279);
  assert.equal(beams.remainingInputNeeded, 887);
  assert.equal(ore.fromAvailableInput, 150);
  assert.equal(ore.inputBasis, 'recipe panel');
  assert.equal(ore.inputAsOf, at);
});

test('direct bills and competing recipes cannot spend the same stock twice', () => {
  const s = snapshot([
    row('standard-planks', { count: 24 }), row('rough-lumber', { count: 0 }), row('laminated-beams', { count: 0 }),
  ], [goal('one', 1, { 'laminated-beams': 1 }), goal('two', 2, { 'laminated-beams': 2, 'standard-planks': 8 })]);
  assert.deepEqual(summarizeEconomy(s).goals.map(g => g.materialPlans[0].fromAvailableInput), [1, 1]);
});

test('unknown stock and unconfirmed sale prices remain distinguishable', () => {
  const s = snapshot([
    row('refined-ore', { count: 0 }), row('sintered-ore-brick', { count: null }),
    row('grapes', { count: 10509, directSellUnitPrice: null, unitPrice: 93, priceCurrency: 'Home Coins',
      priceEvidence: 'Warehouse item detail tooltip displayed Unit Price 93' }),
    row('sugarcane', { count: 18003, directSellUnitPrice: null, unitPrice: 81, priceCurrency: 'Home Coins',
      priceEvidence: 'Co-op Store > Raw Materials item panel; Sell Item quote displayed 81' }),
  ], [goal('rv-15', 1, { 'refined-ore': 150 })]);
  const result = summarizeEconomy(s);
  assert.equal(result.goals[0].materialPlans[0].fromAvailableInput, null);
  assert.deepEqual(result.market.map(({ item, basis }) => [item, basis]), [
    ['sugarcane', 'sell quote'], ['grapes', 'displayed unit price'],
  ]);
});
