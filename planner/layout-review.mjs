import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { reviewProduction } from './production-review.mjs';

const verified = value => typeof value === 'string' && value.trim().length > 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
const level = value => count(value) && value > 0;
const hasRectangle = row => Number.isSafeInteger(row?.x) && Number.isSafeInteger(row?.y) &&
  level(row.width) && level(row.height) && Number.isSafeInteger(row.x + row.width) &&
  Number.isSafeInteger(row.y + row.height) && Number.isSafeInteger(row.width * row.height);

const evidenceChecks = {
  placement: 'Read Build fit, orientation and clear access for the changed footprints',
  utilities: 'Verify power, temperature, light, water, module, and local storage coverage',
  staffing: 'Verify simultaneous shifts, family levels, food, and combat reservations',
  inputSequence: 'Verify the first batch and the order in which intermediate inputs arrive',
  deliveries: 'Verify full cycles, Hauling, and actual Warehouse receipts',
  priorities: 'Verify orders, RV and event deadlines, demand, and protected stocks',
};

function intersectionArea(a, b) {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return width * height;
}

function readPlots(openPlots) {
  const plots = new Map();
  for (const plot of openPlots) {
    if (!verified(plot.id) || !hasRectangle(plot) || plots.has(plot.id) ||
        [...plots.values()].some(other => intersectionArea(plot, other) > 0)) {
      throw new Error('Use unique, non-overlapping rectangles for the unlocked plots.');
    }
    plots.set(plot.id, plot);
  }
  return plots;
}

function checkLayout(input, scenario, plots) {
  const pending = new Set(scenario.pendingChecks ?? []);
  const checks = scenario.evidence ?? {};
  if (!level(input.rvLevel) || !verified(input.rvEvidence)) pending.add('Read the current RV level in game');
  if (!plots.size || !verified(input.mapEvidence)) pending.add('Measure unlocked plot bounds on a common Build grid');
  for (const [key, request] of Object.entries(evidenceChecks)) {
    if (!verified(checks[key])) pending.add(request);
  }

  const sites = new Map();
  const totals = new Map();
  if (!scenario.footprints?.length) pending.add('Read all occupied footprints, including utilities and idle facilities');
  for (const site of scenario.footprints ?? []) {
    if (!verified(site.id) || sites.has(site.id) || !verified(site.type)) {
      throw new Error('Use unique physical IDs and facility types in ' + scenario.id);
    }
    sites.set(site.id, site);
    totals.set(site.type, (totals.get(site.type) ?? 0) + 1);
    if (site.minimumFacilityRV != null) {
      if (!level(site.minimumFacilityRV)) pending.add('Verify facility RV requirement for ' + site.id);
      else if (level(input.rvLevel) && site.minimumFacilityRV > input.rvLevel) {
        pending.add('Facility level is locked at current RV: ' + site.id);
      }
    }
    const plot = plots.get(site.plot);
    if (!plot) pending.add('Verify unlocked plot for ' + site.id);
    if (!hasRectangle(site)) {
      pending.add('Read the occupied tiles for ' + site.id);
      continue;
    }
    if (plot && !intersectionArea(plot, site)) pending.add('Check the declared plot for ' + site.id);
    const covered = [...plots.values()].reduce((area, zone) => area + intersectionArea(zone, site), 0);
    if (covered !== site.width * site.height) pending.add('Footprint outside unlocked plots: ' + site.id);
    for (const other of sites.values()) {
      if (other !== site && hasRectangle(other) && intersectionArea(other, site)) {
        pending.add('Footprints overlap: ' + other.id + ' / ' + site.id);
      }
    }
  }

  for (const [type, used] of totals) {
    const owned = input.ownedFacilities?.[type];
    const offered = scenario.extraFacilities?.[type] ?? 0;
    const cap = input.facilityLimits?.[type];
    if (!count(owned) || !count(offered)) pending.add('Verify the available count of ' + type);
    else if (used > owned + offered) pending.add('Facility count exceeds owned and verified acquisitions: ' + type);
    if (offered > 0 && (!verified(checks.acquisitions) || !count(cap) ||
        !count(scenario.oneTimeHomeCoin))) {
      pending.add('Verify RV limit, shop quote and investment for added ' + type);
    }
    if (count(cap) && used > cap) pending.add('Placement limit exceeded for ' + type);
  }

  for (const line of scenario.lines) {
    const site = sites.get(line.station);
    if (!site || site.plot !== line.plot) pending.add('Map the production line to its physical footprint: ' + line.station);
    if (!verified(line.recipe) || !level(site?.facilityLevel) || !level(line.recipeTier) || !level(line.minimumRecipeRV)) {
      pending.add('Verify facility level, exact recipe tier and RV requirement for ' + line.station);
    } else {
      if (line.recipeTier > site.facilityLevel) pending.add('Facility level is below recipe tier: ' + line.station);
      if (level(input.rvLevel) && line.minimumRecipeRV > input.rvLevel) pending.add('Recipe locked at current RV: ' + line.station);
    }
  }

  if (!Array.isArray(scenario.workerIds) || !Array.isArray(input.protectedIds) || !Array.isArray(input.spareIds)) {
    pending.add('List verified workers, combat and Explore IDs, and spare IDs');
  } else {
    const protectedIds = new Set(input.protectedIds);
    const spares = new Set(input.spareIds);
    for (const id of new Set(scenario.workerIds)) {
      if (!spares.has(id) || protectedIds.has(id)) pending.add('Worker is reserved or unverified: ' + id);
    }
  }
  if (!Array.isArray(input.seedIds)) pending.add('Identify all seed types affected by the plan');
  else for (const id of new Set(input.seedIds)) {
    if (!count(input.reserves?.[id]) || input.reserves[id] < 1000) pending.add('Set the 1,000 seed floor for ' + id);
  }

  return { scenario: { ...scenario, pendingChecks: [...pending] }, counts: Object.fromEntries(totals) };
}

