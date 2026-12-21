// Crawl MetaBot.GG's Aniimo database into veri/data/*.json.
//   node veri/crawl.mjs [--cache DIR] [--offline]
// Pages are cached in DIR (default .cache/metabot) so a rerun only fetches new pages; --offline
// parses the cache without any network access. Requests are spaced 1.1 s apart, under the site's
// published limit of about 60 per minute. MetaBot.GG asks for a link to each page its data came
// from, so every record keeps its `source` URL and the guides link to it.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, parseRegionProgression, slugLinks, parseQuest, parseCreature, parseTierList, parseRecommendedTeams, parseBoss, htmlLines } from './metabot-parse.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
const cacheDir = opt('--cache', join(here, '..', '.cache', 'metabot'));
const offline = args.includes('--offline');
const outDir = join(here, 'data');
const DELAY_MS = 1100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function page(path) {
  const file = join(cacheDir, `${path.replace(/^\/en\/aniimo\/?/, '') || 'index'}.html`);
  if (existsSync(file)) return readFileSync(file, 'utf8');
  if (offline) return null;
  await sleep(DELAY_MS);
  const res = await fetch(BASE + path, { headers: { 'user-agent': 'homeland-tracker-crawler (+https://github.com/ugurcuyumaz/homeland-tracker)' } });
  if (res.status === 429) {
    await sleep(1000 * Number(res.headers.get('retry-after') ?? 60));
    return page(path);
  }
  if (!res.ok) { console.warn(`skip ${path}: HTTP ${res.status}`); return null; }
  const html = await res.text();
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  return html;
}

async function crawlSection(section, slugs, parse) {
  const out = [];
  for (const slug of slugs) {
    const html = await page(`/en/aniimo/${section}/${slug}`);
    if (!html) continue;
    try { out.push(parse(html, slug)); } catch (e) { console.warn(`parse ${section}/${slug}: ${e.message}`); }
  }
  console.log(`${section}: ${out.length} of ${slugs.length}`);
  return out;
}

function speciesSlugs(creaturesHtml, teamsHtml) {
  const slugs = new Set(slugLinks(creaturesHtml, 'creatures'));
  const L = htmlLines(teamsHtml);
  const a = L.indexOf('Slot 1');
  const b = L.indexOf('Slot 2');
  for (const l of L.slice(a + 2, b)) slugs.add(l.split(' · ')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-'));
  return [...slugs].sort();
}

const build = (html) => html.match(/Verified against build ([\d.]+)/)?.[1] ?? '';
const write = (name, data, meta) => {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `${name}.json`), `${JSON.stringify({ meta, data }, null, 1)}\n`);
};

const index = {};
for (const p of ['quests', 'creatures', 'teams', 'tier-list', 'bosses']) index[p] = await page(`/en/aniimo/${p}`);
if (Object.values(index).some((v) => !v)) throw new Error('a list page is missing; run without --offline first');
const meta = (path) => ({ source: `${BASE}/en/aniimo/${path}`, gameBuild: build(index['tier-list']), crawledAt: new Date().toISOString().slice(0, 10), attribution: 'Data: MetaBot.GG (https://metabot.gg/en/aniimo), linked per record in `source`.' });

// Species pages link to more species (evolutions, teammates, "Other <element> Aniimo"); follow them
// until nothing new turns up. Form pages (species slug + "-<form>") are skipped: the species page
// already covers its forms.
const toSlug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
let slugs = speciesSlugs(index.creatures, index.teams);
let creatures = [];
for (;;) {
  const known = new Set(slugs);
  const found = new Set();
  for (const s of slugs) {
    const html = await page(`/en/aniimo/creatures/${s}`); // one at a time, to respect the rate limit
    if (html) for (const link of slugLinks(html, 'creatures')) found.add(link);
  }
  for (const name of parseTierList(index['tier-list']).best.map((b) => b.name)) found.add(toSlug(name));
  const fresh = [...found].filter((s) => !known.has(s) && !known.has(s.split('-')[0]) && !/^(fire|water|grass|lightning|ice|earth|wind|light|dark)$/.test(s));
  if (!fresh.length) break;
  slugs = [...slugs, ...fresh].sort();
}
creatures = await crawlSection('creatures', slugs, parseCreature);
write('aniimo', creatures.sort((x, y) => (x.number || '999').localeCompare(y.number || '999') || x.name.localeCompare(y.name)), meta('creatures'));
const quests = await crawlSection('quests', slugLinks(index.quests, 'quests'), parseQuest);
write('gorevler', quests, meta('quests'));
write('bosslar', await crawlSection('bosses', slugLinks(index.bosses, 'bosses'), parseBoss), meta('bosses'));
const progression = await page('/en/aniimo/regions/progression');
if (progression) write('bolgeler', parseRegionProgression(progression), meta('regions/progression'));
write('takimlar', { recommended: parseRecommendedTeams(index.teams), tierList: parseTierList(index['tier-list']) }, meta('teams'));
console.log(`done: ${outDir}`);
