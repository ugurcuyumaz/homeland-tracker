// Search the Aniimo database from the command line.
//   node db/search.mjs aniimo <name>         one Aniimo: stats, skills, where, evolution, teams
//   node db/search.mjs quest <words>         quests whose name or steps contain the words, with steps
//   node db/search.mjs boss <name>           boss: where, weakness, counters
//   node db/search.mjs region <region>       Aniimo that spawn in a region, conditional ones and bosses
//   node db/search.mjs team <element|role>   game-recommended team for an element, or the tier list for a role
//   node db/search.mjs counter <element>     best Aniimo to bring against an element
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ELEMENTS } from './metabot-parse.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const load = (n) => JSON.parse(readFileSync(join(here, 'data', `${n}.json`), 'utf8')).data;
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, '');
const has = (hay, needle) => norm(hay).includes(norm(needle));

// Base damage multipliers MetaBot shows on every page: 1.6× when super-effective, 0.625× when resisted.
// Which element beats which is read from the creatures' own "weak to" lines.
export function weaknessTable(creatures) {
  const weak = {};
  for (const c of creatures) {
    if (c.elements.length !== 1) continue;
    const m = c.matchups.match(/is weak to (.*?)(?: and resists| and has|\.$)/);
    if (m) weak[c.elements[0]] = m[1].split(/, | and /).map((x) => x.trim()).filter((x) => ELEMENTS.includes(x));
  }
  return weak;
}

export function findAniimo(creatures, q) {
  return creatures.find((c) => norm(c.name) === norm(q)) ?? creatures.find((c) => has(c.name, q));
}

export function aniimoText(c) {
  const lines = [`${c.name} · No.${c.number || '—'} · ${c.elements.join('/')} · ${c.role} · ${c.stage} · tier ${c.roleTier} · ${c.obtainability}`];
  lines.push(`Stats: ${Object.entries(c.stats).map(([k, v]) => `${k} ${v}`).join(', ')} (total ${c.statTotal}), catch rate ${c.catchRate}`);
  if (c.spawns.length) lines.push(`Where: ${c.spawns.map((s) => `${s.area} Lv ${s.levels}${s.form !== 'Basic' ? ` (${s.form})` : ''}`).join('; ')}`);
  else if (c.howToGet) lines.push(`How: ${c.howToGet.split(' — ').slice(0, 2).join(': ')}`);
  if (c.evolution) lines.push(`Evolution: ${c.evolution} ${c.evolveAt.join('; ')}`.trim());
  if (c.matchups) lines.push(`Matchups: ${c.matchups}`);
  if (c.trait) lines.push(`Trait: ${c.trait}${c.traitEffect ? ` — ${c.traitEffect}` : ''}`);
  for (const k of c.skills) lines.push(`  • ${k.name} [${[k.element, k.kind, k.power && `power ${k.power}`, k.ep && `${k.ep} EP`, k.cooldown].filter(Boolean).join(', ')}] ${k.description}`);
  for (const t of c.teams) lines.push(`Team (${t.label}): ${t.members.map((m) => `${m.name} ${m.role}`).join(', ')}`);
  if (c.homeJobs.length) lines.push(`Homeland: ${c.homeJobs.join(', ')}`);
  lines.push(c.source);
  return lines.join('\n');
}

export function questsMatching(quests, q) {
  const words = q.split(/\s+/).filter(Boolean);
  return quests.filter((x) => words.every((w) => has(`${x.name} ${x.region} ${x.chapter?.name ?? ''} ${x.steps.map((s) => s.text).join(' ')}`, w)));
}

export function questText(x) {
  return [`${x.name} · ${x.type} · ${x.region || '—'}${x.chapter ? ` · ${x.chapter.name} ${x.chapter.part}/${x.chapter.of}` : ''}`, ...x.steps.map((s) => `  ${s.n}. [${s.kind}] ${s.text}`), x.source].join('\n');
}