export function reviewLayout(input) {
  const plots = readPlots(input.openPlots ?? []);
  const layouts = (input.scenarios ?? []).map(row => checkLayout(input, row, plots));
  const production = reviewProduction({ ...input, scenarios: layouts.map(row => row.scenario) });
  const comparable = production.comparableOrder;
  return {
    ...production,
    rvLevel: input.rvLevel ?? null,
    unlockedPlots: [...plots.keys()],
    measuredOrder: input.basis === 'live-measured' ? comparable : [],
    referenceOrder: input.basis === 'reference-estimate' ? comparable : [],
    scenarios: production.scenarios.map((result, index) => ({
      ...result, placedFacilityCounts: layouts[index].counts,
    })),
  };
}

export function recipeUnlocks(catalog, currentRV, targetRV = currentRV + 1) {
  if (!level(currentRV) || !level(targetRV) || targetRV < currentRV) {
    throw new Error('Provide positive current and target RV levels in order.');
  }
  const availableByFacility = new Map();
  const candidates = [];
  const unknown = [];
  for (const recipe of catalog.recipes) {
    const { facility, recipeName, facilityLevel, minimumFacilityRV: rv, module, variant } = recipe;
    const row = { facility, recipe: recipeName, tier: facilityLevel, rv: rv ?? null, module, variant };
    if (!level(rv)) unknown.push(row);
    else if (rv <= currentRV) availableByFacility.set(facility, (availableByFacility.get(facility) ?? 0) + 1);
    else if (rv <= targetRV) candidates.push(row);
  }
  return {
    catalogueDate: catalog.asOfUTC, currentRV, targetRV,
    recipeCountsWithinCurrentRV: Object.fromEntries(availableByFacility),
    newlyInScope: candidates.sort((a, b) => a.rv - b.rv || a.facility.localeCompare(b.facility)),
    rvUnverified: unknown,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [modeOrFile, file, currentRV, targetRV] = process.argv.slice(2);
    const read = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
    if (modeOrFile === 'unlocks' && currentRV) {
      console.log(JSON.stringify(recipeUnlocks(read(file), Number(currentRV), targetRV === undefined ? undefined : Number(targetRV)), null, 2));
    } else if (modeOrFile && !file) {
      console.log(JSON.stringify(reviewLayout(read(modeOrFile)), null, 2));
    } else {
      throw new Error('Usage: node planner/layout-review.mjs OBSERVATION.json | unlocks CATALOG.json CURRENT_RV [TARGET_RV]');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
