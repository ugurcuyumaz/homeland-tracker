import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewProduction } from './production-review.mjs';

const sample = JSON.parse(readFileSync(new URL('./production-example.json', import.meta.url), 'utf8'));

test('counts intermediate stock once and replenishes seeds at their reserve', () => {
  const result = reviewProduction(sample);
  const processing = result.scenarios[1];
  assert.deepEqual(result.comparableOrder, ['cookie-and-surplus', 'raw-sales']);
  assert.equal(processing.ledger.find(row => row.item === 'Coconut').sold, 0);
  assert.equal(processing.ledger.find(row => row.item === 'Shredded Coconut').sold, 12);
  assert.equal(processing.ledger.find(row => row.item === 'Coconut Seed').projectedEnd, 1000);
  assert.equal(processing.gainPerHourVsBaseline, 6570);
});

test('excludes a scenario with insufficient power or unknown consumption', () => {
  const draft = structuredClone(sample);
  delete draft.scenarios[1].lines[0].inputs;
  const result = reviewProduction(draft);
  assert.deepEqual(result.comparableOrder, ['raw-sales']);
  assert.match(result.scenarios[1].pending[0], /inputs for coconut-1/);
  assert.deepEqual(result.scenarios[2].pending, ['Power shortage on center: 20 W']);
});

test('quotes only new output within the sales cap and charges for reserved inputs', () => {
  const draft = structuredClone(sample);
  draft.opening['Coconut Cookie'] = 999;
  draft.prices['Coconut Cookie'].maxUnits = 10;
  draft.buy['Coconut Seed'].maxUnits = 23;
  const result = reviewProduction(draft);
  const processing = result.scenarios[1];
  assert.equal(processing.ledger.find(row => row.item === 'Coconut Cookie').sold, 10);
  assert.equal(processing.netAfterInvestment, null);
  assert.ok(processing.pending.includes('Purchase limit for Coconut Seed'));
});
