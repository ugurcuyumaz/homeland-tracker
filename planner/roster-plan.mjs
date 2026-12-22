// Plan what every owned Aniimo should do: battle teams, the smallest Homeland crew that covers the
// required jobs, Homebuilding residents for Wishstars, the Warehouse for everyone else, and a list
// of copies that are safe to release. It only reads your roster and suggests; you make every
// change in game with your own controls.
//   node planner/roster-plan.mjs ROSTER.json [--json]
// Input format: planner/roster-example.json. Species data (role, elements, tier, Homeland jobs)
// comes from db/data/aniimo.json.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from './catalog.mjs';

const dbPath = fileURLToPath(new URL('../db/data/aniimo.json', import.meta.url));
const questPath = fileURLToPath(new URL('../db/data/quests.json', import.meta.url));
const referencePath = fileURLToPath(new URL('./aniimo-reference.json', import.meta.url));
const TIER = { S: 4, A: 3, B: 2, C: 1, D: 0 };
const JOB_ALIAS = { carry: 'Hauling', hauling: 'Hauling' };
const norm = (s) => String(s ?? '').trim().toLowerCase();
const jobName = (s) => JOB_ALIAS[norm(s)] ?? String(s).trim().replace(/^\w/, (c) => c.toUpperCase());
// Forms and flags that are rare or impossible to catch again are never suggested for release.
const RARE = /prismana|sparkling|alpha|legendary|keepsake/i;

export function loadSpecies(path = dbPath) {
  const data = JSON.parse(readFileSync(path, 'utf8')).data;
  const family = new Map(JSON.parse(readFileSync(referencePath, 'utf8')).forms.map((f) => [norm(f.name), f.family]));
  return new Map(data.map((c) => [norm(c.name), { ...c, family: family.get(norm(c.name)) ?? null }]));
}

// Leisure facilities accept one evolution family per product (Star: Celestis, Pearl: Shelly...).
// Returns the family a job needs, or null when any family will do. A facility whose products need
// different families must name the product, otherwise the plan could pick a worker that stands idle.
export function jobFamily(job, recipes) {
  if (job.family) return job.family;
  const rows = recipes.filter((r) => norm(r.facility) === norm(job.facility) && r.family);
  if (!rows.length) return null;
  const hits = job.product ? rows.filter((r) => r.outputs.some((o) => norm(o.name) === norm(job.product))) : rows;
  const families = [...new Set(hits.map((r) => r.family))];
  if (families.length === 1) return families[0];
  const products = [...new Set(rows.map((r) => r.outputs[0].name))].join(', ');
  throw new Error(`${job.facility}: set "product" to one of ${products}; each needs its own Aniimo family`);
}

// One owned copy with species data filled in. Recorded values beat species defaults.
export function enrich(copy, species) {
  const s = species.get(norm(copy.species));
  if (!s) throw new Error(`Unknown species: ${copy.species} (id ${copy.id})`);
  const jobs = {};
  for (const j of s.homeJobs) {
    const m = j.match(/^(.*) Lv\. (\d)$/);
    if (m) jobs[jobName(m[1])] = Number(m[2]);
  }
  for (const [k, v] of Object.entries(copy.jobs ?? {})) jobs[jobName(k)] = v;
  return {
    ...copy,
    name: s.name,
    role: copy.role ?? s.role,
    elements: s.elements,
    family: copy.family ?? s.family ?? null,
    tier: copy.tier ?? s.roleTier,
    jobs,
    jobsFromSpecies: !copy.jobs,
    weakTo: (s.matchups.match(/is weak to (.*?)(?: and resists| and has|\.$)/)?.[1] ?? '').split(/, | and /).filter(Boolean),
    rare: RARE.test(`${copy.form ?? ''} ${copy.flags ?? ''}`) || Boolean(copy.sparkling),
  };
}

const power = (c) => (TIER[c.tier] ?? 0) * 1000 + (c.cp ?? 0) / 10 + (c.level ?? 0);

