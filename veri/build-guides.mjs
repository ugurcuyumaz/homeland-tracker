// Write the Turkish reference guides in rehber/ from veri/data/*.json.
//   node veri/build-guides.mjs
// Headings and explanations are Turkish; quest steps, skill names and descriptions stay in the
// game's English text so they match what the game shows. Every entry links to its MetaBot.GG page.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const load = (n) => JSON.parse(readFileSync(join(here, 'data', `${n}.json`), 'utf8'));
const out = (n, text) => writeFileSync(join(here, '..', 'rehber', n), text);

const TR_ROLE = { DPS: 'DPS (hasar)', Breaker: 'Breaker (kırıcı)', Healer: 'Healer (iyileştirici)', Support: 'Support (destek)', Regen: 'Regen (enerji)' };
const TR_TYPE = { 'Main story': 'Ana hikâye', 'Side quest': 'Yan görev', Journey: 'Yolculuk (Journey)', Clue: 'İpucu (Clue)', Rumor: 'Söylenti (Rumor)', Homeland: 'Homeland' };
const TR_COND = { 'Time of day': 'Günün saati', Weather: 'Hava', 'One at a time': 'Aynı anda bir tane', 'Prismana Flow': 'Prismana Flow', 'Other condition': 'Başka koşul', Quest: 'Görev', Chest: 'Sandık' };
const NO_REGION = 'Bölge belirtilmemiş';
// Regions in the order a player reaches them: by the lower end of their level band, unknown last.
export function regionOrder(regions) {
  const low = new Map(regions.map((r) => [r.name, r.levels ? Number(r.levels.split('–')[0]) : 999]));
  return (a, b) => (low.get(a) ?? 998) - (low.get(b) ?? 998) || a.localeCompare(b);
}
const TR_OBTAIN = { 'Easy to get': 'Kolay', Moderate: 'Orta', 'Hard to get': 'Zor' };
const TR_KIND = { Objective: 'Hedef', 'Go to': 'Git', Talk: 'Konuş', Collect: 'Topla', Defeat: 'Yen', Interact: 'Etkileş', Catch: 'Yakala' };
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const anchor = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/ /g, '-');
const header = (meta, title, intro) => `# ${title}\n\n> Bu dosya \`node veri/build-guides.mjs\` ile [MetaBot.GG](${meta.source}) verisinden üretilir; elle düzenleme bir sonraki üretimde silinir. Oyun sürümü ${meta.gameBuild || '?'}, veri tarihi ${meta.crawledAt}. Her kaydın sonundaki bağlantı verinin geldiği sayfadır. Görev adımları, beceri adları ve açıklamalar oyundaki İngilizce metindir.\n\n${intro}\n\n`;

function questBlock(q, heading = '####') {
  let s = `${heading} ${q.name}\n\n`;
  const story = q.summary.split(/(?<=\.) /).filter((x) => !/ is a .* quest in | unlocks |pinned on the map|nearest transporter|^It is quest \d/.test(x)).join(' ').replace(/,$/, '…');
  if (story) s += `${story}\n\n`;
  const where = [q.region, q.transporter && `en yakın ışınlayıcı: ${q.transporter}`].filter(Boolean).join(' · ');
  if (where) s += `${where}\n\n`;
  if (!q.steps.length) s += '_Oyun bu görev için ayrı adım listelemiyor; yukarıdaki işi yapınca biter._\n\n';
  else s += q.steps.map((st) => `${st.n}. **${TR_KIND[st.kind] ?? st.kind}:** ${st.text}${st.map ? ` _(haritada: ${st.map.includes('Exact') ? 'tam yer' : 'yaklaşık alan'})_` : ''}`).join('\n') + '\n\n';
  const chain = Object.entries(q.chain).filter(([, v]) => v.length && !(v.length === 1 && v[0] === q.name));
  if (chain.length) s += chain.map(([k, v]) => `${k === 'Unlocks' ? 'Açtığı görev' : k === 'Requires' ? 'Önce bitirilecek' : k}: ${v.join(', ')}`).join(' · ') + '\n\n';
  return `${s}[Harita ve adımlar](${q.source})\n\n`;
}

