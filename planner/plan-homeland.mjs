import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const searchLimit = 200_000;
const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
const overlap = (left, right) => left.start < right.end && right.start < left.end;

function indexRows(rows, label) {
  const values = new Map();
  for (const row of rows) {
    if (typeof row.id !== 'string' || !row.id || values.has(row.id)) {
      throw new Error('Missing or duplicate ID in ' + label);
    }
    values.set(row.id, row);
  }
  return values;
}

function counterTeam(target, roster) {
  const { slots, requiredRoles = [] } = target;
  if (!Number.isInteger(slots) || slots < 1 || slots > 4) throw new Error('Invalid slot count for ' + target.id);
  if (new Set(requiredRoles).size > slots) throw new Error('More required roles than slots for ' + target.id);
  const candidates = roster.flatMap(copy => {
    const matchup = copy.matchups?.[target.id];
    if (copy.combatEligible !== true || !matchup?.attack || !number(matchup.outgoing) ||
        !number(matchup.incoming) || !number(matchup.power)) return [];
    return [{ id: copy.id, role: matchup.role, attack: matchup.attack,
      outgoing: matchup.outgoing, incoming: matchup.incoming, power: matchup.power }];
  }).sort((a, b) => b.outgoing - a.outgoing || a.incoming - b.incoming ||
    b.power - a.power || a.id.localeCompare(b.id));
  const pending = new Set(requiredRoles);
  const lineup = [];
  for (const option of candidates) {
    if (pending.delete(option.role)) lineup.push(option);
  }
  for (const option of candidates) {
    if (lineup.length === slots) break;
    if (!lineup.includes(option)) lineup.push(option);
  }
  return {
    id: target.id, elements: target.elements, lineup, missingRoles: [...pending],
    missingSlots: slots - lineup.length, hasAdvantage: lineup.some(option => option.outgoing > 1),
  };
}

function assignProduction(jobs, workers, capacity) {
  const eligible = jobs.map(job => {
    if (!number(job.start) || !number(job.end) || job.start >= job.end ||
        !Object.keys(job.abilities ?? {}).length ||
        !Object.values(job.abilities).every(level => Number.isInteger(level) && level >= 1 && level <= 4)) {
      throw new Error('Invalid job window or abilities for ' + job.id);
    }
    const candidates = workers.filter(copy =>
      (!job.family || job.family === copy.family) &&
      Object.entries(job.abilities).every(([ability, level]) => (copy.abilities?.[ability] ?? 0) >= level));
    return { job, candidates };
  }).sort((left, right) => left.candidates.length - right.candidates.length || left.job.start - right.job.start);
  const unstaffed = eligible.filter(row => row.candidates.length === 0).map(row => row.job.id);
  if (unstaffed.length) return { status: 'uncovered_jobs', unstaffed };
  if (!jobs.length) return { status: 'no_jobs_supplied', assignments: [] };

  // Each listed job is one occupied worker for one observed time window.
  const peak = Math.max(...jobs.map(job => jobs.filter(other => other.start <= job.start && job.start < other.end).length));
  const assigned = new Map();
  const schedule = [];
  let visited = 0;
  let capped = false;
  function fit(index, headcount) {
    if (++visited > searchLimit) {
      capped = true;
      return false;
    }
    if (index === eligible.length) return true;
    const { job, candidates } = eligible[index];
    const ordered = [...candidates].sort((a, b) =>
      Number(assigned.has(b.id)) - Number(assigned.has(a.id)) ||
      Number(a.wishstarsPerDay ?? 0) - Number(b.wishstarsPerDay ?? 0));
    for (const copy of ordered) {
      const current = assigned.get(copy.id);
      if (current ? current.some(other => overlap(job, other)) : assigned.size >= headcount) continue;
      if (!current) assigned.set(copy.id, []);
      assigned.get(copy.id).push(job);
      schedule.push({ job: job.id, copy: copy.id });
      if (fit(index + 1, headcount)) return true;
      schedule.pop();
      assigned.get(copy.id).pop();
      if (!current) assigned.delete(copy.id);
      if (capped) return false;
    }
    return false;
  }
  for (let size = peak; size <= Math.min(workers.length, jobs.length, capacity); size++) {
    if (fit(0, size)) {
      return { status: 'minimum_for_observed_schedule', headcount: assigned.size,
        assignments: schedule, workerIds: [...assigned.keys()], simultaneousMinimum: peak };
    }
    if (capped) return { status: 'search_limit', simultaneousMinimum: peak };
  }
  return { status: 'capacity_or_schedule_conflict', simultaneousMinimum: peak };
}