// Teams of four: a DPS, a Breaker, a Healer or Support, and a Regen, Support or second DPS.
// Each slot takes the strongest unused copy, preferring one that does not share the weaknesses
// already in the team. Teams the player saved in `teams.keep` are kept as they are.
export function buildTeams(copies, { count = 1, keep = [] } = {}) {
  const used = new Set();
  const teams = [];
  for (const ids of keep) {
    const members = ids.map((id) => copies.find((c) => c.id === id)).filter(Boolean);
    members.forEach((m) => used.add(m.id));
    teams.push({ kept: true, members });
  }
  const slots = [['DPS'], ['Breaker'], ['Healer', 'Support'], ['Regen', 'Support', 'DPS']];
  while (teams.length < count) {
    const members = [];
    for (const roles of slots) {
      const weak = new Set(members.flatMap((m) => m.weakTo));
      const pick = copies
        .filter((c) => !used.has(c.id) && !c.reserved && roles.includes(c.role) && !members.some((m) => m.name === c.name))
        .sort((a, b) => power(b) - roles.indexOf(b.role) * 50 - b.weakTo.filter((w) => weak.has(w)).length * 300
          - (power(a) - roles.indexOf(a.role) * 50 - a.weakTo.filter((w) => weak.has(w)).length * 300))[0];
      if (pick) { members.push(pick); used.add(pick.id); }
    }
    if (!members.length) break;
    const counts = {};
    for (const m of members) for (const w of m.weakTo) counts[w] = (counts[w] ?? 0) + 1;
    teams.push({ kept: false, members, sharedWeakness: Object.keys(counts).filter((w) => counts[w] > 1) });
  }
  return { teams, used };
}

// Facilities that lock their worker in place (since the 10 December update a copy can be locked
// to one facility): a copy working one of these does nothing else.
const DEDICATED = new Set(['heat furnace', 'cooling unit', 'sunlamp', 'crackle generator']);

// Smallest crew covering every required job at its level: greedy set cover that prefers copies
// covering more open jobs, then copies that are weaker in battle. Roaming jobs (planting, watering,
// hauling) can share one copy, one job of each kind; dedicated jobs take a copy of their own.
export function buildCrew(copies, needs, used) {
  const open = needs.map((n, i) => ({ ...n, ability: jobName(n.ability), level: n.level ?? 1, key: i, dedicated: n.dedicated ?? DEDICATED.has(norm(n.facility)) }));
  const crew = [];
  const fits = (c, n) => (c.jobs[n.ability] ?? 0) >= n.level && (!n.family || norm(c.family) === norm(n.family));
  const coverOf = (c, left) => {
    const shared = [];
    const seen = new Set();
    for (const n of left) if (!n.dedicated && fits(c, n) && !seen.has(n.ability)) { shared.push(n); seen.add(n.ability); }
    const solo = left.find((n) => n.dedicated && fits(c, n));
    return shared.length || !solo ? shared : [solo];
  };
  const score = (c, cover) => cover.length * 100000 - power(c) + cover.reduce((sum, n) => sum + (c.jobs[n.ability] - n.level), 0);
  for (;;) {
    const left = open.filter((n) => !n.by && !n.unfillable);
    if (!left.length) break;
    // Dedicated jobs go first, each to the weakest copy that fits, so roaming copies stay free.
    const ded = left.find((n) => n.dedicated);
    const pool = copies.filter((c) => !used.has(c.id) && !c.reserved && !crew.includes(c));
    let best = null;
    let bestCover = [];
    if (ded) {
      const fitting = pool.filter((c) => fits(c, ded)).sort((a, b) => Object.keys(a.jobs).length - Object.keys(b.jobs).length || power(a) - power(b));
      if (!fitting.length) { ded.unfillable = true; continue; }
      best = fitting[0];
      bestCover = [ded];
    } else {
      for (const c of pool) {
        const cover = coverOf(c, left);
        if (cover.length && (!best || score(c, cover) > score(best, bestCover))) { best = c; bestCover = cover; }
      }
    }
    if (!best) { left.forEach((n) => { n.unfillable = true; }); break; }
    for (const n of bestCover) n.by = best.id;
    crew.push(best);
  }
  for (const c of crew) used.add(c.id);
  return { crew, needs: open, missing: open.filter((n) => !n.by) };
}

// Homebuilding residents for the Wishstar Jar: highest daily rate first, only until the jar would
// fill between collections, and never a copy that is in a team or the crew.
export function buildResidents(copies, home = {}, used) {
  const { slots = Infinity, jarCapacity = Infinity, collectEveryHours = 24 } = home;
  const target = jarCapacity / (collectEveryHours / 24);
  const pool = copies.filter((c) => !used.has(c.id) && !c.reserved && (c.wishstarsPerDay ?? 0) > 0)
    .sort((a, b) => b.wishstarsPerDay - a.wishstarsPerDay || power(a) - power(b));
  const residents = [];
  let perDay = 0;
  for (const c of pool) {
    if (residents.length >= slots || perDay >= target) break;
    residents.push(c);
    perDay += c.wishstarsPerDay;
    used.add(c.id);
  }
  return { residents, wishstarsPerDay: perDay, jarTargetPerDay: Number.isFinite(target) ? target : null };
}

