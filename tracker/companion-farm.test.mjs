import assert from 'node:assert/strict';
import test from 'node:test';
import { planFarm } from './companion-farm.mjs';

function woodworking() {
  return {
    stock: { log: 8, board: 0 },
    reserves: { log: 2 },
    goals: [{ item: 'board', target: 3, deadlineMinutes: 60 }],
    stations: [{ id: 'bench', busyMinutes: 0, outputSpace: 4, currentRecipe: null }],
    recipes: [{ id: 'saw', station: 'bench', inputs: { log: 2 }, item: 'board', quantity: 1, minutes: 5 }],
  };
}

function batches(plan, recipe) {
  return plan.actions.filter(action => action.recipe === recipe)
    .reduce((total, action) => total + action.batches, 0);
}

test('projects measured output, duration and net value without changing the snapshot', () => {
  const farm = woodworking();
  Object.assign(farm.recipes[0], { cost: 2, revenue: 7 });
  const original = structuredClone(farm);
  const result = planFarm(farm);
  assert.deepEqual(farm, original);
  assert.equal(batches(result, 'saw'), 3);
  assert.equal(result.actions[0].startMinute, 0);
  assert.equal(result.actions.at(-1).finishMinute, 15);
  assert.equal(result.actions.reduce((sum, action) => sum + action.netValue, 0), 15);
  assert.equal(result.goals[0].projected, 3);
  assert.equal(result.goals[0].shortfall, 0);
  assert.deepEqual(planFarm(farm), result);
  delete farm.recipes[0].revenue;
  assert.equal(planFarm(farm).actions[0].netValue, null);
});

test('competing orders cannot spend the same logs or use reserved logs', () => {
  const farm = woodworking();
  farm.stock.chip = 0;
  farm.goals.unshift({ item: 'chip', target: 3, deadlineMinutes: 90 });
  farm.recipes.push({ id: 'chip', station: 'bench', inputs: { log: 2 }, item: 'chip', quantity: 1, minutes: 1 });
  const result = planFarm(farm);
  assert.equal(batches(result, 'saw'), 3);
  assert.equal(batches(result, 'chip'), 0);
  const missing = result.goals.find(goal => goal.item === 'chip');
  assert.equal(missing.shortfall, 3);
  assert.ok(missing.reasons.length);
});

test('a change of production is suggested only when the observed setup differs', () => {
  const farm = woodworking();
  farm.stations[0].currentRecipe = 'saw';
  assert.equal(planFarm(farm).actions[0].switchRecipe, false);
  farm.stations[0].currentRecipe = 'chip';
  assert.equal(planFarm(farm).actions[0].switchRecipe, true);
  farm.stock.board = 3;
  assert.equal(planFarm(farm).actions.length, 0);
});

test('station availability, whole batches, output space and deadlines bound the queue', () => {
  const farm = woodworking();
  farm.stations[0].busyMinutes = 11;
  farm.goals[0].deadlineMinutes = 23;
  let result = planFarm(farm);
  assert.equal(batches(result, 'saw'), 2);
  assert.equal(result.actions[0].startMinute, 11);
  assert.ok(result.actions.at(-1).finishMinute <= 23);
  assert.equal(result.goals[0].shortfall, 1);
  farm.stations[0].outputSpace = 1;
  result = planFarm(farm);
  assert.equal(batches(result, 'saw'), 1);
  farm.goals[0].deadlineMinutes = 15;
  assert.equal(planFarm(farm).actions.length, 0);
});

test('unknown stock, station availability or recipe figures do not produce speculative actions', () => {
  for (const hide of [
    farm => { delete farm.stock.log; },
    farm => { farm.stock.log = null; },
    farm => { delete farm.stations[0].busyMinutes; },
    farm => { delete farm.stations[0].outputSpace; },
    farm => { farm.recipes[0].minutes = null; },
  ]) {
    const farm = woodworking();
    hide(farm);
    const result = planFarm(farm);
    assert.equal(result.actions.length, 0);
    assert.ok(result.goals[0].reasons.length || result.notes.length);
  }
});

