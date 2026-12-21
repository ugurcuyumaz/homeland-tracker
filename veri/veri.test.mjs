import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlLines, decode, parseQuest, parseSkills, parseRecommendedTeams, parseRegionProgression, slugLinks } from './metabot-parse.mjs';
import { load, weaknessTable, counters, questsMatching, findAniimo, aniimoText } from './ara.mjs';
import { questGuide, encyclopedia, bossGuide, regionGuide } from './build-guides.mjs';
import { readFileSync } from 'node:fs';

const doc = (body) => `<html><body><nav>Menu</nav><a>Sign In</a>${body}<script>var x = "<p>hidden</p>";</script></body></html>`;

test('htmlLines drops scripts and the site header and decodes entities', () => {
  assert.deepEqual(htmlLines(doc('<h1>Godo&#x27;s &amp; co</h1><p>Lv<!-- --> 3</p>')), ["Godo's & co", 'Lv 3']);
  assert.equal(decode('&lt;a&gt; &#183;'), '<a> ·');
});

test('slugLinks finds unique section links without anchors', () => {
  const html = '<a href="/en/aniimo/quests/a-b#objectives"></a><a href="/en/aniimo/quests/a-b"></a><a href="/en/aniimo/quests/c"></a>';
  assert.deepEqual(slugLinks(html, 'quests'), ['a-b', 'c']);
});

test('parseQuest reads type, region, ordered steps, chapter and chain', () => {
  const step = (n, kind, text, acc = '') => `<li id="step-${n}" class="s"><span class="x_badgeSm">${kind}</span>${acc && `<span class="x_accExact">${acc}</span>`}<span class="x_stepText">${text}</span></li>`;
  const html = doc(`<span>📜</span><h1>Barren Beach (#4)</h1><span>Main story</span><span>Sunset Shoals</span>
    <p>Barren Beach is a Main story quest in Sunset Shoals with 2 objectives. It is quest 1 of 4 in A Joyful Gathering Place. the nearest transporter is Transporter in Crescent Bay. Waves.</p>
    <ol>${step(1, 'Talk', 'Talk to Chief Antara.', 'On map<!-- --> · <!-- -->Exact position')}${step(2, 'Defeat', 'Defeat the Tressixes.')}</ol>
    <h2>Quest chain</h2><p>Quests the game links before and after this one.</p><span>Unlocks</span><span>Bustling Gathering Place</span><span>MetaBot Desktop</span>`);
  const q = parseQuest(html, 'barren-beach');
  assert.equal(q.name, 'Barren Beach');
  assert.equal(q.number, 4);
  assert.equal(q.type, 'Main story');
  assert.equal(q.region, 'Sunset Shoals');
  assert.deepEqual(q.chapter, { name: 'A Joyful Gathering Place', part: 1, of: 4 });
  assert.equal(q.transporter, 'Transporter in Crescent Bay');
  assert.deepEqual(q.steps.map((s) => [s.n, s.kind, s.text, s.map]), [[1, 'Talk', 'Talk to Chief Antara.', 'On map · Exact position'], [2, 'Defeat', 'Defeat the Tressixes.', '']]);
  assert.deepEqual(q.chain, { Unlocks: ['Bustling Gathering Place'] });
});

test('parseSkills splits the skill table into rows', () => {
  const rows = ['ATK', 'Basic attack', 'Hits from range.', 'Dark', 'Utility', '—', '—', '—', 'Star Glide', 'Drops stars. Raises EP by', '?', '% for 10s.', '20 EP · 1s cooldown', 'Dark', 'Basic attack', '74', '20', '1 s'];
  assert.deepEqual(parseSkills(rows), [
    { name: 'Basic attack', description: 'Hits from range.', element: 'Dark', kind: 'Utility', power: '', ep: '', cooldown: '' },
    { name: 'Star Glide', description: 'Drops stars. Raises EP by …% for 10s.', element: 'Dark', kind: 'Basic attack', power: '74', ep: '20', cooldown: '1 s' },
  ]);
});

test('parseRecommendedTeams reads members, profile and shared weakness', () => {
  const html = doc(`<h3>Game-recommended Fire team</h3><b>Scorchhowl</b><span>DPS<!-- --> · <!-- -->Fire<!-- --> · <!-- -->Moderate</span><b>Stromp</b><span>Breaker · Fire · Hard to get</span>
    <span>Damage</span><span>Medium</span><span>Break</span><span>High</span><span>Healing</span><span>Low</span><span>Support</span><span>High</span><span>Energy</span><span>Low</span>
    <span>Shared weakness:</span><span>Water</span><span>Earth</span><span>·</span><span>Has a Pound skill for Tunneling foes</span>`);
  const [t] = parseRecommendedTeams(html);
  assert.equal(t.element, 'Fire');
  assert.deepEqual(t.members.map((m) => `${m.name}/${m.role}/${m.obtainability}`), ['Scorchhowl/DPS/Moderate', 'Stromp/Breaker/Hard to get']);
  assert.equal(t.profile.Break, 'High');
  assert.deepEqual(t.sharedWeakness, ['Water', 'Earth']);
  assert.equal(t.pound, 'Has a Pound skill for Tunneling foes');
});

