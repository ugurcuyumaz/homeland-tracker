import { loadCatalog } from './catalog.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planRoster, loadSpecies, enrich, buildCrew, jobFamily, releaseList, report } from './roster-plan.mjs';

const species = loadSpecies();
const example = JSON.parse(readFileSync(new URL('./roster-example.json', import.meta.url), 'utf8'));
const copy = (id, name, extra = {}) => enrich({ id, species: name, ...extra }, species);

test('enrich fills role, elements, tier and Homeland jobs from species data', () => {
  const g = copy('g', 'Glacy');
  assert.equal(g.role, 'Healer');
  assert.deepEqual(g.elements, ['Water', 'Ice']);
  assert.equal(g.jobs.Hauling, 3, 'Carry is read as Hauling');
  assert.equal(copy('p', 'Irisalis', { form: 'Prismana Form' }).rare, true);
  assert.throws(() => copy('x', 'Notamon'), /Unknown species/);
});

test('every copy ends up in exactly one place', () => {
  const plan = planRoster(example, species);
  const places = [...plan.teams.flatMap((t) => t.members), ...plan.farm.crew, ...plan.home.residents, ...plan.warehouse, ...plan.release].map((c) => c.id);
  assert.equal(places.length, example.aniimo.length);
  assert.equal(new Set(places).size, example.aniimo.length);
});

test('teams take one DPS, one Breaker and one Healer or Support, and no species twice', () => {
  const plan = planRoster(example, species);
  assert.equal(plan.teams.length, 2);
  for (const t of plan.teams) {
    const roles = t.members.map((m) => m.role);
    assert.ok(roles.includes('DPS') && roles.includes('Breaker') && (roles.includes('Healer') || roles.includes('Support')), roles.join());
    assert.equal(new Set(t.members.map((m) => m.name)).size, t.members.length);
  }
  assert.equal(plan.teams[0].members[0].name, 'Stellarys', 'strongest DPS leads team 1');
});

test('saved teams are kept as they are', () => {
  const plan = planRoster({ ...example, teams: { count: 1, keep: [['a1', 'a2', 'a3', 'a4']] } }, species);
  assert.deepEqual(plan.teams[0].members.map((m) => m.id), ['a1', 'a2', 'a3', 'a4']);
  assert.equal(plan.teams[0].kept, true);
});

test('crew covers roaming jobs with as few copies as possible and gives dedicated jobs their own copy', () => {
  const copies = [copy('s', 'Shrubclaw', { jobs: { Earth: 3, Grass: 2, Hauling: 3 } }), copy('e', 'Emberpup', { jobs: { Fire: 1 } }), copy('f', 'Flameruff', { jobs: { Fire: 2 } })];
  const used = new Set();
  const { crew, missing } = buildCrew(copies, [
    { facility: 'Farmland', ability: 'Grass', level: 2 }, { facility: 'Farmland', ability: 'Earth', level: 2 },
    { facility: 'Storage Unit', ability: 'Carry', level: 3 }, { facility: 'Heat Furnace', ability: 'Fire', level: 1 },
  ], used);
  assert.deepEqual(crew.map((c) => c.id).sort(), ['e', 's']);
  assert.equal(missing.length, 0);
  assert.ok(used.has('s') && used.has('e') && !used.has('f'));
});

test('a job nobody can do is reported as missing', () => {
  const { missing } = buildCrew([copy('e', 'Emberpup', { jobs: { Fire: 1 } })], [{ facility: 'Sunlamp', ability: 'Light', level: 1 }, { facility: 'Well', ability: 'Water', level: 4 }], new Set());
  assert.deepEqual(missing.map((n) => n.ability), ['Light', 'Water']);
});

