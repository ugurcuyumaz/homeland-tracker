// Ratios transcribed in the player's dated farm audit. Quantities come from the database.
const audit = 'audits/2026-11-15/README.md';
const recipes = new Map([
  ['laminated-beams', { input: 'standard-planks', perUnit: 8, station: 'Woodworking Bench Lv.3' }],
  ['standard-planks', { input: 'rough-lumber', perUnit: 8, station: 'Woodworking Bench' }],
  ['refined-ore', { input: 'sintered-ore-brick', perUnit: 8, station: 'Chimney Kiln Lv.3' }],
]);
const isCount = value => Number.isSafeInteger(value) && value >= 0;

function fieldTime(record, field) {
  return record?.evidence?.[field]?.at ?? null;
}

function ingredient(record) {
  const fields = record?.fields ?? {};
  const balanceAt = fieldTime(record, 'count');
  const panelAt = fieldTime(record, 'recipeAvailableCount');
  if (isCount(fields.recipeAvailableCount) &&
      (!isCount(fields.count) || (panelAt && balanceAt && panelAt > balanceAt))) {
    return { quantity: fields.recipeAvailableCount, basis: 'recipe panel', at: panelAt };
  }
  if (isCount(fields.count)) {
    return { quantity: fields.count, basis: 'recorded stock', at: balanceAt };
  }
  return { quantity: null, basis: 'unknown', at: null };
}

// Reserve existing stock already allocated to upgrade bills before suggesting any crafting.
function spendableStock(snapshot) {
  const stock = new Map(snapshot.stock.map(record => [record.id, ingredient(record)]));
  for (const goal of snapshot.needs) {
    for (const line of goal.items ?? []) {
      const row = stock.get(line.item);
      if (row?.quantity == null) continue;
      // The workflow can leave allocated null when it has only recipe-panel availability.
      // Protect the direct requirement in that case as well.
      const reserved = isCount(line.allocated) ? line.allocated : line.required;
      row.quantity = isCount(reserved) ? Math.max(0, row.quantity - reserved) : null;
    }
  }
  return stock;
}

function planMaterial(item, wanted, stock) {
  const recipe = recipes.get(item);
  if (!recipe || !isCount(wanted) || wanted === 0) return null;
  const required = wanted * recipe.perUnit;
  if (!isCount(required)) return null;
  const input = stock.get(recipe.input) ?? ingredient(null);
  const plan = {
    item, wanted, station: recipe.station, input: recipe.input,
    perUnit: recipe.perUnit, inputRequired: required,
    inputAvailable: input.quantity, inputBasis: input.basis, inputAsOf: input.at,
    fromAvailableInput: null, supportedUnits: null,
  };
  if (input.quantity === null) return plan;
  // A known precursor shortage can be filled from the next observed recipe.
  const shortfall = Math.max(0, required - input.quantity);
  plan.fromAvailableInput = Math.min(wanted, Math.floor(input.quantity / recipe.perUnit));
  const precursor = planMaterial(recipe.input, shortfall, stock);
  if (precursor) plan.precursor = precursor;
  const added = precursor?.supportedUnits ?? 0;
  const total = input.quantity + added;
  if (!isCount(total)) return plan;
  plan.supportedUnits = Math.min(wanted, Math.floor(total / recipe.perUnit));
  if (!precursor || precursor.supportedUnits !== null || plan.supportedUnits === wanted) {
    plan.remainingInputNeeded = Math.max(0, required - total);
  }
  stock.set(recipe.input, { ...input, quantity: total - plan.supportedUnits * recipe.perUnit });
  return plan;
}

function marketQuotes(stock) {
  return stock.flatMap(record => {
    const f = record.fields;
    const direct = isCount(f.directSellUnitPrice);
    const price = direct ? f.directSellUnitPrice : f.unitPrice;
    const currency = direct ? f.sellCurrency : f.priceCurrency;
    if (!isCount(price) || !currency) return [];
    const quote = direct || /sell item quote|sell quote/i.test(f.priceEvidence ?? '');
    return [{
      item: record.id, price, currency, basis: quote ? 'sell quote' : 'displayed unit price',
      priceAsOf: fieldTime(record, direct ? 'directSellUnitPrice' : 'unitPrice'),
      count: isCount(f.count) ? f.count : null, countAsOf: fieldTime(record, 'count'),
    }];
  }).sort((a, b) => Number(b.basis === 'sell quote') - Number(a.basis === 'sell quote') || a.item.localeCompare(b.item));
}

/** A materials feasibility calculation. Production rates and available workers require current facility readings. */
export function summarizeEconomy(snapshot) {
  const stock = spendableStock(snapshot);
  const byGoal = new Map(snapshot.upgrades.map(row => [row.id, row]));
  const goals = snapshot.needs.map(need => {
    const record = byGoal.get(need.id);
    const plans = (need.items ?? []).map(line => planMaterial(line.item, line.missing, stock)).filter(Boolean);
    return {
      id: need.id, label: need.label, billAsOf: fieldTime(record, 'requirements'),
      conditions: record?.fields.conditions ?? null, bill: need.items ?? null,
      materialPlans: plans,
      ...(plans.length ? { recipeEvidence: audit } : {}),
    };
  });
  const blockerCounts = Object.create(null);
  const blockers = [];
  for (const row of snapshot.production) {
    blockerCounts[row.status] = (blockerCounts[row.status] ?? 0) + 1;
    if (row.status === 'blocker recorded') {
      blockers.push({ id: row.id, reason: row.reason, asOf: row.observedAt });
    }
  }
  return {
    goals,
    production: { facilityCount: snapshot.facilities.length, statusCounts: blockerCounts, blockers },
    market: marketQuotes(snapshot.stock),
  };
}