export function questGuide({ meta, data }, regions = []) {
  const seen = new Set();
  const quests = data.filter((q) => {
    const key = `${q.name}|${q.region}|${q.steps.map((st) => st.text).join('/')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const byRegion = regionOrder(regions);
  const byType = {};
  for (const q of quests) (byType[q.type] ??= []).push(q);
  const order = Object.keys(byType).sort((a, b) => (a === 'Main story' ? -1 : b === 'Main story' ? 1 : a.localeCompare(b)));
  let s = header(meta, 'Görev rehberi: bütün görevler ve nasıl yapılır', `${quests.length} görev. Adımlar oyundaki sırayla yazılıdır; "haritada" notu olan adımların yeri bağlantıdaki MetaBot.GG haritasında işaretlidir. Önce ana hikâyeyi ilerlet, çünkü bölgeleri, ışınlayıcıları ve Homeland'i o açar. Yan görevleri, Journey, Clue ve Rumor görevlerini bir bölgeye girince o bölgede topluca yap. Bölgeler seviye aralığına göre sıralıdır.`);
  s += '| Tür | Sayı |\n| --- | --- |\n' + order.map((t) => `| ${TR_TYPE[t] ?? t} | ${byType[t].length} |`).join('\n') + '\n\n';
  const main = byType['Main story'] ?? [];
  if (main.length) {
    s += '## Ana hikâye\n\nBölümler, bölgelerinin seviye aralığına göre tahmini oynanış sırasındadır; bölüm içindeki görevler oyunun kendi sırasındadır.\n\n';
    const chapters = {};
    for (const q of main) (chapters[q.chapter?.name ?? q.name] ??= []).push(q);
    const first = (qs) => qs.map((q) => q.region || '').sort(byRegion)[0];
    for (const [name, qs] of Object.entries(chapters).sort(([an, a], [bn, b]) => (an === 'Journey to Idyll' ? -1 : bn === 'Journey to Idyll' ? 1 : byRegion(first(a), first(b))))) {
      s += `### ${name}\n\n`;
      for (const q of qs.sort((a, b) => (a.chapter?.part ?? 0) - (b.chapter?.part ?? 0))) s += questBlock({ ...q, name: q.chapter ? `${q.chapter.part}/${q.chapter.of} · ${q.name}` : q.name });
    }
  }
  for (const t of order.filter((x) => x !== 'Main story')) {
    s += `## ${TR_TYPE[t] ?? t}\n\n`;
    const groups = {};
    for (const q of byType[t]) (groups[q.region || NO_REGION] ??= []).push(q);
    for (const r of Object.keys(groups).sort(byRegion)) {
      s += `### ${r}\n\n`;
      for (const q of groups[r].sort((a, b) => a.name.localeCompare(b.name))) s += questBlock(q);
    }
  }
  return s;
}

export function regionGuide({ meta, data }) {
  let s = header(meta, 'Bölgeler ve koşullu Aniimo', `${data.regions.length} bölge ve yalnızca bir koşul sağlanınca çıkan ${data.conditional.length} Aniimo ya da form. Koşul metinleri oyunun kendi metnidir.`);
  s += '## Bölgeler (seviye sırasıyla)\n\n| Bölge | Seviye | Tür | Koşullu | Boss | Sandık | Görev |\n| --- | --- | --- | --- | --- | --- | --- |\n';
  const byRegion = regionOrder(data.regions);
  for (const r of [...data.regions].sort((a, b) => byRegion(a.name, b.name))) s += `| ${r.name} | ${r.levels || '—'} | ${r.species} | ${r.conditional} | ${r.bosses} | ${r.chests} | ${r.quests} |\n`;
  s += '\n## Koşullu Aniimo\n\n| Aniimo / form | Koşul | Ayrıntı | Bölge |\n| --- | --- | --- | --- |\n';
  for (const c of data.conditional) s += `| ${cell(c.name)} | ${c.conditions.map((x) => TR_COND[x] ?? x).join(', ')} | ${cell(c.details.join(' · '))} | ${c.foundIn.join(', ') || '—'} |\n`;
  return s;
}

const elems = (c) => c.elements.join('/') || '—';
// Aniilog number with its book: Breezy Plains (BP), Whisperwake Isles (WI), or the season keepsakes (K).
export const dexNo = (c) => {
  const book = /Whisperwake/.test(c.aniilog) ? 'WI' : /Breezy/.test(c.aniilog) ? 'BP' : /Season (\d+) Keepsake/.test(c.aniilog) ? `K${c.aniilog.match(/Season (\d+)/)[1]}` : '';
  return [book, c.number].filter(Boolean).join(' ') || '—';
};
const dexOrder = (c) => `${{ BP: 1, WI: 2, K1: 3, K2: 4 }[dexNo(c).split(' ')[0]] ?? 5}${c.number || '999'}${c.name}`;
const TR_SOURCE = { Evolution: 'Evrim', Egg: 'Yumurta', 'Story choice': 'Hikâye seçimi', 'Battle transformation': 'Savaş dönüşümü', 'Wild spawn': 'Vahşi' };
const sourceTr = (c) => {
  const first = c.howToGet.split(' — ')[0];
  return TR_SOURCE[first] ?? (first.startsWith('The game files list no') ? 'Bilinen kaynak yok' : first);
};
const lowLevel = (sp) => Number(sp.levels.split('–')[0]) || 999;
export function encyclopedia({ meta, data }) {
  let s = header(meta, 'Aniimo ansiklopedisi: bütün Aniimo özellikleri', `${data.length} tür. Kademe (S, A, B, C, D) MetaBot.GG'nin kendi rolü içindeki hesaplı sıralamasıdır: istatistik, beceri ve oyunun kendi önerisi. Elde etme zorluğu oyundaki yakalanma ve kaynak bilgisine göredir.`);
  data = [...data].sort((a, b) => dexOrder(a).localeCompare(dexOrder(b)));
  s += '## Özet tablo\n\nNo: BP Breezy Plains Aniilog, WI Whisperwake Isles Aniilog, K1 ve K2 Sezon 1 ve 2 hatıraları (Keepsakes), — hikâye ya da özel. "İlk yer" en düşük seviyede çıktığı bölgedir.\n\n| No | Aniimo | Element | Rol | Aşama | Kademe | Toplam | Elde etme | İlk yer |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n';
  for (const c of data) {
    const best = [...c.spawns].sort((a, b) => lowLevel(a) - lowLevel(b))[0];
    s += `| ${dexNo(c)} | [${c.name}](#${anchor(c.name)}) | ${elems(c)} | ${c.role} | ${c.stage} | ${c.roleTier} | ${c.statTotal} | ${TR_OBTAIN[c.obtainability] ?? c.obtainability} | ${best ? `${best.area} (Lv ${best.levels})` : cell(sourceTr(c))} |\n`;
  }
  s += '\n';
  for (const c of data) {
    s += `## ${c.name}\n\n`;
    s += `${dexNo(c)} · ${elems(c)} · ${TR_ROLE[c.role] ?? c.role} · ${c.stage} · kademe ${c.roleTier || '—'} · yakalama ${c.catchRate || '—'} · elde etme ${TR_OBTAIN[c.obtainability] ?? c.obtainability}\n\n`;
    if (Object.keys(c.stats).length) s += `| HP | ATK | BREAK | P.DEF | M.DEF | REGEN | Toplam |\n| --- | --- | --- | --- | --- | --- | --- |\n| ${['HP', 'ATK', 'BREAK', 'P.DEF', 'M.DEF', 'REGEN'].map((k) => c.stats[k]).join(' | ')} | ${c.statTotal} |\n\n`;
    if (c.howToGet) s += `**Nasıl elde edilir:** ${c.howToGet.split(' — ').slice(0, 2).join(': ')}\n\n`;
    if (c.spawns.length) s += `**Nerede:** ${c.spawns.map((p) => `${p.area} Lv ${p.levels} (${p.points} nokta${p.form && p.form !== 'Basic' ? `, ${p.form}` : ''})`).join('; ')}\n\n`;
    if (c.evolution) s += `**Evrim:** ${c.evolution}${c.evolveAt.length ? ` ${c.evolveAt.join('; ')}.` : ''}\n\n`;
    if (c.matchups) s += `**Zayıf / dirençli:** ${c.matchups}${c.spatial ? ` ${c.spatial}` : ''}\n\n`;
    if (c.pathfinding.length) s += `**Hareket:** ${c.pathfinding.join(', ')}\n\n`;
    if (c.trait) s += `**Özellik (Trait):** ${c.trait}${c.traitEffect ? `: ${c.traitEffect}` : ''}\n\n`;
    if (c.skills.length) s += '| Beceri | Element | Tür | Güç | EP | Bekleme | Açıklama |\n| --- | --- | --- | --- | --- | --- | --- |\n' + c.skills.map((k) => `| ${cell(k.name)} | ${k.element} | ${k.kind} | ${k.power} | ${k.ep} | ${k.cooldown} | ${cell(k.description)} |`).join('\n') + '\n\n';
    if (c.leadSkill) s += `**Önce kullan:** ${c.leadSkill}\n\n`;
    for (const t of c.teams) s += `**Takım (${t.label === 'Best overall' ? 'en iyi' : t.label === 'Easy to obtain' ? 'kolay bulunan' : t.label}):** ${t.members.map((m) => `${m.name} (${m.role})`).join(', ')}${t.sharedWeakness ? `. Ortak zayıflık: ${t.sharedWeakness}` : ''}\n\n`;
    if (c.homeJobs.length) s += `**Homeland:** ${c.homeJobs.join(', ')}${c.homeFacilities.length ? `. Çalışabildiği tesisler: ${c.homeFacilities.join(', ')}` : ''}\n\n`;
    if (c.verdict) s += `**Değerlendirme:** ${c.verdict}\n\n`;
    if (c.flavor) s += `_${c.flavor}_\n\n`;
    s += `[MetaBot.GG sayfası](${c.source})\n\n`;
  }
  return s;
}

export function bossGuide({ meta, data }) {
  let s = header(meta, 'Boss rehberi', `${data.length} boss. Her boss için zayıf olduğu elementler, en iyi hasarcılar, kırıcılar, destekler ve en kolay kurulan takım var. Takım seçerken önce zayıflık elementine bak, sonra Breaker ile kalkanını kır.`);
  s += '| Boss | Element | Seviye | Bölge | Zayıf olduğu |\n| --- | --- | --- | --- | --- |\n' + data.map((b) => `| [${b.name}](#${anchor(b.name)}) | ${b.element} | ${b.level || '—'} | ${b.region} | ${b.weakTo} |`).join('\n') + '\n\n';
  const list = (xs) => xs.map((x) => `${x.name} (${x.element}, ${x.tier}, ${TR_OBTAIN[x.obtainability] ?? x.obtainability})`).join(', ');
  for (const b of data) {
    s += `## ${b.name}\n\n${b.kind} · ${b.element} · ${b.level || 'seviye ?'} · ${b.region}\n\n`;
    if (b.where) s += `**Yer:** ${b.where}\n\n`;
    if (b.weakness) s += `**Zayıflık:** ${b.weakness.split(' The row below')[0]}\n\n`;
    if (b.bestDamage.length) s += `**En iyi hasarcılar:** ${list(b.bestDamage)}\n\n`;
    if (b.bestBreakers.length) s += `**En iyi kırıcılar:** ${list(b.bestBreakers)}\n\n`;
    if (b.supports.length) s += `**Destek ve iyileştirici:** ${list(b.supports)}\n\n`;
    if (b.easiestTeam.length) s += `**En kolay takım:** ${b.easiestTeam.join(', ')}\n\n`;
    if (b.tips.length) s += `**Savaşta oyunun uyarıları:** ${b.tips.join(' / ')}\n\n`;
    if (b.notes.length) s += `_${b.notes.join(' ')}_\n\n`;
    s += `[MetaBot.GG sayfası](${b.source})\n\n`;
  }
  return s;
}

export function teamGuide({ meta, data }, creatures) {
  const byName = new Map(creatures.data.map((c) => [c.name, c]));
  let s = header(meta, 'Takımlar ve kademe listesi', 'Oyunun her element için önerdiği takımlar ve her rolün hesaplı kademe listesi. Topluluk oylaması ve 10 Aralık güncellemesi notları [META_TAKIMLAR.md](META_TAKIMLAR.md) içinde. Bir takım dört Aniimo alır: bir DPS, bir Breaker, bir Healer ya da Support ve bir Regen ya da ikinci DPS iyi bir başlangıçtır.');
  s += '## Rol başına en iyi Aniimo\n\n| Rol | Aniimo | Neden | Nasıl elde edilir |\n| --- | --- | --- | --- |\n' + data.tierList.best.map((b) => `| ${TR_ROLE[b.role] ?? b.role} | ${b.name} (${b.tier}) | ${cell(b.why)} | ${cell(b.howToGet)} |`).join('\n') + '\n\n';
  s += '## Oyunun önerdiği element takımları\n\n| Element | Takım | Hasar | Kırma | İyileştirme | Destek | Enerji | Ortak zayıflık |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n';
  s += data.recommended.map((t) => `| ${t.element} | ${t.members.map((m) => `${m.name} (${m.role}, ${TR_OBTAIN[m.obtainability] ?? m.obtainability})`).join(', ')} | ${t.profile.Damage} | ${t.profile.Break} | ${t.profile.Healing} | ${t.profile.Support} | ${t.profile.Energy} | ${t.sharedWeakness.join(', ')} |`).join('\n') + '\n\n';
  s += '## Kademe listesi (rol içinde)\n\nS rolün en iyi %15\'i, A sonraki %25, B sonraki %30, C geri kalanı. ★ oyunun kendi önerdiği Aniimo.\n\n';
  for (const [role, tiers] of Object.entries(data.tierList.roles)) {
    s += `### ${TR_ROLE[role] ?? role}\n\n| Kademe | Aniimo |\n| --- | --- |\n`;
    for (const [tier, xs] of Object.entries(tiers)) s += `| ${tier} | ${xs.map((x) => `${x.name}${x.gamePick ? ' ★' : ''}${byName.get(x.name) ? ` (${elems(byName.get(x.name))})` : ''}`).join(', ')} |\n`;
    s += '\n';
  }
  return s;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const creatures = load('aniimo');
  const regions = load('bolgeler');
  out('GOREVLER.md', questGuide(load('gorevler'), regions.data.regions));
  out('BOLGELER.md', regionGuide(regions));
  out('ANIIMO_ANSIKLOPEDI.md', encyclopedia(creatures));
  out('BOSSLAR.md', bossGuide(load('bosslar')));
  out('TAKIMLAR_VE_KADEMELER.md', teamGuide(load('takimlar'), creatures));
  console.log('rehber/ updated');
}