test('release never touches busy, locked or rare copies and keeps the strongest spare', () => {
  const copies = [copy('1', 'Celestis', { cp: 300 }), copy('2', 'Celestis', { cp: 200 }), copy('3', 'Celestis', { cp: 100, locked: true }), copy('4', 'Celestis', { cp: 50, form: 'Prismana Form' }), copy('5', 'Celestis', { cp: 400 })];
  const out = releaseList(copies, new Set(['5']), 1);
  assert.deepEqual(out.map((c) => c.id), ['2', '1'], 'weakest first; the busy copy already keeps the species');
  assert.deepEqual(releaseList(copies, new Set(), 1).map((c) => c.id), ['2', '1'], 'a locked copy is kept on top of the strongest one');
  assert.deepEqual(releaseList(copies.slice(0, 2), new Set(), 1).map((c) => c.id), ['2'], 'the strongest spare is kept');
  assert.ok(!out.some((c) => ['3', '4', '5'].includes(c.id)));
});

test('Homebuilding stops at the jar target and the report lists every section', () => {
  const plan = planRoster({ ...example, homebuilding: { slots: 6, jarCapacity: 540, collectEveryHours: 24 } }, species);
  assert.equal(plan.home.residents.length, 2);
  assert.equal(plan.home.wishstarsPerDay, 540);
  const text = report(plan);
  for (const h of ['Team 1', 'Farm crew', 'Homebuilding', 'Warehouse', 'Release candidates', 'Moves']) assert.match(text, new RegExp(h));
});

test('open quests come back with their steps', () => {
  const plan = planRoster(example, species);
  assert.equal(plan.quests[0].name, 'Barren Beach');
  assert.ok(plan.quests[0].steps.length >= 5);
  assert.match(report(planRoster({ ...example, activeQuests: ['No Such Quest'] }, species)), /not in the quest database/);
});

test('movePasses orders release first and lists each pass box by box', async () => {
  const { movePasses } = await import('./roster-plan.mjs');
  const passes = movePasses([
    { id: 'a', name: 'Zed', from: 'storage', box: 3, to: 'warehouse' },
    { id: 'b', name: 'Amo', from: 'storage', box: 1, to: 'warehouse' },
    { id: 'c', name: 'Bee', from: 'storage', box: 2, to: 'release' },
    { id: 'd', name: 'Cat', from: 'warehouse', box: null, to: 'team 1' },
    { id: 'e', name: 'Dog', from: 'warehouse', box: null, to: 'farm' },
  ]);
  assert.deepEqual(passes.map((p) => p.to), ['release', 'warehouse', 'farm', 'team 1']);
  assert.deepEqual(passes[1].moves.map((m) => m.id), ['b', 'a']);
  assert.equal(passes[1].boxes, 2);
  assert.match(passes[0].hint, /Manage/);
});

test('Leisure facilities only take a worker from the family their product needs', () => {
  const { recipes } = loadCatalog();
  assert.equal(jobFamily({ facility: 'Starfall Hammock', product: 'Star' }, recipes), 'Celestis');
  assert.equal(jobFamily({ facility: 'Nimbus Bed', product: 'Petals' }, recipes), 'Iris');
  assert.equal(jobFamily({ facility: 'Dewy House' }, recipes), 'Dewy', 'one family for every product');
  assert.equal(jobFamily({ facility: 'Farmland' }, recipes), null);
  assert.throws(() => jobFamily({ facility: 'Nimbus Bed' }, recipes), /set "product"/);
  assert.throws(() => jobFamily({ facility: 'Nimbus Bed', product: 'Star' }, recipes), /set "product"/);

  const aniimo = [{ id: 'turbo', species: 'Turbo', cp: 100 }, { id: 'star', species: 'Stellarys', cp: 900 }];
  const farm = { jobs: [{ facility: 'Starfall Hammock', product: 'Star', ability: 'Leisure', level: 3 }] };
  const plan = planRoster({ aniimo, teams: { count: 0 }, farm }, species);
  assert.deepEqual(plan.farm.crew.map((c) => c.id), ['star'], 'the weaker Turbo has Leisure 3 but the wrong family');
  const short = planRoster({ aniimo: aniimo.slice(0, 1), teams: { count: 0 }, farm }, species);
  assert.match(report(short), /MISSING: Starfall Hammock needs Leisure 3 from the Celestis family/);
});