test('multi-step plan produces prerequisites before consumption and honors shared station capacity', () => {
  const farm = woodworking();
  farm.stock.crate = 0;
  farm.goals = [{ item: 'crate', target: 2, deadlineMinutes: 60 }];
  farm.recipes.push({ id: 'box', station: 'bench', inputs: { board: 1 }, item: 'crate', quantity: 1, minutes: 3 });
  farm.stations[0].outputSpace = 4;
  const result = planFarm(farm);
  assert.equal(batches(result, 'saw'), 2);
  assert.equal(batches(result, 'box'), 2);
  assert.deepEqual(result.actions.map(action => [action.recipe, action.batches]), [
    ['saw', 2], ['box', 2],
  ]);
  let boards = 0;
  for (const action of result.actions) {
    boards += (action.recipe === 'saw' ? 1 : -1) * action.batches;
    assert.ok(boards >= 0);
  }
  assert.equal(result.goals[0].shortfall, 0);
  farm.stations[0].outputSpace = 1;
  assert.equal(batches(planFarm(farm), 'box'), 0);
});

test('a cycle with no initially available ingredients terminates without an action', () => {
  const farm = woodworking();
  farm.stock.log = 0;
  farm.reserves = {};
  farm.recipes.push({ id: 'recover', station: 'bench', inputs: { board: 1 }, item: 'log', quantity: 1, minutes: 2 });
  const result = planFarm(farm);
  assert.equal(result.actions.length, 0);
  assert.equal(result.goals[0].shortfall, 3);
  assert.ok(result.goals[0].reasons.length);
});

test('a seeded conversion cycle cannot consume capacity without making net progress', () => {
  const farm = woodworking();
  farm.stock = { board: 1, log: 0 };
  farm.reserves = {};
  farm.recipes[0].inputs.log = 1;
  farm.recipes.push({ id: 'recover', station: 'bench', inputs: { board: 1 }, item: 'log', quantity: 1, minutes: 2 });
  const result = planFarm(farm);
  assert.equal(result.actions.length, 0);
  assert.equal(result.goals[0].projected, 1);
});

test('placement requires comparable, repeatable savings that repay the move within the plan', () => {
  const farm = woodworking();
  const move = {
    station: 'bench', recipe: 'saw', from: 'A', to: 'B', destinationFree: true,
    conditions: 'same crew and material', currentCycles: [5, 5], candidateCycles: [3, 3],
    moveMinutes: 1,
  };
  farm.placements = [move];
  assert.equal(planFarm(farm).placements[0]?.to, 'B');
  for (const changes of [
    { conditions: '' }, { destinationFree: false }, { candidateCycles: [3] },
    { currentCycles: [4, 5], candidateCycles: [3, 4] }, { moveMinutes: 7 },
  ]) {
    farm.placements = [{ ...move, ...changes }];
    assert.equal(planFarm(farm).placements.length, 0);
  }
});

test('duplicate station IDs and negative ingredient costs are rejected', () => {
  const farm = woodworking();
  farm.stations.push({ ...farm.stations[0] });
  assert.throws(() => planFarm(farm));
  farm.stations.pop();
  farm.recipes[0].inputs.log = -1;
  assert.throws(() => planFarm(farm));
});

test('late intermediate outputs cannot retroactively meet an earlier deadline', () => {
  const farm = woodworking();
  farm.goals = [{ item: 'board', target: 1, deadlineMinutes: 1 }, { item: 'crate', target: 1, deadlineMinutes: 60 }];
  farm.stock.crate = 0;
  farm.recipes.push({ id: 'box', station: 'bench', inputs: { board: 1 }, item: 'crate', quantity: 1, minutes: 3 });
  const result = planFarm(farm);
  assert.equal(result.goals[0].shortfall, 1);
  assert.equal(result.goals[1].shortfall, 0);
});

test('equal-throughput recipes prefer the stronger observed margin', () => {
  const farm = woodworking();
  Object.assign(farm.recipes[0], { cost: 2, revenue: 7 });
  farm.recipes.push({ ...farm.recipes[0], id: 'efficient-saw', cost: 1 });
  assert.equal(planFarm(farm).actions[0].recipe, 'efficient-saw');
});
