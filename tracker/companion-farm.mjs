// Plan against user-observed quantities. Minutes are relative to the snapshot.
// Stock and free space exclude commitments already in a station's queue.
function object(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(label + ' must be an object');
  }
  return value;
}

function name(value, label) {
  if (typeof value !== 'string' || value.trim() !== value || !value) {
    throw new TypeError(label + ' must be a nonempty ID without surrounding spaces');
  }
  return value;
}

function number(value, label, { integer = false, positive = false } = {}) {
  if (value == null) return null;
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER ||
      (integer && !Number.isSafeInteger(value)) || (positive ? value <= 0 : value < 0)) {
    throw new TypeError('Invalid ' + label);
  }
  return value;
}

function quantities(values, label, positive = false) {
  return new Map(Object.entries(object(values, label)).map(([key, value]) => [
    name(key, label), number(value, label + '.' + key, { integer: true, positive })
  ]));
}

function rows(values, label, key) {
  if (values == null) return [];
  if (!Array.isArray(values)) throw new TypeError(label + ' must be a list');
  const seen = new Set();
  for (const row of values) {
    object(row, label);
    if (!key) continue;
    const id = name(row[key], label + '.' + key);
    if (seen.has(id)) throw new TypeError('Duplicate ' + label + ' ' + id);
    seen.add(id);
  }
  return values;
}

function readRecipes(values) {
  const byItem = new Map();
  for (const row of rows(values, 'recipe', 'id')) {
    const { id } = row;
    const item = name(row.item, 'recipe.item');
    const station = name(row.station, 'recipe.station');
    const inputs = row.inputs == null ? null : quantities(row.inputs, id + ' inputs', true);
    const quantity = number(row.quantity, id + ' quantity', { integer: true, positive: true });
    const minutes = number(row.minutes, id + ' minutes', { positive: true });
    const cost = number(row.cost, id + ' cost');
    const revenue = number(row.revenue, id + ' revenue');
    const margin = cost === null || revenue === null ? null : revenue - cost;
    if (!byItem.has(item)) byItem.set(item, []);
    byItem.get(item).push({ id, item, station, inputs, quantity, minutes, margin });
  }
  return byItem;
}

function readStations(values) {
  return new Map(rows(values, 'station', 'id').map(row => {
    const busy = number(row.busyMinutes, row.id + ' busyMinutes');
    const space = number(row.outputSpace, row.id + ' outputSpace', { integer: true });
    // null explicitly means idle. Missing is an unread selection.
    const current = row.currentRecipe == null ? row.currentRecipe : name(row.currentRecipe, 'currentRecipe');
    return [row.id, { busy, space, current }];
  }));
}

function recommendMoves(values, actions) {
  const proposals = [];
  for (const entry of rows(values, 'placement')) {
    const { station, recipe, from, to } = entry;
    if (![station, recipe, from, to, entry.conditions].every(v => typeof v === 'string' && v.trim()) ||
        from === to || entry.destinationFree !== true) continue;
    const move = number(entry.moveMinutes, 'placement.moveMinutes');
    if (move === null) continue;
    const samples = [entry.currentCycles, entry.candidateCycles];
    if (!samples.every(series => Array.isArray(series) && series.length >= 2 &&
        series.every(v => Number.isFinite(v) && v > 0))) continue;
    const fastestCurrent = entry.currentCycles.reduce((a, b) => Math.min(a, b));
    const slowestCandidate = entry.candidateCycles.reduce((a, b) => Math.max(a, b));
    const gain = fastestCurrent - slowestCandidate;
    const planned = actions.filter(a => a.station === station);
    // A different product at the same station has no comparable measurement here.
    if (!planned.length || planned.some(a => a.recipe !== recipe)) continue;
    const batches = planned.reduce((count, a) => count + a.batches, 0);
    const savedMinutes = batches * gain - move;
    if (savedMinutes > 0) proposals.push({ station, recipe, from, to, batches, savedMinutes, conditions: entry.conditions });
  }
  const selected = [];
  for (const proposal of proposals.sort((a, b) => b.savedMinutes - a.savedMinutes)) {
    if (selected.every(p => p.station !== proposal.station && p.to !== proposal.to &&
        p.from !== proposal.to && p.to !== proposal.from)) selected.push(proposal);
  }
  return selected;
}

