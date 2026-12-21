// Plan production backward from the goods you want per hour.
// 1. Pick the end products (or let rankRecipes pick the best per facility).
// 2. Expand every input to the raw crops, ores and water it needs.
// 3. Report facility copies, field and tree counts, stock runway and bottlenecks.
import { pathToFileURL } from 'node:url';
import { batchSeconds, chooseRecipe, climateSpeed, isRawMaterial, isSeed, loadCatalog, rawFacilities, readJson } from './catalog.mjs';

const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const add = (map, key, value) => map.set(key, (map.get(key) ?? 0) + value);
const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

export function expandDemand(catalog, input) {
  const { targets = [], stock = {}, owned = {}, climate = {}, electric = false } = input;
  if (!targets.length) throw new Error('Give at least one target: { "item": "...", "perHour": 6 }.');
  const options = { maxLevels: input.maxLevels, modules: input.modules, overrides: input.overrides, electric, families: input.families };
  const recipes = new Map();
  const raw = new Map();
  const missing = new Set();
  const demand = new Map();

  function need(item, perHour, path) {
    if (path.includes(item)) throw new Error('Recipe loop: ' + [...path, item].join(' -> '));
    add(demand, item, perHour);
    if (isSeed(item)) return add(raw, item, perHour);
    const recipe = chooseRecipe(catalog, item, options);
    if (!recipe) {
      missing.add(item);
      return add(raw, item, perHour);
    }
    const output = recipe.outputs.find(row => row.name === item);
    const batches = perHour / output.quantity;
    const row = recipes.get(recipe.key) ?? { recipe, batchesPerHour: 0, produces: new Map() };
    row.batchesPerHour += batches;
    add(row.produces, item, perHour);
    recipes.set(recipe.key, row);
    if (rawFacilities.has(recipe.facility)) add(raw, item, perHour);
    for (const ingredient of recipe.inputs ?? []) need(ingredient.name, batches * ingredient.quantity, [...path, item]);
  }

  for (const target of targets) {
    if (typeof target.item !== 'string' || !positive(target.perHour)) throw new Error('Each target needs an item and a positive perHour.');
    need(target.item, target.perHour, []);
  }

  const facilities = new Map();
  const lines = [...recipes.values()].map(({ recipe, batchesPerHour, produces }) => {
    const seconds = batchSeconds(recipe, { electric });
    const provided = climate[recipe.outputs[0].name] ?? climate[recipe.facility] ?? {};
    const speed = climateSpeed(recipe, provided);
    const copies = speed > 0 ? batchesPerHour * seconds / 3600 / speed : Infinity;
    add(facilities, recipe.facility, copies);
    return {
      facility: recipe.facility, level: recipe.facilityLevel, recipe: recipe.recipeName,
      produces: Object.fromEntries([...produces].map(([name, value]) => [name, round(value)])),
      batchesPerHour: round(batchesPerHour, 3), batchMinutes: round(seconds / 60), climateSpeed: speed,
      copiesNeeded: round(copies), conditions: conditionText(recipe),
    };
  }).sort((a, b) => a.facility.localeCompare(b.facility) || b.copiesNeeded - a.copiesNeeded);

  const watched = [...demand].filter(([item]) => raw.has(item) || stock[item] != null);
  const runway = watched.map(([item, perHour]) => {
    const have = stock[item];
    return { item, perHour: round(perHour), stock: have ?? null, hours: have == null ? null : round(have / perHour, 1) };
  }).sort((a, b) => (a.hours ?? Infinity) - (b.hours ?? Infinity));

  const bottlenecks = [];
  for (const [facility, copies] of facilities) {
    const have = owned[facility];
    if (have != null && copies > have) bottlenecks.push({ facility, needed: round(copies), owned: have });
  }
  for (const line of lines) {
    if (line.climateSpeed === 0) bottlenecks.push({ facility: line.facility, recipe: line.recipe, reason: 'needs light (Sunlamp) to grow' });
  }

  return {
    lines,
    facilities: Object.fromEntries([...facilities].map(([name, copies]) => [name, { copiesNeeded: round(copies), owned: owned[name] ?? null }])),
    raw: runway,
    bottlenecks,
    unknownInputs: [...missing],
  };
}

