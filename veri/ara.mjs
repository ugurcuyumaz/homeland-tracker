// Search the Aniimo database from the command line.
//   node veri/ara.mjs aniimo <ad>          one Aniimo: stats, skills, where, evolution, teams
//   node veri/ara.mjs gorev <kelime>       quests whose name or steps contain the words, with steps
//   node veri/ara.mjs boss <ad>            boss: where, weakness, counters
//   node veri/ara.mjs bolge <bölge>        Aniimo that spawn in a region, conditional ones and bosses
//   node veri/ara.mjs takim <element|rol>  game-recommended team and the tier list for an element or role
//   node veri/ara.mjs karsi <element>      best Aniimo to bring against an element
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
  const lines = [`${c.name} · No.${c.number || '—'} · ${c.elements.join('/')} · ${c.role} · ${c.stage} · kademe ${c.roleTier} · ${c.obtainability}`];
  lines.push(`İstatistik: ${Object.entries(c.stats).map(([k, v]) => `${k} ${v}`).join(', ')} (toplam ${c.statTotal}), yakalama ${c.catchRate}`);
  if (c.spawns.length) lines.push(`Nerede: ${c.spawns.map((s) => `${s.area} Lv ${s.levels}${s.form !== 'Basic' ? ` (${s.form})` : ''}`).join('; ')}`);
  else if (c.howToGet) lines.push(`Nasıl: ${c.howToGet.split(' — ').slice(0, 2).join(': ')}`);
  if (c.evolution) lines.push(`Evrim: ${c.evolution} ${c.evolveAt.join('; ')}`.trim());
  if (c.matchups) lines.push(`Eşleşme: ${c.matchups}`);
  if (c.trait) lines.push(`Trait: ${c.trait}${c.traitEffect ? ` — ${c.traitEffect}` : ''}`);
  for (const k of c.skills) lines.push(`  • ${k.name} [${[k.element, k.kind, k.power && `güç ${k.power}`, k.ep && `${k.ep} EP`, k.cooldown].filter(Boolean).join(', ')}] ${k.description}`);
  for (const t of c.teams) lines.push(`Takım (${t.label}): ${t.members.map((m) => `${m.name} ${m.role}`).join(', ')}`);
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
    return c ? aniimoText(c) : `Bulunamadı: ${q}`;
  }
  if (cmd === 'gorev') {
    const found = questsMatching(load('gorevler'), q);
    return found.length ? `${found.length} görev\n\n${found.slice(0, 10).map(questText).join('\n\n')}` : `Bulunamadı: ${q}`;
  }
  if (cmd === 'boss') {
    const b = load('bosslar').find((x) => has(x.name, q));
    if (!b) return `Bulunamadı: ${q}`;
    return [`${b.name} · ${b.element} · ${b.level || '?'} · ${b.region} · zayıf: ${b.weakTo}`, b.where, `Hasar: ${b.bestDamage.map((x) => x.name).join(', ')}`, `Kırıcı: ${b.bestBreakers.map((x) => x.name).join(', ')}`, `Destek: ${b.supports.map((x) => x.name).join(', ')}`, `Kolay takım: ${b.easiestTeam.join(', ')}`, b.source].join('\n');
  }
  if (cmd === 'bolge') {
    const here = creatures.filter((c) => c.spawns.some((s) => has(s.area, q))).map((c) => `${c.name} (${c.spawns.filter((s) => has(s.area, q)).map((s) => `Lv ${s.levels}`).join(', ')})`);
    const cond = load('bolgeler').conditional.filter((c) => c.foundIn.some((f) => has(f, q))).map((c) => `${c.name}: ${c.conditions.join(', ')} ${c.details.join(' ')}`.trim());
    const bosses = load('bosslar').filter((b) => has(b.region, q)).map((b) => `${b.name} (${b.level || '?'})`);
    return [`Aniimo: ${here.join(', ') || '—'}`, `Koşullu: ${cond.join(' | ') || '—'}`, `Boss: ${bosses.join(', ') || '—'}`].join('\n');
  }
  if (cmd === 'takim') {
    const t = load('takimlar');
    const rec = t.recommended.find((x) => norm(x.element) === norm(q));
    if (rec) return `${rec.element}: ${rec.members.map((m) => `${m.name} (${m.role})`).join(', ')} · ortak zayıflık ${rec.sharedWeakness.join(', ')}`;
    const role = Object.keys(t.tierList.roles).find((r) => norm(r) === norm(q));
    if (role) return Object.entries(t.tierList.roles[role]).map(([k, xs]) => `${k}: ${xs.map((x) => x.name).join(', ')}`).join('\n');
    return `Element ya da rol yaz: ${ELEMENTS.join(', ')}, DPS, Breaker, Support, Healer, Regen`;
  }
  if (cmd === 'karsi') {
    const el = ELEMENTS.find((e) => norm(e) === norm(q));
    if (!el) return `Element yaz: ${ELEMENTS.join(', ')}`;
    const r = counters(creatures, el);
    return [`${el} şunlardan fazla hasar alır: ${r.superEffective.join(', ') || '—'}`, `DPS: ${r.dps.map((c) => `${c.name} (${c.elements.join('/')}, ${c.roleTier})`).join(', ')}`, `Breaker: ${r.breakers.map((c) => `${c.name} (${c.elements.join('/')}, ${c.roleTier})`).join(', ')}`].join('\n');
  }
  return readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 7).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(main(process.argv.slice(2)));