// Try alternate recipes on independent drafts. Failed ingredient chains never
// consume shared inputs or leave partial recommendations in the returned plan.
function productionStep(context, state, item, wanted, deadline, path, protectedStock) {
  const { recipes, reasons, limits } = context;
  const fail = reason => { reasons.add(reason); return null; };
  if (path.includes(item)) return fail('Recipe dependency cycle at ' + item);
  if (path.length >= 12) return fail('Dependency depth limit reached at ' + item);
  if (!recipes.has(item)) return fail('No observed recipe for ' + item);
  const oldCount = state.stock.get(item);
  if (oldCount == null) return fail('Read stock for ' + item);
  let best = null;
  for (const recipe of recipes.get(item)) {
    if (--limits.trials < 0) { fail('Recipe search limit reached'); break; }
    const result = runRecipe(recipe);
    if (!result) continue;
    if (!best || result.rate > best.rate || (result.rate === best.rate &&
        result.unitMargin !== null && best.unitMargin !== null && result.unitMargin > best.unitMargin)) {
      best = result;
    }
  }
  return best?.draft ?? null;

  function runRecipe(recipe) {
    const station = state.stations.get(recipe.station);
    if (!station || station.busy === null || station.space === null || station.current === undefined) {
      return fail('Read queue, free output space and selected material at ' + recipe.station);
    }
    const { inputs, quantity, minutes } = recipe;
    if (!inputs || quantity === null || minutes === null || [...inputs.values()].includes(null)) {
      return fail('Read inputs, output and cycle time for ' + recipe.id);
    }
    if (inputs.has(item) || path.some(ancestor => inputs.has(ancestor))) {
      return fail('Recipe dependency cycle at ' + item);
    }
    if (station.space < quantity) return fail('Insufficient free output space at ' + recipe.station);
    if (Math.max(state.time, station.busy) + minutes > deadline) {
      return fail('Insufficient time before the deadline at ' + recipe.station);
    }

    const maxBatches = [Math.ceil(wanted / quantity), Math.floor(station.space / quantity),
      Math.floor((deadline - Math.max(state.time, station.busy)) / minutes),
      Math.floor((Number.MAX_SAFE_INTEGER - oldCount) / quantity)];
    for (const [ingredient, amount] of inputs) {
      const current = state.stock.get(ingredient);
      if (current == null || protectedStock.get(ingredient) === null) return fail('Read stock or reserve for ' + ingredient);
      if (!recipes.has(ingredient)) {
        const available = current - (protectedStock.get(ingredient) ?? 0);
        if (available < amount) return fail('Insufficient available ' + ingredient + ' for ' + recipe.id);
        maxBatches.push(Math.floor(available / amount));
      }
    }

    // Group intermediate runs so the material selector changes once per run.
    // Bisect when a whole run competes with a prerequisite for time or space.
    for (let batches = Math.min(...maxBatches); batches >= 1; batches = Math.floor(batches / 2)) {
      if (--limits.trials < 0) return fail('Recipe search limit reached');
      const units = batches * quantity;
      const duration = minutes * batches;
      const ingredientDeadline = deadline - duration;
      const heldStations = new Map(state.stations);
      heldStations.set(recipe.station, { ...station, space: station.space - units });
      let draft = { ...state, stations: heldStations };
      const reserved = new Map(protectedStock);
      for (const [ingredient, amount] of inputs) {
        const required = (reserved.get(ingredient) ?? 0) + amount * batches;
        if (!Number.isSafeInteger(required)) { draft = null; break; }
        while (draft.stock.get(ingredient) < required) {
          draft = productionStep(context, draft, ingredient, required - draft.stock.get(ingredient),
            ingredientDeadline, [...path, item], reserved);
          if (!draft) break;
        }
        if (!draft) break;
        reserved.set(ingredient, required);
      }
      if (!draft) continue;
      const slot = draft.stations.get(recipe.station);
      const startMinute = Math.max(draft.time, slot.busy);
      const finishMinute = startMinute + duration;
      if (finishMinute > deadline || !Number.isFinite(finishMinute) ||
          finishMinute > Number.MAX_SAFE_INTEGER || finishMinute <= startMinute) continue;
      const stock = new Map(draft.stock);
      for (const [input, amount] of inputs) stock.set(input, stock.get(input) - amount * batches);
      stock.set(item, stock.get(item) + units);
      const stations = new Map(draft.stations);
      stations.set(recipe.station, { ...slot, busy: finishMinute, current: recipe.id });
      const action = { station: recipe.station, recipe: recipe.id, item, batches, units, startMinute, finishMinute,
        switchRecipe: slot.current !== null && slot.current !== recipe.id,
        netValue: recipe.margin === null ? null : recipe.margin * batches };
      return {
        draft: { stock, stations, time: finishMinute, actions: [...draft.actions, action] },
        rate: Math.min(wanted, units) / (finishMinute - state.time),
        unitMargin: recipe.margin === null ? null : recipe.margin / quantity
      };
    }
    return fail('Insufficient time, capacity or materials for ' + recipe.id);
  }
}

