import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGuide, guidePath } from './build-recipe-guide.mjs';

test('guides/HOMELAND_RECIPES.md matches the catalog', () => {
  assert.equal(readFileSync(guidePath, 'utf8').replaceAll('\r\n', '\n'), buildGuide(), 'run: node planner/build-recipe-guide.mjs');
});

test('the guide lists family rules and applies catalog patches', () => {
  const guide = buildGuide();
  assert.match(guide, /\| Tidewhisper Sandcastle \| Pearl \| Shelly \| 3 \| Sherro \|/);
  assert.match(guide, /\| Agave Syrup \(changed 10 Dec\) \|[^|]*6 Natural Mineral Spring/);
});
