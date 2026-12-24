// Work out what a one-off build or RV upgrade still needs: batches per step, raw materials and
// machine hours, after using up the stock you already have at every step of the chain.
//   node planner/upgrade-materials.mjs planner/upgrade-example.json
// Input:
//   targets: [{ item, quantity }]   what the upgrade asks for (stock of these counts too)
//   stock: { item: count }          finished parts, half-made parts and raw materials
//   machines: { facility: count }   default 1 each
//   electric: true uses electric batch times; powerRate is the supply rate on the generator
//     screen (1 = 100%). In game a rate above 100% speeds electric machines up, to 120% at most.
//   incomePerHour: { item: count }  raw material you gather per hour, to see what you wait for
import { pathToFileURL } from 'node:url';
import { batchSeconds, chooseRecipe, loadCatalog, rawFacilities, readJson } from './catalog.mjs';

const MAX_POWER_RATE = 1.2;
const round = (value) => Math.round(value * 10) / 10;
const add = (map, key, value) => map.set(key, (map.get(key) ?? 0) + value);

export function upgradeMaterials(catalog, input) {
  const { targets = [], stock = {}, machines = {}, incomePerHour = {}, electric = false, powerRate = 1 } = input;
  if (!targets.length) throw new Error('Give at least one target: { "item": "...", "quantity": 400 }.');
  if (!(powerRate > 0)) throw new Error('powerRate must be above 0 (1 = 100%).');
  const recipeOf = (item) => {
    const recipe = chooseRecipe(catalog, item, { maxLevels: input.maxLevels, electric });
    return recipe && !rawFacilities.has(recipe.facility) ? recipe : null;
  };

  // Order items so that each one comes before its ingredients. Demand for a shared part is then
  // complete before its stock is used and its batches are rounded up.
  const order = [];
  const visit = (item, path) => {
    if (path.includes(item)) throw new Error('Recipe loop: ' + [...path, item].join(' -> '));
    if (order.includes(item)) return;
    for (const part of recipeOf(item)?.inputs ?? []) visit(part.name, [...path, item]);
    order.push(item);
  };
  const demand = new Map();
  for (const { item, quantity } of targets) {
    if (typeof item !== 'string' || !(quantity > 0)) throw new Error('Each target needs an item and a positive quantity.');
    visit(item, []);
    add(demand, item, quantity);
  }

  const steps = [];
  const raw = [];
  for (const item of order.reverse()) {
    const needed = demand.get(item) ?? 0;
    if (!needed) continue;
    const have = stock[item] ?? 0;
    const missing = Math.max(0, needed - have);
    const recipe = recipeOf(item);
    if (!recipe) {
      const income = incomePerHour[item];
      raw.push({ item, needed, stock: have, missing, hoursToGather: missing === 0 ? 0 : income > 0 ? round(missing / income) : null });
      continue;
    }
    const batches = Math.ceil(missing / recipe.outputs.find((o) => o.name === item).quantity);
    for (const part of recipe.inputs) add(demand, part.name, batches * part.quantity);
    const onPower = electric && recipe.electricNominalSeconds;
    const seconds = batchSeconds(recipe, { electric }) / (onPower ? Math.min(powerRate, MAX_POWER_RATE) : 1);
    steps.push({ item, facility: recipe.facility, facilityLevel: recipe.facilityLevel, needed, stock: have, missing, batches, machineHours: round(batches * seconds / 3600) });
  }

  const facilities = {};
  for (const step of steps) {
    const row = facilities[step.facility] ??= { machines: machines[step.facility] ?? 1, machineHours: 0 };
    row.machineHours = round(row.machineHours + step.machineHours);
  }
  // Best case: every machine busy all the time and no step waiting for the one below it.
  for (const row of Object.values(facilities)) row.hours = round(row.machineHours / row.machines);
  return { steps, raw, facilities };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file] = process.argv.slice(2);
  if (!file) {
    console.error('Usage: node planner/upgrade-materials.mjs INPUT.json');
    process.exitCode = 1;
  } else console.log(JSON.stringify(upgradeMaterials(loadCatalog(), readJson(file)), null, 2));
}
