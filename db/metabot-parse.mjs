// Parsers for MetaBot.GG Aniimo pages (https://metabot.gg/en/aniimo). They take saved HTML and
// return plain objects. Pure functions: no network, no file access, so they can be tested offline.
// MetaBot.GG asks for a link to the page each fact came from; every record keeps its `source` URL.

export const BASE = 'https://metabot.gg';
export const ELEMENTS = ['Fire', 'Water', 'Grass', 'Lightning', 'Ice', 'Earth', 'Wind', 'Light', 'Dark'];
export const ROLES = ['DPS', 'Breaker', 'Healer', 'Support', 'Regen'];
const SKILL_KINDS = new Set(['Physical', 'Magical', 'Utility', 'Basic attack']);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decode(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

// Visible text of a page as trimmed lines, starting after the site header ("Sign In").
export function htmlLines(html) {
  const text = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, '\n');
  const lines = decode(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const start = lines.indexOf('Sign In');
  return start >= 0 ? lines.slice(start + 1) : lines;
}

const idx = (L, key, from = 0) => L.indexOf(key, from);
const findIdx = (L, pred, from = 0) => {
  for (let i = Math.max(0, from); i < L.length; i++) if (pred(L[i] ?? '', i)) return i;
  return -1;
};
const inner = (s) => decode(s.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')).trim();

// Every link to /en/aniimo/<section>/<slug> on a page, unique, without anchors.
export function slugLinks(html, section) {
  const re = new RegExp(`/en/aniimo/${section}/([a-z0-9-]+)(?=["#?\\\\])`, 'g');
  return [...new Set([...html.matchAll(re)].map((m) => m[1]))].sort();
}

export function parseQuest(html, slug) {
  const L = htmlLines(html);
  const i = idx(L, '📜');
  if (i < 0) throw new Error(`quest page without title: ${slug}`);
  const title = L[i + 1].match(/^(.*) \(#(\d+)\)$/);
  const name = title ? title[1] : L[i + 1];
  const q = { slug, name, number: title ? Number(title[2]) : null, type: L[i + 2], region: L[i + 3] === 'Objectives' ? '' : L[i + 3] };
  q.summary = L.find((l) => l.startsWith(`${name} is a `) && l.includes(' at a glance') === false && /objectives?\b/.test(l) && l.includes('quest in')) ?? '';
  const ch = q.summary.match(/It is quest (\d+) of (\d+) in (?:the )?(.*?)(?: chapter)?\./);
  q.chapter = ch ? { name: ch[3], part: Number(ch[1]), of: Number(ch[2]) } : null;
  const glance = idx(L, `${name} at a glance`);
  q.overview = glance >= 0 ? L[glance + 1] : '';
  q.steps = [...html.matchAll(/<li id="step-(\d+)"[\s\S]*?<\/li>/g)].map((m) => {
    const b = m[0];
    return {
      n: Number(m[1]),
      kind: inner(b.match(/badgeSm">([\s\S]*?)<\/span>/)?.[1] ?? ''),
      text: inner(b.match(/stepText[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? ''),
      map: inner(b.match(/_acc\w+">([\s\S]*?)<\/span>/)?.[1] ?? ''),
    };
  });
  q.chain = {};
  const c = idx(L, 'Quests the game links before and after this one.');
  if (c >= 0) {
    let cur = null;
    for (const l of L.slice(c + 1, c + 40)) {
      if (l === 'MetaBot Desktop') break;
      if (/^(Unlocks|Requires|Unlocked by|Follows|Leads to|Previous|Next|Prerequisites?)$/.test(l)) q.chain[cur = l] = [];
      else if (cur) q.chain[cur].push(l);
    }
  }
  q.transporter = L.join('\n').match(/nearest transporter is (.*?)\./)?.[1] ?? '';
  q.source = `${BASE}/en/aniimo/quests/${slug}`;
  return q;
}

// Skill table rows: name, description lines, element, kind, power, EP, cooldown.
export function parseSkills(rows) {
  const out = [];
  let start = rows[0] === 'ATK' ? 1 : 0;
  for (let i = start + 1; i < rows.length; i++) {
    if (!SKILL_KINDS.has(rows[i]) || !(ELEMENTS.includes(rows[i - 1]) || rows[i - 1] === '—')) continue;
    const body = rows.slice(start, i - 1).filter((r) => r !== '?' && !/^\d+ EP · /.test(r) && !/^\d+s? cooldown$/.test(r));
    const [power, ep, cooldown] = rows.slice(i + 1, i + 4).map((v) => (v === '—' ? '' : v));
    out.push({ name: body[0] ?? '', description: body.slice(1).join(' … ').replace(/ … %/g, ' …%'), element: rows[i - 1] === '—' ? '' : rows[i - 1], kind: rows[i], power, ep, cooldown });
    start = i + 4;
    i = start;
  }
  return out;
}

export function parseCreature(html, slug) {
  const L = htmlLines(html);
  const c = { slug, source: `${BASE}/en/aniimo/creatures/${slug}` };
  // Header: breadcrumb "Creatures", the name twice, a subtitle, the tags, then "Aniidex".
  const dex = idx(L, 'Aniidex');
  const total = idx(L, 'Stat total');
  const a = dex >= 0 && dex < total ? dex : total;
  let t = a - 1;
  while (t > 2 && L[t - 1] !== L[t - 2] && !(L[t - 2] === '🐾' && L[t - 1] === L[t - 3])) t--;
  if (a < 0 || t <= 1) throw new Error(`creature page without header: ${slug}`);
  c.name = L[t - 1];
  const tags = L.slice(t + 1, a);
  c.elements = tags.filter((x) => ELEMENTS.includes(x));
  c.role = tags.find((x) => ROLES.includes(x)) ?? '';
  c.stage = tags.find((x) => !ELEMENTS.includes(x) && !ROLES.includes(x)) ?? '';
  c.aniilog = a === dex ? L[a + 1] : '';
  c.number = c.aniilog.match(/No\. (\d+)/)?.[1] ?? '';
  for (const [key, label] of [['statTotal', 'Stat total'], ['catchRate', 'Catch rate'], ['forms', 'Forms']]) {
    const k = idx(L, label, a);
    c[key] = k >= 0 ? L[k + 1] : '';
  }
  const tier = findIdx(L, (l) => /^\w+ tier$/.test(l), a);
  c.roleTier = tier >= 0 ? L[tier + 1] : '';
  const more = idx(L, 'Read More');
  c.flavor = more > 0 ? L[more - 1] : '';
  const ob = findIdx(L, (l) => l.startsWith('Obtainability:'));
  c.obtainability = ob >= 0 ? L[ob].split(':')[1].trim().replace(/\.$/, '') : '';
  const how = findIdx(L, (l) => l === `How to get ${c.name}`);
  c.howToGet = how >= 0 ? L.slice(how + 2, how + 5).filter((l) => !/^\d+$/.test(l)).join(' — ') : '';
  c.spawns = [];
  const sp = findIdx(L, (l) => l.startsWith('Where ') && l.includes('spawns, by region'));
  if (sp >= 0) {
    for (let n = sp + 6; n + 4 < L.length && !L[n].startsWith('All Aniimo locations') && !L[n].startsWith('How to'); n += 5) {
      const row = { area: L[n], levels: L[n + 1], points: Number(L[n + 2]) || 0, form: L[n + 3] };
      const same = c.spawns.find((x) => x.area === row.area && x.levels === row.levels && x.form === row.form);
      if (same) same.points += row.points;
      else c.spawns.push(row);
    }
  }
  c.stats = {};
  const st = findIdx(L, (l) => l === `${c.name} base stats`);
  if (st >= 0) for (const s of ['HP', 'ATK', 'BREAK', 'P.DEF', 'M.DEF', 'REGEN']) c.stats[s] = Number(L[idx(L, s, st) + 1]) || 0;
  c.pathfinding = [];
  const pf = idx(L, 'Pathfinding');
  if (pf >= 0) for (let n = pf + 1; L[n + 1]?.startsWith('Lv.'); n += 2) c.pathfinding.push(`${L[n]} ${L[n + 1]}`);
  c.rank = L.find((l) => l.startsWith(`${c.name} ranks #`)) ?? '';
  const lead = idx(L, 'Lead skill');
  c.leadSkill = lead >= 0 ? L.slice(lead + 1, idx(L, 'Trait', lead)).join(' ').replace(/^(.*?) ·/, '$1 —') : '';
  const tr = idx(L, 'Trait');
  c.trait = tr >= 0 ? L[tr + 1] : '';
  const tr2 = tr >= 0 ? idx(L, 'Trait', tr + 1) : -1;
  c.traitEffect = tr2 >= 0 && L[tr2 + 2] === '—' ? L.slice(tr2 + 3, tr2 + 6).filter((x) => x !== '?' && x !== 'Skill').join(' … ').split(' … Element')[0] : '';
  const cd = idx(L, 'Cooldown');
  if (cd >= 0) {
    const end = findIdx(L, (l) => l.startsWith('A “?” marks') || l.startsWith('Strengths, weak'), cd);
    c.skills = parseSkills(L.slice(cd + 1, end));
  } else c.skills = [];
  c.matchups = L.find((l) => l.startsWith(`${c.name} is weak to`) || (l.startsWith(`${c.name} `) && l.includes(' resists '))) ?? '';
  const spc = idx(L, 'Spatial counters');
  c.spatial = spc >= 0 && L[spc + 1] !== 'Elements' ? L[spc + 2] ?? '' : '';
  c.evolution = L.find((l) => l.startsWith(`${c.name} evolves into`) || l.startsWith(`${c.name} does not evolve`) || l.startsWith(`${c.name} is the final stage`)) ?? '';
  c.evolveAt = c.evolution.includes(' evolves into ') ? L.filter((l) => /^Evolves (at|with|by|from|when)/.test(l)).slice(0, 3) : [];
  c.teams = [];
  const sug = idx(L, 'Suggested parties');
  const home = findIdx(L, (l) => l === `${c.name} in Homeland`);
  if (sug >= 0) {
    const seg = L.slice(sug + 1, home >= 0 ? home : sug + 200);
    for (let n = 0; n < seg.length; n++) {
      if (seg[n + 1] !== c.name || ROLES.includes(seg[n])) continue;
      const end = seg.indexOf('Damage', n);
      if (end < 0) break;
      const members = [];
      for (let m = n + 1; m < end; m++) {
        const [role, element, obtainability] = (seg[m + 1] ?? '').split(' · ');
        if (ROLES.includes(role)) members.push({ name: seg[m], role, element, obtainability });
      }
      const w = seg.indexOf('Shared weakness:', end);
      const wEnd = w >= 0 ? findIdx(seg, (l) => l.startsWith('·'), w) : -1;
      c.teams.push({ label: seg[n], members, sharedWeakness: w >= 0 ? seg.slice(w + 1, wEnd).join(', ') : '' });
      n = end;
    }
  }
  c.homeJobs = [];
  c.homeFacilities = [];
  if (home >= 0) {
    for (let n = home + 2; L[n + 1]?.startsWith('Lv.'); n += 2) c.homeJobs.push(`${L[n]} ${L[n + 1]}`);
    const fac = idx(L, 'Facilities it can work', home);
    for (let n = fac + 1; fac >= 0 && L[n + 1]?.startsWith('· '); n += 2) c.homeFacilities.push(`${L[n]} (${L[n + 1].slice(2)})`);
  }
  const good = findIdx(L, (l) => l === `Is ${c.name} good?`, home);
  c.verdict = good >= 0 ? L[good + 1] : '';
  return c;
}

// Calculated role tier list: { DPS: { S: [...], A: [...] }, ... } plus the best pick per role.
export function parseTierList(html) {
  const L = htmlLines(html);
  const out = { best: [], roles: {} };
  const bestStart = idx(L, 'How to get it');
  for (let n = bestStart + 1; n < L.length && L[n].startsWith('Best ') && L[n].endsWith(' Aniimo'); n += 6) {
    out.best.push({ role: L[n].slice(5, -7), tier: L[n + 1], name: L[n + 3], why: L[n + 4], howToGet: L[n + 5] });
  }
  let role = null;
  let tier = null;
  for (let n = bestStart + out.best.length * 6; n < L.length; n++) {
    const l = L[n];
    const r = l.match(/^Best (\w+) Aniimo$/);
    if (r && / ranked$/.test(L[n + 1] ?? '')) { role = r[1]; out.roles[role] = {}; tier = null; n++; continue; }
    if (!role) continue;
    if (/^(S|A|B|C|D)$/.test(l) && L[n + 1] === l) { tier = l; out.roles[role][tier] = []; n++; continue; }
    if (l === 'How the tiers are scored' || l.startsWith("On the game's own recommended list")) break;
    if (!tier || l === '★') continue;
    if (/^Ultimate: |team-effect skills?$|BREAK damage from its skills$/.test(l)) {
      const list = out.roles[role][tier];
      list[list.length - 1].note = l;
    } else out.roles[role][tier].push({ name: l, gamePick: L[n + 1] === '★' });
  }
  return out;
}

// Parties from the team builder page ("Game-recommended <Element> team").
export function parseRecommendedTeams(html) {
  const L = htmlLines(html);
  const teams = [];
  for (let n = 0; n < L.length; n++) {
    const m = L[n].match(/^Game-recommended (\w+) team$/);
    if (!m) continue;
    const end = idx(L, 'Damage', n);
    const members = [];
    for (let k = n + 1; k < end; k++) {
      const [role, element, obtainability] = (L[k + 1] ?? '').split(' · ');
      if (ROLES.includes(role)) members.push({ name: L[k], role, element, obtainability });
    }
    const profile = {};
    for (const key of ['Damage', 'Break', 'Healing', 'Support', 'Energy']) profile[key] = L[idx(L, key, end) + 1];
    const w = idx(L, 'Shared weakness:', end);
    const wEnd = findIdx(L, (l) => l.startsWith('·'), w);
    teams.push({ element: m[1], members, profile, sharedWeakness: L.slice(w + 1, wEnd), pound: L[wEnd].replace(/^·\s*/, '') || L[wEnd + 1] });
    n = end;
  }
  return teams;
}

// Boss page: where it stands, what it is weak to, and the counter picks MetaBot lists for it.
export function parseBoss(html, slug) {
  const L = htmlLines(html);
  const a = idx(L, 'Author');
  const h = idx(L, 'Bosses');
  if (h < 0 || a < 0) throw new Error(`boss page without header: ${slug}`);
  const b = { slug, source: `${BASE}/en/aniimo/bosses/${slug}`, name: L[h + 1], kind: L[h + 3], element: L[h + 4], level: '', region: '', weakTo: '' };
  for (const [key, label] of [['level', 'Level'], ['region', 'Region'], ['weakTo', 'Weak to']]) {
    const k = idx(L, label, h);
    if (k >= 0 && k < a) b[key] = L[k + 1];
  }
  const more = idx(L, 'Read More');
  const notesEnd = findIdx(L, (l) => l === 'Read More' || l === 'MetaBot Desktop', idx(L, 'Data Methodology'));
  b.notes = L.slice(idx(L, 'Data Methodology') + 1, notesEnd);
  b.where = L.find((l) => l.startsWith(`${b.name} guards`) || l.startsWith(`${b.name} appears`) || l.startsWith(`${b.name} spawns`) || l.startsWith(`${b.name} roams`)) ?? '';
  b.weakness = L.find((l) => l.startsWith(`${b.name} is `) && l.includes('extra damage')) ?? '';
  const list = (header) => {
    const h = findIdx(L, (l) => l === header || (l.startsWith(header) && header.endsWith('against')));
    const out = [];
    if (h < 0) return out;
    for (let n = h + 2; n + 1 < L.length && / · /.test(L[n + 1]) && ROLES.includes(L[n + 1].split(' · ')[0]); n += 2) {
      const [role, element, tier, rank, obtainability] = L[n + 1].split(' · ');
      out.push({ name: L[n], role, element, tier, rank, obtainability });
    }
    return out;
  };
  b.bestDamage = list('Best damage dealers against');
  b.bestBreakers = list('Best breakers');
  b.supports = list('Supports and healers');
  const easy = findIdx(L, (l) => l.startsWith('Easiest team for'));
  b.easiestTeam = [];
  if (easy >= 0) {
    const end = idx(L, 'Damage', easy);
    for (let n = easy + 1; n < end; n++) {
      const [role] = (L[n + 1] ?? '').split(' · ');
      if (ROLES.includes(role) && !ROLES.includes(L[n])) b.easiestTeam.push(`${L[n]} (${role})`);
    }
  }
  b.tips = [];
  const tips = findIdx(L, (l) => /tips?$/i.test(l) && l.includes(b.name.replace(/^Alpha /, '')) && l !== 'In-fight tips');
  if (tips >= 0) for (let n = tips + 1; n < tips + 12 && !/^See Also|FAQ$|^About /.test(L[n]); n++) if (!/^The game shows these tips/.test(L[n])) b.tips.push(L[n]);
  return b;
}

const CONDITIONS = new Set(['Time of day', 'Weather', 'One at a time', 'Prismana Flow', 'Other condition', 'Quest', 'Chest']);

// Region progression page: level band and contents of each region, and every Aniimo (or form)
// that only appears under a condition such as weather, time of day, a quest or a Prismana Flow.
export function parseRegionProgression(html) {
  const L = htmlLines(html);
  const regions = [];
  const h = findIdx(L, (l, i) => l === 'Region' && L[i + 1] === 'Levels' && L[i + 6] === 'Quests');
  if (h >= 0) {
    const num = (v) => (v === '—' ? 0 : Number(v));
    for (let n = h + 7; n + 6 < L.length && /^(\d+–\d+|—)$/.test(L[n + 1]); n += 7) {
      regions.push({ name: L[n], levels: L[n + 1] === '—' ? '' : L[n + 1], species: num(L[n + 2]), conditional: num(L[n + 3]), bosses: num(L[n + 4]), chests: num(L[n + 5]), quests: num(L[n + 6]) });
    }
  }
  const conditional = [];
  const s = idx(L, 'Every conditional encounter');
  const e = findIdx(L, (l) => l === 'Collection and research ladders' || l === 'See Also' || l.endsWith(' FAQ'), s);
  if (s >= 0) {
    let n = findIdx(L, (l, i) => i > s && l.length < 60 && !l.includes('. ') && !CONDITIONS.has(l) && !/^\d+$/.test(l) && CONDITIONS.has(L[i + 1]), s);
    while (n >= 0 && n < e) {
      const entry = { name: L[n], conditions: [], details: [], foundIn: [] };
      let k = n + 1;
      while (CONDITIONS.has(L[k])) entry.conditions.push(L[k++]);
      while (k < e && L[k] !== 'Found in' && !(CONDITIONS.has(L[k + 1]) && !CONDITIONS.has(L[k]))) entry.details.push(L[k++]);
      if (L[k] === 'Found in') {
        k++;
        while (k < e && !(CONDITIONS.has(L[k + 1]) && !CONDITIONS.has(L[k]))) { if (L[k] !== ',') entry.foundIn.push(L[k]); k++; }
      }
      conditional.push(entry);
      n = k;
    }
  }
  return { regions, conditional };
}