export function counters(creatures, element, weak = weaknessTable(creatures)) {
  const beats = Object.entries(weak).filter(([, w]) => w.includes(element)).map(([e]) => e);
  const good = (role) => creatures
    .filter((c) => c.role === role && c.elements.some((e) => (weak[element] ?? []).includes(e)))
    .sort((a, b) => 'SABCD'.indexOf(a.roleTier) - 'SABCD'.indexOf(b.roleTier) || Number(b.statTotal) - Number(a.statTotal));
  return { superEffective: weak[element] ?? [], resistedBy: beats, dps: good('DPS').slice(0, 5), breakers: good('Breaker').slice(0, 5) };
}

function main([cmd, ...rest]) {
  const q = rest.join(' ');
  const creatures = load('aniimo');
  if (cmd === 'aniimo') {
    const c = findAniimo(creatures, q);
    return c ? aniimoText(c) : `Not found: ${q}`;
  }
  if (cmd === 'quest') {
    const found = questsMatching(load('quests'), q);
    return found.length ? `${found.length} quests\n\n${found.slice(0, 10).map(questText).join('\n\n')}` : `Not found: ${q}`;
  }
  if (cmd === 'boss') {
    const b = load('bosses').find((x) => has(x.name, q));
    if (!b) return `Not found: ${q}`;
    return [`${b.name} · ${b.element} · ${b.level || '?'} · ${b.region} · weak to: ${b.weakTo}`, b.where, `Damage: ${b.bestDamage.map((x) => x.name).join(', ')}`, `Breakers: ${b.bestBreakers.map((x) => x.name).join(', ')}`, `Supports: ${b.supports.map((x) => x.name).join(', ')}`, `Easiest team: ${b.easiestTeam.join(', ')}`, b.source].join('\n');
  }
  if (cmd === 'region') {
    const here = creatures.filter((c) => c.spawns.some((s) => has(s.area, q))).map((c) => {
      const info = [...new Set(c.spawns.filter((s) => has(s.area, q)).map((s) => [s.levels !== '—' && `Lv ${s.levels}`, s.form !== 'Basic' && s.form].filter(Boolean).join(' ')))].filter(Boolean);
      return info.length ? `${c.name} (${info.join(', ')})` : c.name;
    });
    const cond = load('regions').conditional.filter((c) => c.foundIn.some((f) => has(f, q))).map((c) => `${c.name}: ${c.conditions.join(', ')} ${c.details.join(' ')}`.trim());
    const bosses = load('bosses').filter((b) => has(b.region, q)).map((b) => `${b.name} (${b.level || '?'})`);
    return [`Aniimo: ${here.join(', ') || '—'}`, `Conditional: ${cond.join(' | ') || '—'}`, `Boss: ${bosses.join(', ') || '—'}`].join('\n');
  }
  if (cmd === 'team') {
    const t = load('teams');
    const rec = t.recommended.find((x) => norm(x.element) === norm(q));
    if (rec) return `${rec.element}: ${rec.members.map((m) => `${m.name} (${m.role})`).join(', ')} · shared weakness ${rec.sharedWeakness.join(', ')}`;
    const role = Object.keys(t.tierList.roles).find((r) => norm(r) === norm(q));
    if (role) return Object.entries(t.tierList.roles[role]).map(([k, xs]) => `${k}: ${xs.map((x) => x.name).join(', ')}`).join('\n');
    return `Give an element or a role: ${ELEMENTS.join(', ')}, DPS, Breaker, Support, Healer, Regen`;
  }
  if (cmd === 'counter') {
    const el = ELEMENTS.find((e) => norm(e) === norm(q));
    if (!el) return `Give an element: ${ELEMENTS.join(', ')}`;
    const r = counters(creatures, el);
    return [`${el} takes extra damage from: ${r.superEffective.join(', ') || '—'}`, `DPS: ${r.dps.map((c) => `${c.name} (${c.elements.join('/')}, ${c.roleTier})`).join(', ')}`, `Breaker: ${r.breakers.map((c) => `${c.name} (${c.elements.join('/')}, ${c.roleTier})`).join(', ')}`].join('\n');
  }
  return readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 7).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(main(process.argv.slice(2)));