function seedStock(seed) {
  const floor = 1_000;
  const stock = count(seed.homeWarehouse) ? seed.homeWarehouse : null;
  const committed = seed.committed === undefined ? 0 : seed.committed;
  if (!count(committed) || !Number.isSafeInteger(floor + committed)) {
    throw new Error('Invalid committed amount for ' + seed.id);
  }
  const shortfall = stock === null ? null : Math.max(0, floor + committed - stock);
  const offer = seed.offer;
  let purchase = null;
  if (shortfall > 0 && offer?.available === true && count(offer.packSize) && offer.packSize > 0 &&
      count(offer.price) && count(offer.stockPacks) && typeof offer.currency === 'string' && offer.currency) {
    const packs = Math.min(offer.stockPacks, Math.ceil(shortfall / offer.packSize));
    const seeds = packs * offer.packSize;
    const cost = packs * offer.price;
    if (Number.isSafeInteger(seeds) && Number.isSafeInteger(cost)) {
      purchase = { packs, seeds, currency: offer.currency, cost, remainingGap: Math.max(0, shortfall - seeds) };
    }
  }
  return { id: seed.id, floor, homeWarehouse: stock, committed, shortfall, purchase };
}

function homebuilding(jar, workers, production, capacity) {
  if (!jar) return null;
  if (!count(jar.slots) || !number(jar.capacity) || !number(jar.fill) || jar.fill > jar.capacity ||
      !number(jar.hours) || jar.hours === 0) throw new Error('Invalid Wishstar jar');
  if (!production.workerIds) return { status: 'pending_production_schedule' };
  const working = new Set(production.workerIds);
  const candidates = workers.filter(copy => !working.has(copy.id) && number(copy.wishstarsPerDay) && copy.wishstarsPerDay > 0)
    .sort((a, b) => b.wishstarsPerDay - a.wishstarsPerDay || a.id.localeCompare(b.id));
  const slots = Math.min(jar.slots, capacity - working.size);
  const available = jar.capacity - jar.fill;
  const workerIds = [];
  let dailyRate = 0;
  for (const copy of candidates.slice(0, slots)) {
    if (dailyRate * jar.hours / 24 >= available) break;
    workerIds.push(copy.id);
    dailyRate += copy.wishstarsPerDay;
  }
  return { workerIds, dailyRate, additionalCollectible: Math.min(available, dailyRate * jar.hours / 24) };
}

function compareEvolutions(proposals, jobs, workers, capacity, currentPlan) {
  const byId = new Map(workers.map(copy => [copy.id, copy]));
  return proposals.map(({ id, copyId, form, abilities, cost }) => {
    const candidate = byId.get(copyId);
    if (!candidate) return { id, copyId, status: 'copy_unavailable_for_production' };
    if (!form || !abilities || !Object.keys(abilities).length || cost == null) {
      return { id, copyId, status: 'read_evolution_preview' };
    }
    const hypothetical = workers.map(copy => copy.id === copyId ? { ...copy, abilities } : copy);
    const plan = assignProduction(jobs, hypothetical, capacity);
    const slotsSaved = plan.headcount != null && currentPlan.headcount != null
      ? currentPlan.headcount - plan.headcount : null;
    return { id, copyId, form, cost, slotsSaved, production: plan };
  });
}

export function planHomeland(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected an observation object');
  const { observedAt, copies = [], targets = [], jobs = [], seeds = [], jar, residentCapacity,
    protectedIds = [], evolutionPreviews = [] } = input;
  if (!Number.isFinite(Date.parse(observedAt))) throw new Error('Provide the observation time');
  if (residentCapacity !== undefined && !count(residentCapacity)) throw new Error('Invalid shared resident capacity');
  const roster = [...indexRows(copies, 'copies').values()];
  const inspections = [...indexRows(targets, 'targets').values()];
  const teams = inspections.map(target => counterTeam(target, roster));
  const reserved = new Set(protectedIds);
  for (const copy of roster) {
    if (copy.reservation !== 'spare') reserved.add(copy.id);
  }
  for (const team of teams) for (const copy of team.lineup) reserved.add(copy.id);
  const workers = roster.filter(copy => copy.reservation === 'spare' && !reserved.has(copy.id));
  const capacity = residentCapacity ?? workers.length;
  const stages = [...indexRows(jobs, 'jobs').values()];
  const production = assignProduction(stages, workers, capacity);
  const seedRows = [...indexRows(seeds, 'seeds').values()].map(seedStock);
  const totals = new Map();
  for (const { purchase } of seedRows) {
    if (purchase) totals.set(purchase.currency, (totals.get(purchase.currency) ?? 0) + purchase.cost);
  }
  return {
    observedAt, reserved: [...reserved], teams, production,
    wishstars: homebuilding(jar, workers, production, capacity),
    evolutions: compareEvolutions([...indexRows(evolutionPreviews, 'evolutionPreviews').values()], stages, workers, capacity, production),
    seeds: seedRows, quotedSeedPurchases: Object.fromEntries(totals),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node planner/plan-homeland.mjs OBSERVATION.json');
    const data = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
    console.log(JSON.stringify(planHomeland(data), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
