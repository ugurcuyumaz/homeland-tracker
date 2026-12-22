// Writes guides/HOMELAND_RECIPES.md from the recipe catalog (snapshot plus catalog-patches.json).
//   node planner/build-recipe-guide.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defaultCatalogPath, loadCatalog, readJson } from './catalog.mjs';

export const guidePath = fileURLToPath(new URL('../guides/HOMELAND_RECIPES.md', import.meta.url));
const referencePath = fileURLToPath(new URL('./aniimo-reference.json', import.meta.url));
const TEMPERATURE = { '-2': 'Freeze', '-1': 'Cool', 1: 'Warm', 2: 'Scorching' };

const items = (rows) => (rows ?? []).map((r) => `${r.quantity} ${r.name}`).join(' + ') || '—';
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- |').join('')}`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
// A stage can repeat an ability (start and finish of the same job); list each one once.
const workers = (r) => [...new Set((r.workStages ?? []).filter((s) => s.ability).map((s) => `${s.ability} ${s.recommendedLevel ?? '?'}`))].join(', ') || '—';
const time = (r) => {
  if (r.baseGrowSeconds) return `${+(r.baseGrowSeconds / 60).toFixed(1)} min growth`;
  const parts = [];
  if (r.workerReferenceSeconds) parts.push(`${r.workerReferenceSeconds} s`);
  if (r.electricNominalSeconds) parts.push(`${r.electricNominalSeconds} s electric`);
  return parts.join(' / ') || '—';
};
const climate = (r) => [TEMPERATURE[r.temperature], r.light === 'required' ? 'Light' : null].filter(Boolean).join(', ') || '—';
const price = (r) => {
  const p = r.outputs?.[0]?.coopHomeCoinPerUnit;
  return typeof p === 'number' ? p.toLocaleString('en-US') : '—';
};

export function buildGuide() {
  const { recipes } = loadCatalog();
  const { facilities, referenceBuild, asOfUTC } = readJson(defaultCatalogPath);
  const { forms } = JSON.parse(readFileSync(referencePath, 'utf8'));

  const familyRows = recipes.filter((r) => r.family).map((r) => {
    const level = Math.max(...r.workStages.map((s) => s.recommendedLevel ?? 1));
    const fit = [...new Set(forms.filter((f) => f.family === r.family && (f.work?.Leisure ?? 0) >= level).map((f) => f.name))];
    return [r.facility, r.recipeName, r.family, level, fit.join(', ')];
  });

  const out = [
    '# Homeland facilities and recipes',
    '',
    `All ${recipes.length} recipes by facility. Generated from the recipe catalog by \`node planner/build-recipe-guide.mjs\`; don't edit by hand. The data is game build ${referenceBuild} (${asOfUTC.slice(0, 10)}) from [aniimo-homeland-planner](https://github.com/Shinumino/aniimo-homeland-planner/blob/main/data.js), plus the later changes in \`planner/catalog-patches.json\`. If the in-game Formula panel differs, the game wins.`,
    '',
    '## Facilities that accept one Aniimo family',
    '',
    'These Leisure facilities only work with one evolution family per product. A worker from another family leaves the facility at "No productivity", even with a high Leisure level. Every other facility only looks at the ability.',
    '',
    table(['Facility', 'Recipe', 'Family', 'Leisure level', 'Members at that level'], familyRows),
    '',
    'Star, Petals and Pearl were checked in game on 22 December 2026: each stood still without its family and started once a member was added. The other rows come from the game data. Members are species whose listed forms reach the level; check the exact copy on its Homeland screen.',
    '',
    '## How to read the tables',
    '',
    '- **Lv** is the facility level that unlocks the recipe.',
    '- **Time** is one batch: growth time for fields and trees, otherwise the catalog\'s reference time with a worker and, where published, on electricity.',
    '- **Worker** is the ability and level the recipe lists.',
    '- **Climate:** one step short runs at 80% speed, two steps short or the opposite climate at 50%. Details: [climate and layout rules](../planner/sources/HOMELAND-CLIMATE-AND-LAYOUT.md).',
    '- **Price** is Home Coin per unit in the Co-op Store. "—" means unknown or not sellable. Check it in game before selling.',
  ];
  for (const f of facilities) {
    const rows = recipes.filter((r) => r.facility === f.name).sort((a, b) => a.facilityLevel - b.facilityLevel || a.recipeName.localeCompare(b.recipeName, 'en'));
    const unlock = f.levels.filter((l) => l.rv != null).map((l) => `Lv${l.lv} RV${l.rv}`).join(' · ');
    if (!rows.length && !unlock) continue;
    out.push('', `## ${f.name}`, '');
    if (unlock) out.push(`Unlocks: ${unlock}`);
    if (rows.length) {
      if (unlock) out.push('');
      out.push(table(['Lv', 'Recipe', 'Inputs', 'Output', 'Time', 'Worker', 'Climate', 'Price'],
        rows.map((r) => [r.facilityLevel, r.recipeName + (r.patchNote ? ' (changed 10 Dec)' : ''), items(r.inputs), items(r.outputs), time(r), workers(r), climate(r), price(r)])));
    }
  }
  return out.join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(guidePath, buildGuide());
  console.log('Wrote ' + guidePath);
}
