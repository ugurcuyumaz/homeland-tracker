import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const read = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const amount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const getKey = recipe => [recipe.facility, recipe.recipeName, recipe.facilityLevel, recipe.variant ?? ''].join(' / ');
const add = (map, key, quantity) => map.set(key, (map.get(key) ?? 0) + quantity);

function catalogue(catalog, query) {
  const match = query.toLowerCase();
  return catalog.recipes.filter(row => getKey(row).toLowerCase().includes(match)).map(row => ({
    key: getKey(row), unlockRV: row.minimumFacilityRV, inputs: row.inputs, outputs: row.outputs,
    baseGrowSeconds: row.baseGrowSeconds, wateringReductionSeconds: row.wateringReductionSeconds,
    workerReferenceSeconds: row.workerReferenceSeconds, electricNominalSeconds: row.electricNominalSeconds,
    facilityConditions: { family: row.family, module: row.module, temperature: row.temperature, light: row.light },
    workStages: row.workStages, season: row.seasonWindowUTC, note: row.note, sources: row.sources,
  }));
}

export function reviewProduction(input) {
  const { observedAt, hours, basis, prices = {}, buy = {}, opening = {}, reserves = {}, scenarios = [] } = input;
  if (!Number.isFinite(Date.parse(observedAt)) || !amount(hours) || hours <= 0) {
    throw new Error('Provide an observation date and a positive comparison period in hours.');
  }
  if (!['live-measured', 'reference-estimate'].includes(basis)) throw new Error('Provide the common evidence basis.');
  if (new Set(scenarios.map(row => row.id)).size !== scenarios.length || scenarios.some(row => !row.id)) {
    throw new Error('Name each scenario with a unique ID.');
  }
  for (const [label, values] of Object.entries({ opening, reserves })) {
    for (const [id, quantity] of Object.entries(values)) {
      if (!amount(quantity)) throw new Error('Verify ' + label + ' quantity for ' + id);
    }
  }

  const results = scenarios.map(scenario => {
    const limits = new Map();
    const stations = new Set();
    const required = new Map();
    const collected = new Map();
    const pending = new Set(scenario.pendingChecks ?? []);
    const minutes = hours * 60;
    const upgrades = scenario.oneTimeHomeCoin ?? 0;
    const recurring = scenario.operatingHomeCoin;
    if (!amount(upgrades)) throw new Error('Invalid investment for ' + scenario.id);
    if (!amount(recurring)) pending.add('Read recurring Home Coin expenses');

    const lines = scenario.lines.map(line => {
      if (!line.station || stations.has(line.station)) throw new Error('Duplicate or missing station in ' + scenario.id);
      stations.add(line.station);
      if (amount(line.watts) && line.circuit) add(limits, line.circuit, line.watts);
      else if (line.mode === 'electric') pending.add('Read circuit and watts for ' + line.station);
      if (!amount(line.cycleMinutes) || line.cycleMinutes <= 0 || !amount(line.firstDeliveryMinutes) ||
          line.firstDeliveryMinutes <= 0 || !Object.keys(line.delivered ?? {}).length ||
          !Object.values(line.delivered).every(amount) || !line.inputs || !Object.values(line.inputs).every(amount)) {
        pending.add('Read full cycle, delivered output and inputs for ' + line.station);
        return { station: line.station, recipe: line.recipe, batches: null };
      }
      const batches = line.firstDeliveryMinutes > minutes ? 0
        : 1 + Math.floor((minutes - line.firstDeliveryMinutes) / line.cycleMinutes);
      for (const [item, quantity] of Object.entries(line.inputs)) add(required, item, quantity * batches);
      for (const [item, quantity] of Object.entries(line.delivered)) add(collected, item, quantity * batches);
      return { station: line.station, plot: line.plot, recipe: line.recipe, mode: line.mode, batches,
        cycleMinutes: line.cycleMinutes, firstDeliveryMinutes: line.firstDeliveryMinutes,
        delivered: Object.fromEntries(Object.entries(line.delivered).map(([item, quantity]) => [item, quantity * batches])),
      };
    });

    for (const [circuit, draw] of limits) {
      const capacity = scenario.availableWatts?.[circuit];
      if (!amount(capacity)) pending.add('Read available watts for ' + circuit);
      else if (draw > capacity) pending.add('Power shortage on ' + circuit + ': ' + (draw - capacity) + ' W');
    }

    let sales = 0;
    let inputCost = 0;
    const ledger = [];
    const items = new Set([...required.keys(), ...collected.keys(), ...Object.keys(reserves)]);
    for (const item of items) {
      const produced = collected.get(item) ?? 0;
      const consumed = required.get(item) ?? 0;
      const flow = produced - consumed;
      const start = opening[item];
      const reserve = reserves[item] ?? 0;
      const usable = amount(start) ? Math.max(0, start - reserve) : 0;
      const drawdown = Math.min(usable, Math.max(0, -flow));
      const purchase = Math.max(0, Math.max(0, -flow) - usable);
      const reserveRefill = Math.min(Math.max(0, flow), Math.max(0, reserve - (start ?? 0)));
      const freeNewStock = Math.max(0, flow - reserveRefill);
      if (reserve > 0 && !amount(start)) pending.add('Read opening reserve for ' + item);
      if ((start ?? 0) + flow + purchase < reserve) pending.add('Reserve shortfall for ' + item);

      const sale = prices[item];
      let sold = 0;
      if (freeNewStock > 0 && sale?.sell === true) {
        if (!amount(sale.unitHomeCoin) || !amount(sale.maxUnits)) pending.add('Read live sale price and quota for ' + item);
        else {
          sold = Math.min(freeNewStock, sale.maxUnits);
          sales += sold * sale.unitHomeCoin;
        }
      } else if (freeNewStock > 0 && sale?.sell !== false) {
        pending.add('Decide whether to sell or hold ' + item);
      }

      if (drawdown > 0) {
        if (!amount(sale?.unitHomeCoin)) pending.add('Value opening stock used for ' + item);
        else inputCost += drawdown * sale.unitHomeCoin;
      }
      if (purchase > 0) {
        if (!amount(buy[item]?.unitHomeCoin) || !amount(buy[item]?.maxUnits)) {
          pending.add('Verify input supply and buy quote for ' + item);
        } else if (purchase > buy[item].maxUnits) pending.add('Purchase limit for ' + item);
        else inputCost += purchase * buy[item].unitHomeCoin;
      }
      ledger.push({ item, start: start ?? null, produced, consumed, drawdown, purchase, reserveRefill, sold,
        projectedEnd: start == null ? null : start + flow + purchase - sold });
    }

    const ready = pending.size === 0;
    const margin = ready ? sales - inputCost - recurring : null;
    return { id: scenario.id, lines, ledger, pending: [...pending],
      salesOnNewOutput: sales, valuedOpeningAndPurchasedInputs: inputCost, operatingHomeCoin: recurring ?? null,
      oneTimeHomeCoin: upgrades, operatingNet: margin, netAfterInvestment: margin == null ? null : margin - upgrades,
      homeCoinPerHour: margin == null ? null : margin / hours };
  });
  const comparable = results.filter(row => row.netAfterInvestment != null)
    .sort((a, b) => b.netAfterInvestment - a.netAfterInvestment);
  const baseline = comparable.find(row => row.id === input.baseline);
  for (const row of comparable) {
    if (!baseline || row === baseline) continue;
    const hourlyGain = row.homeCoinPerHour - baseline.homeCoinPerHour;
    row.gainPerHourVsBaseline = hourlyGain;
    row.paybackHoursVsBaseline = hourlyGain > 0
      ? Math.max(0, row.oneTimeHomeCoin - baseline.oneTimeHomeCoin) / hourlyGain : null;
  }
  return { observedAt, hours, basis, comparableOrder: comparable.map(row => row.id), scenarios: results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode, file, query] = process.argv.slice(2);
    if (mode === 'catalog' && query) console.log(JSON.stringify(catalogue(read(file), query), null, 2));
    else if (mode === 'compare' && file && !query) console.log(JSON.stringify(reviewProduction(read(file)), null, 2));
    else throw new Error('Usage: production-review.mjs catalog CATALOG.json QUERY | compare SCENARIOS.json');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
