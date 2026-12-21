// Shared view of the 263-recipe production catalog (audits/2026-12-03/production-data.json).
// Other planners use it to find recipes by output, tell raw materials from processed goods,
// and apply the published climate and light speed rules.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const defaultCatalogPath = fileURLToPath(new URL('../audits/2026-12-03/production-data.json', import.meta.url));
export const defaultPatchPath = fileURLToPath(new URL('./catalog-patches.json', import.meta.url));

// Facilities whose recipes take no processed input. Their outputs are raw materials.
export const rawFacilities = new Set([
  'Farmland', 'Woodland', 'Mine', 'Well', 'Nimbus Bed', 'Dewy House', 'Starfall Hammock',
  'Tidewhisper Sandcastle', 'Floral Windmill',
]);

// Light crops that still grow at 80% without a Sunlamp (aniimotools Sunlamp page, 16 Dec 2026).
const slowWithoutLight = new Set(['Frostpine Needles', 'Starfruit']);

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
}

export function loadCatalog(path = defaultCatalogPath, patchPath = defaultPatchPath) {
  const data = readJson(path);
  if (patchPath) applyPatches(data, readJson(patchPath).patches ?? []);
  return buildCatalog(data);
}

// Apply post-snapshot recipe changes. Each applied patch is noted on the recipe.
export function applyPatches(data, patches) {
  for (const patch of patches) {
    const rows = data.recipes.filter(row => row.recipeName === patch.recipe && (!patch.facility || row.facility === patch.facility));
    if (!rows.length) throw new Error('Catalog patch matches no recipe: ' + patch.recipe);
    for (const row of rows) {
      if (patch.replaceInput) {
        const input = row.inputs.find(item => item.name === patch.replaceInput.from);
        if (input) {
          input.name = patch.replaceInput.to;
          if (patch.replaceInput.quantity) input.quantity = patch.replaceInput.quantity;
        }
      }
      row.patchNote = patch.note ?? null;
    }
  }
  return data;
}

export function buildCatalog(data) {
  if (!Array.isArray(data?.recipes)) throw new Error('Catalog must contain a recipes array.');
  const recipes = data.recipes.map((row, index) => ({ ...row, key: recipeKey(row), index }));
  const byOutput = new Map();
  const ingredientOf = new Map();
  for (const recipe of recipes) {
    for (const output of recipe.outputs ?? []) {
      if (!byOutput.has(output.name)) byOutput.set(output.name, []);
      byOutput.get(output.name).push(recipe);
    }
    for (const input of recipe.inputs ?? []) {
      if (!ingredientOf.has(input.name)) ingredientOf.set(input.name, new Set());
      ingredientOf.get(input.name).add(recipe.outputs?.[0]?.name ?? recipe.recipeName);
    }
  }
  const prices = new Map();
  for (const recipe of recipes) {
    for (const output of recipe.outputs ?? []) {
      if (typeof output.coopHomeCoinPerUnit === 'number' && !prices.has(output.name)) {
        prices.set(output.name, output.coopHomeCoinPerUnit);
      }
    }
  }
  return { asOfUTC: data.asOfUTC, recipes, byOutput, ingredientOf, prices };
}

export function recipeKey(row) {
  return [row.facility, row.recipeName, row.facilityLevel, row.variant ?? ''].join(' / ');
}

export function isSeed(name) {
  return /\bseeds?$/i.test(name);
}

// A raw material is a seed or anything made by a field, mine, well or family producer.
export function isRawMaterial(catalog, name) {
  if (isSeed(name)) return true;
  const makers = catalog.byOutput.get(name) ?? [];
  return makers.length > 0 && makers.every(recipe => rawFacilities.has(recipe.facility));
}

export function isIngredient(catalog, name) {
  return (catalog.ingredientOf.get(name)?.size ?? 0) > 0;
}

// Seconds for one batch. Electric time applies only to workload recipes that publish one.
export function batchSeconds(recipe, { electric = false } = {}) {
  if (recipe.mode === 'zamanlı yetiştirme' || recipe.baseGrowSeconds) return recipe.baseGrowSeconds ?? null;
  if (electric && recipe.electricNominalSeconds) return recipe.electricNominalSeconds;
  return recipe.workerReferenceSeconds ?? recipe.electricNominalSeconds ?? null;
}

// Speed multiplier from the climate a bed actually receives.
// needs: recipe.temperature (-2..2 or null) and recipe.light ('zorunlu' or null).
// provided: { temperature: number|null, light: boolean }
// Published rule: one step short = 80%, two steps short = 50%. A crop under the opposite
// climate is treated as two steps short or worse (community observation), so it gets 50%.
// A light crop without light does not grow, except Frostpine Needles and Starfruit at 80%.
export function climateSpeed(recipe, provided = {}) {
  let speed = 1;
  const need = recipe.temperature;
  if (typeof need === 'number' && need !== 0) {
    const have = typeof provided.temperature === 'number' ? provided.temperature : 0;
    const opposite = have !== 0 && Math.sign(have) !== Math.sign(need);
    const missing = opposite ? 2 : Math.max(0, Math.abs(need) - Math.abs(have));
    speed *= missing === 0 ? 1 : missing === 1 ? 0.8 : 0.5;
  }
  if (recipe.light === 'zorunlu' && !provided.light) {
    const name = recipe.outputs?.[0]?.name;
    speed *= slowWithoutLight.has(name) ? 0.8 : 0;
  }
  return speed;
}

// Best recipe that makes an item, at or below the facility levels the player has.
// maxLevels: { Farmland: 7, ... }. Missing facility means "any level".
// Quick/High-Speed recipes need a module; pass modules: { 'Ecological Module': 7 } to allow them.
export function chooseRecipe(catalog, item, { maxLevels = {}, modules = {}, overrides = {}, electric = false, families = null } = {}) {
  const candidates = catalog.byOutput.get(item) ?? [];
  if (overrides[item]) {
    const forced = candidates.find(recipe => recipe.key === overrides[item] || recipe.recipeName === overrides[item]);
    if (!forced) throw new Error('Override not found for ' + item + ': ' + overrides[item]);
    return forced;
  }
  const usable = candidates.filter(recipe => {
    const cap = maxLevels[recipe.facility];
    if (cap != null && recipe.facilityLevel > cap) return false;
    if (recipe.module && (modules[recipe.module.name] ?? 0) < recipe.module.level) return false;
    if (recipe.family && families && !families.includes(recipe.family)) return false;
    return batchSeconds(recipe, { electric }) > 0;
  });
  const rate = recipe => {
    const output = recipe.outputs.find(row => row.name === item);
    return output.quantity / batchSeconds(recipe, { electric });
  };
  return usable.sort((a, b) => rate(b) - rate(a) || a.facilityLevel - b.facilityLevel)[0] ?? null;
}