// Release candidates: spare copies of a species beyond `keepPerSpecies`, weakest first. Never a
// copy in a team, crew or Homebuilding, a locked or reserved copy, or a rare form.
export function releaseList(copies, used, keepPerSpecies = 1) {
  const bySpecies = {};
  for (const c of copies) (bySpecies[`${c.name}|${norm(c.form) || 'basic'}`] ??= []).push(c);
  const out = [];
  for (const group of Object.values(bySpecies)) {
    const keepers = group.filter((c) => used.has(c.id) || c.locked || c.reserved || c.rare);
    const spare = group.filter((c) => !keepers.includes(c)).sort((a, b) => power(b) - power(a));
    // Copies in use count toward the quota; locked or rare ones are kept on top of it.
    const room = Math.max(0, keepPerSpecies - group.filter((c) => used.has(c.id)).length);
    out.push(...spare.slice(room).map((c) => ({ ...c, reason: `${group.length} copies of ${c.name}${c.form ? ` (${c.form})` : ''}; a stronger or busier copy is kept` })));
  }
  return out.sort((a, b) => power(a) - power(b));
}

export function planRoster(input, species = loadSpecies()) {
  const copies = (input.aniimo ?? []).map((c) => enrich(c, species));
  const ids = new Set();
  for (const c of copies) {
    if (!c.id) throw new Error(`Each Aniimo needs an id (${c.name})`);
    if (ids.has(c.id)) throw new Error(`Duplicate id ${c.id}`);
    ids.add(c.id);
  }
  const { teams, used } = buildTeams(copies, input.teams);
  const jobs = input.farm?.jobs ?? [];
  const recipes = jobs.length ? loadCatalog().recipes : [];
  const farm = buildCrew(copies, jobs.map((j) => ({ ...j, family: jobFamily(j, recipes) })), used);
  const home = buildResidents(copies, input.homebuilding, used);
  const release = releaseList(copies, used, input.keepPerSpecies ?? 1);
  const releasing = new Set(release.map((c) => c.id));
  const warehouse = copies.filter((c) => !used.has(c.id) && !releasing.has(c.id));
  const capacity = input.warehouseCapacity ?? null;
  return { teams, farm, home, warehouse, release, quests: activeQuests(input.activeQuests ?? []), warehouseCapacity: capacity, warehouseOverflow: capacity !== null ? Math.max(0, warehouse.length - capacity) : 0, moves: moves(copies, { teams, farm, home, release }) };
}

// Steps for the quests the player has open, looked up in the quest database by name.
export function activeQuests(names, path = questPath) {
  if (!names.length) return [];
  const all = JSON.parse(readFileSync(path, 'utf8')).data;
  return names.map((n) => {
    const q = all.find((x) => norm(x.name) === norm(n)) ?? all.find((x) => norm(x.name).includes(norm(n)));
    return q ? { name: q.name, type: q.type, region: q.region, steps: q.steps, source: q.source } : { name: n, missing: true };
  });
}

// Where each copy is now versus where the plan puts it, so the player can make only the changes.
function moves(copies, plan) {
  const target = new Map();
  plan.teams.forEach((t, i) => t.members.forEach((m) => target.set(m.id, `team ${i + 1}`)));
  plan.farm.crew.forEach((m) => target.set(m.id, 'farm'));
  plan.home.residents.forEach((m) => target.set(m.id, 'homebuilding'));
  plan.release.forEach((m) => target.set(m.id, 'release'));
  return copies.map((c) => ({ id: c.id, name: c.name, from: c.location ?? '?', box: c.box ?? null, to: target.get(c.id) ?? 'warehouse' }))
    .filter((m) => norm(m.from) !== norm(m.to) && !(m.to.startsWith('team') && norm(m.from).startsWith('team')));
}