export function planFarm(farm = {}) {
  object(farm, 'farm');
  const stock = quantities(farm.stock ?? {}, 'stock');
  const floors = quantities(farm.reserves ?? {}, 'reserves');
  const recipes = readRecipes(farm.recipes);
  let state = { stock, stations: readStations(farm.stations), time: 0, actions: [] };
  const goals = rows(farm.goals, 'goal', 'item').map(row => ({
    item: row.item, target: number(row.target, row.item + ' target', { integer: true }),
    deadline: number(row.deadlineMinutes, row.item + ' deadlineMinutes') ?? Infinity
  })).sort((a, b) => a.deadline - b.deadline);

  const results = [];
  const limits = { trials: 4096 };
  for (const { item, target, deadline } of goals) {
    const reasons = new Set();
    if (state.stock.get(item) == null) reasons.add('Read stock for ' + item);
    else if (target === null) reasons.add('Read target for ' + item);
    else {
      while (state.stock.get(item) < target) {
        const next = productionStep({ recipes, reasons, limits }, state, item,
          target - state.stock.get(item), deadline, [], floors);
        if (!next) break;
        state = next;
        reasons.clear();
      }
      if (floors.get(item) !== null) floors.set(item, Math.max(floors.get(item) ?? 0, target));
    }
    results.push({ item, target, deadlineMinutes: Number.isFinite(deadline) ? deadline : null, reasons: [...reasons] });
  }
  // A later order can produce a missing ingredient after an earlier deadline.
  // Evaluate each target against the inventory that exists when it is due.
  const recipeById = new Map([...recipes.values()].flat().map(r => [r.id, r]));
  const balance = new Map(stock);
  const events = state.actions.flatMap(action => [
    { time: action.startMinute, changes: [...recipeById.get(action.recipe).inputs].map(
      ([item, quantity]) => [item, -quantity * action.batches]) },
    { time: action.finishMinute, changes: [[action.item, action.units]] }
  ]);
  let eventIndex = 0;
  for (const result of results) {
    while (eventIndex < events.length && events[eventIndex].time <= (result.deadlineMinutes ?? Infinity)) {
      for (const [item, change] of events[eventIndex].changes) balance.set(item, balance.get(item) + change);
      eventIndex++;
    }
    result.projected = balance.get(result.item) ?? null;
    result.shortfall = result.target === null || result.projected === null ?
      null : Math.max(0, result.target - result.projected);
    if (result.shortfall === 0) result.reasons = [];
  }
  return {
    actions: state.actions, goals: results, placements: recommendMoves(farm.placements, state.actions),
    notes: ['Times assume sequential production and collection after each run. Free output space is consumed once across the plan.',
      'Goals with earlier deadlines take priority. For a goal, observed throughput ranks first and known per-unit net value breaks ties.']
  };
}
