import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { planHomeland } from './plan-homeland.mjs';

const stationsReference = 'https://aniimotools.dev/systems/homeland/stations/';
const recipesReference = 'https://aniimotools.dev/systems/recipes/';
const support = new Map([
  ['Crackle Generator', ['Lightning', 'Verify level, module and delivered watts.']],
  ['Heat Furnace', ['Fire', 'Verify the active temperature and the covered facilities.']],
  ['Cooling Unit', ['Ice', 'Verify the Cool/Freeze setting and its level requirement.']],
  ['Sunlamp', ['Light', 'Verify the active light coverage.']],
  ['Farm Watering', ['Water', 'Record staffed watering when applicable, including weather.']],
  ['Warehouse Hauling', ['Hauling', 'Record active pickup and confirmed delivery.']],
  ['Crackle Power Pole', [null, 'Electrical distribution. No resident job in the observed setup.']],
  ['Hatchinator', [null, 'Egg hatching. No resident job in the observed setup.']],
]);
const read = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const normalize = value => String(value ?? '').trim().toLowerCase();

export function requirements(catalog, query = '*') {
  const match = rows => rows.filter(row => query === '*' ||
    normalize([row.facility, row.recipe, row.family, row.ability].join(' ')).includes(normalize(query)));
  const recipes = catalog.recipes.map(row => {
    const pearlQuick = row.facility === 'Tidewhisper Sandcastle' && row.recipeName === 'Quick Formula: Pearl';
    return {
      facility: row.facility, recipe: row.recipeName, tier: row.facilityLevel, rv: row.minimumFacilityRV,
      family: pearlQuick ? 'Shelly' : row.family, electricSeconds: row.electricNominalSeconds,
      light: row.light, temperature: row.temperature, module: row.module,
      stages: row.workStages?.map((stage, index) => ({
        index, stage: stage.stage ?? null, ability: stage.ability, recommendedLevel: stage.recommendedLevel ?? null,
      })) ?? [],
      note: row.note,
      sources: pearlQuick ? [...new Set([...(row.sources ?? []), recipesReference])] : row.sources,
    };
  });
  const utility = [...support].map(([facility, [ability, note]]) => ({ facility, ability, note, source: stationsReference }));
  return { asOf: catalog.asOfUTC, recipes: match(recipes), support: match(utility) };
}

export function staffingPlan(catalog, input) {
  const indexed = requirements(catalog).recipes;
  const derived = [];
  const pending = new Set(input.pendingChecks ?? []);
  for (const window of input.facilityWindows ?? []) {
    const { id, facility, recipe, tier, stageIndex, start, end, liveMinimum, evidence } = window;
    if (!id || !facility) throw new Error('Provide job ID and facility.');
    let ability;
    let family;
    let recommendedLevel;
    if (support.has(facility)) {
      [ability] = support.get(facility);
      if (!ability) throw new Error(facility + ' has no worker job in the catalogue.');
    } else {
      const match = indexed.filter(row => row.facility === facility && row.recipe === recipe &&
        (tier === undefined || row.tier === tier));
      if (match.length !== 1) throw new Error('Select exactly one catalogue recipe and tier for ' + id);
      const stage = match[0].stages.find(row => row.index === stageIndex);
      if (!stage || !stage.ability) throw new Error('Select a catalogue stage for ' + id);
      ({ ability, recommendedLevel } = stage);
      ({ family } = match[0]);
    }
    const level = liveMinimum ?? recommendedLevel;
    if (!Number.isInteger(level) || level < 1 || level > 4) {
      pending.add('Read ability level for ' + id);
      continue;
    }
    if (liveMinimum == null || !evidence) pending.add('Verify live requirement and time window for ' + id);
    derived.push({ id, start, end, abilities: { [ability]: level }, family, evidence });
  }
  if (!input.coverage?.activeStations) pending.add('Reconcile active station coverage');
  if (!input.coverage?.busyCycle) pending.add('Measure a busy cycle and Warehouse receipts');
  if (!input.coverage?.reservations) pending.add('Reconcile reserved and verified spare copies');
  const plan = planHomeland({ ...input, jobs: [...(input.jobs ?? []), ...derived] });
  return { evidenceStatus: pending.size ? 'provisional' : 'observed_schedule', pending: [...pending], jobs: derived, ...plan };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode, file, arg] = process.argv.slice(2);
    if (!file || !['find', 'plan'].includes(mode) || (mode === 'plan' && !arg)) {
      throw new Error('Usage: facility-staffing.mjs find CATALOG.json QUERY | plan CATALOG.json OBSERVATIONS.json');
    }
    const catalog = read(file);
    const result = mode === 'find' ? requirements(catalog, arg) : staffingPlan(catalog, read(arg));
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