// Groups moves into passes that match the game's bulk tools, so each pass is one screen of work:
// release first (frees slots), then storage, then Homeland jobs, then teams. Inside a pass, copies
// are listed box by box, so you open each storage box once, tick all of them in Manage mode and
// act on the whole page at once.
const PASS_ORDER = ['release', 'warehouse', 'farm', 'homebuilding'];
const PASS_HINT = {
  release: 'Storage (P) → Manage → tick these → Release → Confirm. Filter by Rating first if they share one.',
  warehouse: 'Storage (P) → Manage → tick these on each page → drag the group into your warehouse box.',
  farm: 'Homeland → assign these as workers.',
  homebuilding: 'Homeland → Homebuilding → assign these as residents.',
};
export function movePasses(moves) {
  const byTo = new Map();
  for (const m of moves) (byTo.get(m.to) ?? byTo.set(m.to, []).get(m.to)).push(m);
  const rank = (to) => (PASS_ORDER.includes(to) ? PASS_ORDER.indexOf(to) : PASS_ORDER.length);
  const boxKey = (m) => (m.box === null || m.box === undefined ? Infinity : Number(m.box));
  return [...byTo.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([to, list]) => ({
      to,
      hint: PASS_HINT[to] ?? 'Party screen → swap these into the team.',
      boxes: [...new Set(list.map((m) => m.box ?? '?'))].length,
      moves: [...list].sort((a, b) => boxKey(a) - boxKey(b) || String(a.from).localeCompare(String(b.from)) || a.name.localeCompare(b.name)),
    }));
}

const label = (c) => `${c.name}${c.form ? ` (${c.form})` : ''} #${c.id} ${c.role}, tier ${c.tier}${c.cp ? `, CP ${c.cp}` : ''}${c.level ? `, Lv ${c.level}` : ''}`;
export function report(plan) {
  const lines = [];
  plan.teams.forEach((t, i) => {
    lines.push(`Team ${i + 1}${t.kept ? ' (kept as saved)' : ''}: ${t.members.map(label).join('; ')}`);
    if (t.sharedWeakness?.length) lines.push(`  shared weakness: ${t.sharedWeakness.join(', ')}`);
  });
  lines.push(`Farm crew (${plan.farm.crew.length} Aniimo for ${plan.farm.needs.length} jobs):`);
  for (const c of plan.farm.crew) lines.push(`  ${label(c)} → ${plan.farm.needs.filter((n) => n.by === c.id).map((n) => `${n.facility ?? ''} ${n.ability} ${n.level}`.trim()).join(', ')}${c.jobsFromSpecies ? ' (job levels from species data; check this copy)' : ''}`);
  for (const n of plan.farm.missing) lines.push(`  MISSING: ${n.facility ?? ''} needs ${n.ability} ${n.level}${n.family ? ` from the ${n.family} family` : ''}; no free copy has it`);
  lines.push(`Homebuilding (${plan.home.residents.length}): ${plan.home.residents.map((c) => `${c.name} #${c.id} ${c.wishstarsPerDay}/day`).join('; ') || '—'} = ${plan.home.wishstarsPerDay} Wishstars/day${plan.home.jarTargetPerDay ? ` (jar fills at ${Math.round(plan.home.jarTargetPerDay)}/day)` : ''}`);
  lines.push(`Warehouse: ${plan.warehouse.length}${plan.warehouseCapacity !== null ? ` of ${plan.warehouseCapacity}` : ''}${plan.warehouseOverflow ? ` (OVER by ${plan.warehouseOverflow})` : ''}`);
  lines.push(`Release candidates (${plan.release.length}, weakest first; check each before releasing):`);
  for (const c of plan.release) lines.push(`  ${label(c)}: ${c.reason}`);
  if (plan.quests.length) {
    lines.push(`Open quests (${plan.quests.length}):`);
    for (const q of plan.quests) {
      if (q.missing) { lines.push(`  ${q.name}: not in the quest database`); continue; }
      lines.push(`  ${q.name} · ${q.type} · ${q.region || '—'} · ${q.source}`);
      for (const st of q.steps) lines.push(`    ${st.n}. [${st.kind}] ${st.text}`);
    }
  }
  lines.push(`Moves (${plan.moves.length}), in passes:`);
  for (const p of movePasses(plan.moves)) {
    lines.push(`  → ${p.to} (${p.moves.length}): ${p.hint}`);
    for (const m of p.moves) lines.push(`    ${m.box !== null ? `box ${m.box} · ` : ''}${m.name} #${m.id} (now ${m.from})`);
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, flag] = process.argv.slice(2);
  if (!file) { console.log('Usage: node planner/roster-plan.mjs ROSTER.json [--json]'); process.exit(1); }
  const plan = planRoster(JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
  console.log(flag === '--json' ? JSON.stringify(plan, null, 2) : report(plan));
}