test('parseRegionProgression reads the region table and conditional spawns', () => {
  const cells = (xs) => xs.map((x) => `<td>${x}</td>`).join('');
  const html = doc(`<table>${cells(['Region', 'Levels', 'Species', 'Conditional', 'Bosses', 'Chests', 'Quests', 'Nimbus Fields', '5–15', '18', '6', '2', '72', '4', 'Sunset Shoals', '—', '15', '13', '1', '56', '19'])}</table>
    <p>Every region's spawns</p><h2>Every conditional encounter</h2><span>Time of day</span><span>41</span>
    <b>Bulbly</b><span>Time of day</span><span>Nighttime</span><span>Found in</span><span>Tideblossom Coast</span>
    <b>Blazen · Timberline Form</b><span>Other condition</span><span>Requires the Wayfarer I title.</span><h2>Collection and research ladders</h2>`);
  const r = parseRegionProgression(html);
  assert.deepEqual(r.regions.map((x) => [x.name, x.levels, x.quests]), [['Nimbus Fields', '5–15', 4], ['Sunset Shoals', '', 19]]);
  assert.deepEqual(r.conditional, [
    { name: 'Bulbly', conditions: ['Time of day'], details: ['Nighttime'], foundIn: ['Tideblossom Coast'] },
    { name: 'Blazen · Timberline Form', conditions: ['Other condition'], details: ['Requires the Wayfarer I title.'], foundIn: [] },
  ]);
});

// The committed database: catches a crawl or parser change that silently loses data.
const creatures = load('aniimo');
const quests = load('gorevler');
const bosses = load('bosslar');
const teams = load('takimlar');
const regions = load('bolgeler');

test('database covers every Aniimo, quest, boss and region', () => {
  assert.ok(creatures.length >= 140, `${creatures.length} Aniimo`);
  assert.ok(quests.length >= 262, `${quests.length} quests`);
  assert.ok(bosses.length >= 27, `${bosses.length} bosses`);
  assert.equal(teams.recommended.length, 8);
  assert.equal(regions.regions.length, 24);
  assert.ok(regions.conditional.length >= 120);
  assert.equal(new Set(creatures.map((c) => c.name)).size, creatures.length, 'no duplicate Aniimo');
});

test('every record is complete and links to its source page', () => {
  for (const c of creatures) {
    assert.ok(c.source.startsWith('https://metabot.gg/en/aniimo/creatures/'), c.slug);
    assert.ok(c.elements.length && c.role && Number(c.statTotal) > 0, c.slug);
    assert.equal(Object.values(c.stats).reduce((a, b) => a + b, 0), Number(c.statTotal), `${c.name} stats add up`);
  }
  assert.ok(creatures.filter((c) => c.skills.length).length >= creatures.length - 5, 'skills parsed');
  for (const q of quests) {
    assert.ok(q.steps.length > 0 || q.summary.includes('with 0 objectives'), `${q.slug} has steps`);
    assert.ok(q.steps.every((s, i) => s.n === i + 1 && s.text), `${q.slug} steps in order`);
  }
  for (const b of bosses) assert.ok(b.region && b.weakTo && b.bestDamage.length, b.slug);
});

test('evolutions and teams only name known Aniimo', () => {
  const names = new Set(creatures.map((c) => c.name));
  for (const c of creatures) {
    const m = c.evolution.match(/evolves into ([^(.]*)/);
    if (m) for (const n of m[1].split(/, | or | and /)) assert.ok(names.has(n.trim()), `${c.name} -> ${n}`);
  }
  for (const r of Object.values(teams.tierList.roles)) for (const t of Object.values(r)) for (const x of t) assert.ok(names.has(x.name), x.name);
  for (const t of teams.recommended) for (const m of t.members) assert.ok(names.has(m.name), m.name);
});

test('search helpers find Aniimo, quests and counters', () => {
  assert.equal(findAniimo(creatures, 'celestis').name, 'Celestis');
  assert.match(aniimoText(findAniimo(creatures, 'Celestis')), /Star Glide/);
  assert.ok(questsMatching(quests, 'barren beach').some((q) => q.name === 'Barren Beach'));
  const weak = weaknessTable(creatures);
  assert.ok(weak.Fire.includes('Water'));
  const r = counters(creatures, 'Fire', weak);
  assert.ok(r.dps.length > 0 && r.dps.every((c) => c.elements.some((e) => weak.Fire.includes(e))));
});

test('generated guides list every quest, Aniimo and boss and match the committed files', () => {
  const read = (n) => readFileSync(new URL(`../rehber/${n}`, import.meta.url), 'utf8');
  const meta = (n) => JSON.parse(readFileSync(new URL(`./data/${n}.json`, import.meta.url), 'utf8'));
  const g = questGuide(meta('gorevler'), regions.regions);
  for (const q of quests) assert.ok(g.includes(q.name), q.name);
  assert.equal(g, read('GOREVLER.md'));
  const e = encyclopedia(meta('aniimo'));
  for (const c of creatures) assert.ok(e.includes(`## ${c.name}\n`), c.name);
  assert.equal(e, read('ANIIMO_ANSIKLOPEDI.md'));
  assert.equal(bossGuide(meta('bosslar')), read('BOSSLAR.md'));
  assert.equal(regionGuide(meta('bolgeler')), read('BOLGELER.md'));
});