function conditionText(recipe) {
  const parts = [];
  if (typeof recipe.temperature === 'number') parts.push((recipe.temperature > 0 ? '+' : '') + recipe.temperature + ' temperature');
  if (recipe.light) parts.push('light');
  if (recipe.family) parts.push('family ' + recipe.family);
  if (recipe.module) parts.push(recipe.module.name + ' Lv' + recipe.module.level);
  return parts;
}

// Value added per facility-hour: (output value - value of inputs if sold instead) / batch hours.
// Use it to pick the end product for each processing facility (step 1 of the plan).
export function rankRecipes(catalog, { facility, maxLevels = {}, prices = {}, electric = false, limit = 10, includeEvent = false } = {}) {
  const price = name => prices[name] ?? catalog.prices.get(name) ?? null;
  return catalog.recipes
    .filter(recipe => (!facility || recipe.facility === facility) && !rawFacilities.has(recipe.facility))
    .filter(recipe => maxLevels[recipe.facility] == null || recipe.facilityLevel <= maxLevels[recipe.facility])
    .filter(recipe => includeEvent || !recipe.seasonWindowUTC)
    .map(recipe => {
      const seconds = batchSeconds(recipe, { electric });
      const outputValue = recipe.outputs.reduce((sum, row) => sum + (price(row.name) ?? 0) * row.quantity, 0);
      const unpriced = recipe.inputs.filter(row => price(row.name) == null).map(row => row.name);
      const inputValue = recipe.inputs.reduce((sum, row) => sum + (price(row.name) ?? 0) * row.quantity, 0);
      return {
        facility: recipe.facility, level: recipe.facilityLevel, recipe: recipe.recipeName,
        output: recipe.outputs[0]?.name, outputValue, inputValue,
        valueAddedPerHour: seconds ? Math.round((outputValue - inputValue) * 3600 / seconds) : null,
        grossPerHour: seconds ? Math.round(outputValue * 3600 / seconds) : null,
        unpricedInputs: unpriced, usesWater: recipe.inputs.some(row => /water|spring/i.test(row.name)),
      };
    })
    .filter(row => row.valueAddedPerHour != null && row.outputValue > 0)
    .sort((a, b) => b.valueAddedPerHour - a.valueAddedPerHour)
    .slice(0, limit);
}

// Raw crops ranked by Home Coin per bed-hour at the best level you own, with climate applied.
export function rankCrops(catalog, { facility = 'Farmland', maxLevels = {}, modules = {}, climate = {} } = {}) {
  const seen = new Map();
  for (const recipe of catalog.recipes) {
    if (recipe.facility !== facility) continue;
    const item = recipe.outputs[0].name;
    if (seen.has(item)) continue;
    const best = chooseRecipe(catalog, item, { maxLevels, modules });
    if (!best || best.facility !== facility) continue;
    const seconds = batchSeconds(best);
    const unit = catalog.prices.get(item);
    if (!seconds || unit == null) continue;
    const speed = climateSpeed(best, climate[item] ?? {});
    seen.set(item, {
      item, level: best.facilityLevel, recipe: best.recipeName, perBatch: best.outputs[0].quantity,
      perHour: round(best.outputs[0].quantity * 3600 / seconds * speed, 1),
      coinPerHour: Math.round(best.outputs[0].quantity * unit * 3600 / seconds * speed),
      needs: conditionText(best), raw: isRawMaterial(catalog, item),
    });
  }
  return [...seen.values()].sort((a, b) => b.coinPerHour - a.coinPerHour);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [command, file] = process.argv.slice(2);
  const catalog = loadCatalog();
  if (command === 'expand' && file) console.log(JSON.stringify(expandDemand(catalog, readJson(file)), null, 2));
  else if (command === 'rank') console.log(JSON.stringify(rankRecipes(catalog, file ? readJson(file) : {}), null, 2));
  else if (command === 'crops') console.log(JSON.stringify(rankCrops(catalog, file ? readJson(file) : {}), null, 2));
  else {
    console.error('Usage: node planner/demand-chain.mjs expand INPUT.json | rank [OPTIONS.json] | crops [OPTIONS.json]');
    process.exitCode = 1;
  }
}
