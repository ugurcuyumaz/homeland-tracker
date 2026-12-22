// 2D layout planner for Farmland and Woodland blocks.
// Groups beds by the climate they need, places one Heat Furnace, Cooling Unit or Sunlamp per
// cluster, packs the beds inside that unit's range, keeps opposite climates apart, then puts
// climate-free beds and Storage Units in the remaining space.
// Output: placements, a per-bed climate check, an ASCII map and an optional SVG.
//
// Footprints and range are inputs because the game does not publish tile sizes. The default
// range is the published 9 x 9 square around a climate unit. The Farmland and Woodland defaults
// were estimated from plot-map screenshots (a plot is about 20 x 20 tiles) and can be off by a
// tile; the unit and storage sizes are placeholders. Check them on the Build grid (F2 grid
// display, F3 snapping) before trusting a layout.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chooseRecipe, climateSpeed, loadCatalog, readJson } from './catalog.mjs';

export const defaultFootprints = {
  Farmland: [2, 2], Woodland: [4, 4], 'Heat Furnace': [2, 2], 'Cooling Unit': [2, 2],
  Sunlamp: [1, 1], 'Storage Unit': [2, 2],
};

const unitFor = { heat: 'Heat Furnace', cool: 'Cooling Unit', light: 'Sunlamp' };
const temperatureName = { '-2': 'Freeze', '-1': 'Cool', 1: 'Warm', 2: 'Scorching' };

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// Coverage square of side `range` centred on the unit footprint.
export function coverage(unit, range) {
  const cx = unit.x + unit.width / 2;
  const cy = unit.y + unit.height / 2;
  const half = range / 2;
  return { x: Math.floor(cx - half), y: Math.floor(cy - half), width: range, height: range };
}

function needsFor(catalog, bed, options) {
  if (bed.temperature !== undefined || bed.light !== undefined) {
    return { temperature: bed.temperature ?? null, light: Boolean(bed.light) };
  }
  const recipe = chooseRecipe(catalog, bed.crop, options);
  if (!recipe) throw new Error('No Farmland or Woodland recipe found for ' + bed.crop);
  return { temperature: recipe.temperature ?? null, light: recipe.light === 'required', recipe };
}

class Grid {
  constructor(plots, blocked) {
    this.plots = plots;
    this.minX = Math.min(...plots.map(p => p.x));
    this.minY = Math.min(...plots.map(p => p.y));
    this.maxX = Math.max(...plots.map(p => p.x + p.width));
    this.maxY = Math.max(...plots.map(p => p.y + p.height));
    this.taken = [...blocked.map(rect => ({ ...rect, kind: 'blocked' }))];
  }
  inside(rect) {
    // Every tile must lie in some plot. Plots are rectangles that may touch.
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        if (!this.plots.some(p => x >= p.x && x < p.x + p.width && y >= p.y && y < p.y + p.height)) return false;
      }
    }
    return true;
  }
  free(rect) {
    return this.inside(rect) && !this.taken.some(other => overlaps(rect, other));
  }
  plotOf(rect) {
    return this.plots.find(p => overlaps(rect, p))?.id ?? null;
  }
}

export function planLayout(catalog, input) {
  const plots = input.plots ?? [];
  if (!plots.length) throw new Error('Give at least one plot rectangle: { "id": "P1", "x": 0, "y": 0, "width": 24, "height": 24 }.');
  const footprints = { ...defaultFootprints, ...(input.footprints ?? {}) };
  const range = input.range ?? 9;
  const gap = input.gap ?? 1;
  const limits = { 'Heat Furnace': 3, 'Cooling Unit': 3, Sunlamp: 1, 'Storage Unit': 0, ...(input.units ?? {}) };
  const options = { maxLevels: input.maxLevels, modules: input.modules };
  const grid = new Grid(plots, input.blocked ?? []);
  const placed = [];
  const units = [];
  const warnings = [];

  // Expand bed requests and group them into climate zones.
  const zones = new Map();
  for (const bed of input.beds ?? []) {
    if (!Number.isInteger(bed.count) || bed.count < 1) throw new Error('Bed count must be a positive whole number for ' + bed.crop);
    const facility = bed.facility ?? 'Farmland';
    const needs = needsFor(catalog, bed, { ...options, maxLevels: { ...options.maxLevels } });
    const t = needs.temperature && needs.temperature !== 0 ? needs.temperature : 0;
    const key = t + '|' + needs.light;
    if (!zones.has(key)) zones.set(key, { temperature: t, light: needs.light, beds: [] });
    for (let i = 0; i < bed.count; i++) zones.get(key).beds.push({ crop: bed.crop, facility, needs, recipe: needs.recipe });
  }
  const zoneList = [...zones.values()].sort((a, b) =>
    Number(b.temperature !== 0 || b.light) - Number(a.temperature !== 0 || a.light) || b.beds.length - a.beds.length);

  const conflicts = (rect, temperature) => units.some(unit =>
    unit.temperature !== undefined && unit.temperature !== temperature && overlaps(rect, unit.cover));

  // Bed slots for one cluster, nearest to the unit first. Beds may differ in footprint.
  function slots(cluster, beds, temperature) {
    const chosen = [];
    const center = { x: cluster.box.x + cluster.box.width / 2, y: cluster.box.y + cluster.box.height / 2 };
    const area = cluster.cover;
    const shapes = new Map();
    const candidates = (w, h) => {
      const key = w + 'x' + h;
      if (!shapes.has(key)) {
        const list = [];
        for (let y = area.y - h + 1; y < area.y + area.height; y++) {
          for (let x = area.x - w + 1; x < area.x + area.width; x++) {
            const rect = { x, y, width: w, height: h };
            const padded = { x: x - gap, y: y - gap, width: w + 2 * gap, height: h + 2 * gap };
            if (!grid.free(rect) || overlaps(padded, cluster.box)) continue;
            if (temperature !== 0 && conflicts(rect, temperature)) continue;
            list.push({ ...rect, d: Math.hypot(x + w / 2 - center.x, y + h / 2 - center.y) });
          }
        }
        shapes.set(key, list.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x));
      }
      return shapes.get(key);
    };
    for (const bed of beds) {
      const [w, h] = footprints[bed.facility] ?? footprints.Farmland;
      const rect = candidates(w, h).find(option => !chosen.some(other => overlaps(option, other)));
      if (!rect) break;
      const { d, ...clean } = rect;
      chosen.push(clean);
    }
    return chosen;
  }

  function placeCluster(zone, beds) {
    const types = [];
    if (zone.temperature < 0) types.push('Cooling Unit');
    if (zone.temperature > 0) types.push('Heat Furnace');
    if (zone.light) types.push('Sunlamp');
    if (types.some(type => (limits[type] ?? 0) <= units.filter(u => u.type === type).length)) return null;
    const sizes = types.map(type => footprints[type]);
    const width = sizes.reduce((sum, [w]) => sum + w, 0);
    const height = Math.max(...sizes.map(([, h]) => h));
    let best = null;
    for (let y = grid.minY; y <= grid.maxY - height; y++) {
      for (let x = grid.minX; x <= grid.maxX - width; x++) {
        const box = { x, y, width, height };
        if (!grid.free(box)) continue;
        // The cluster cover is the intersection of every unit's square.
        let cursor = x;
        const parts = sizes.map(([w, h], i) => { const rect = { x: cursor, y, width: w, height: h, type: types[i] }; cursor += w; return rect; });
        const covers = parts.map(part => coverage(part, range));
        const cover = covers.reduce((acc, c) => {
          const x0 = Math.max(acc.x, c.x); const y0 = Math.max(acc.y, c.y);
          return { x: x0, y: y0, width: Math.max(0, Math.min(acc.x + acc.width, c.x + c.width) - x0), height: Math.max(0, Math.min(acc.y + acc.height, c.y + c.height) - y0) };
        });
        // A new temperature unit must not reach beds that want a different temperature.
        if (zone.temperature !== 0 && placed.some(bed => bed.needs.temperature && bed.needs.temperature !== zone.temperature && overlaps(bed, covers[0]))) continue;
        const fit = slots({ box, cover }, beds, zone.temperature);
        const score = Math.min(fit.length, beds.length);
        if (!best || score > best.score) best = { score, box, parts, covers, cover, fit };
        if (best.score === beds.length && score === beds.length) break;
      }
      if (best?.score === beds.length) break;
    }
    if (!best || best.score === 0) return null;
    best.parts.forEach((part, i) => {
      const unit = { ...part, kind: 'unit', cover: best.covers[i], plot: grid.plotOf(part) };
      if (part.type !== 'Sunlamp') unit.temperature = zone.temperature;
      units.push(unit);
      grid.taken.push(unit);
    });
    return best.fit;
  }

  for (const zone of zoneList) {
    let remaining = [...zone.beds];
    const needsUnit = zone.temperature !== 0 || zone.light;
    while (needsUnit && remaining.length) {
      const fit = placeCluster(zone, remaining);
      if (!fit) break;
      fit.forEach((rect, i) => {
        const bed = { ...rect, ...remaining[i], kind: 'bed', plot: grid.plotOf(rect) };
        placed.push(bed);
        grid.taken.push(bed);
      });
      remaining = remaining.slice(fit.length);
    }
    if (needsUnit && remaining.length) {
      warnings.push(remaining.length + ' ' + remaining[0].crop + ' beds have no free climate unit or room in range; placed without it.');
    }
    // Climate-free beds (and any overflow) fill the remaining space row by row,
    // away from temperature units so they do not take covered tiles.
    for (const bed of needsUnit ? remaining : zone.beds) {
      const [w, h] = footprints[bed.facility] ?? footprints.Farmland;
      let spot = null;
      for (const preferUncovered of [true, false]) {
        for (let y = grid.minY; y <= grid.maxY - h && !spot; y++) {
          for (let x = grid.minX; x <= grid.maxX - w && !spot; x++) {
            const rect = { x, y, width: w, height: h };
            const padded = { x: x - gap, y: y - gap, width: w + 2 * gap, height: h + 2 * gap };
            if (!grid.free(rect) || units.some(u => overlaps(padded, u))) continue;
            if (preferUncovered && units.some(u => u.temperature !== undefined && overlaps(rect, u.cover))) continue;
            if (bed.needs.temperature && conflicts(rect, bed.needs.temperature)) continue;
            spot = rect;
          }
        }
        if (spot) break;
      }
      if (!spot) { warnings.push('No room for ' + bed.crop + ' bed.'); continue; }
      const row = { ...spot, ...bed, kind: 'bed', plot: grid.plotOf(spot) };
      placed.push(row);
      grid.taken.push(row);
    }
  }

  // Storage Units: one next to the centre of each group of beds, nearest free spot.
  const storage = [];
  const want = limits['Storage Unit'] ?? 0;
  if (want > 0 && placed.length) {
    const groups = clusterCentres(placed, want);
    const [w, h] = footprints['Storage Unit'];
    for (const centre of groups) {
      let best = null;
      for (let y = grid.minY; y <= grid.maxY - h; y++) {
        for (let x = grid.minX; x <= grid.maxX - w; x++) {
          const rect = { x, y, width: w, height: h };
          if (!grid.free(rect)) continue;
          const d = Math.hypot(x + w / 2 - centre.x, y + h / 2 - centre.y);
          if (!best || d < best.d) best = { ...rect, d };
        }
      }
      if (!best) { warnings.push('No room for a Storage Unit.'); break; }
      delete best.d;
      const row = { ...best, kind: 'unit', type: 'Storage Unit', plot: grid.plotOf(best) };
      storage.push(row);
      grid.taken.push(row);
    }
  }

  const layout = { plots, blocked: input.blocked ?? [], range, beds: placed, units: [...units, ...storage] };
  const check = checkLayout(layout);
  return { ...layout, check, warnings, map: renderAscii(layout) };
}

function clusterCentres(beds, k) {
  // Simple k-means on bed centres, seeded from evenly spaced beds.
  const points = beds.map(b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }));
  let centres = Array.from({ length: Math.min(k, points.length) }, (_, i) => ({ ...points[Math.floor(i * points.length / Math.min(k, points.length))] }));
  for (let round = 0; round < 10; round++) {
    const sums = centres.map(() => ({ x: 0, y: 0, n: 0 }));
    for (const p of points) {
      let best = 0;
      centres.forEach((c, i) => { if (Math.hypot(p.x - c.x, p.y - c.y) < Math.hypot(p.x - centres[best].x, p.y - centres[best].y)) best = i; });
      sums[best].x += p.x; sums[best].y += p.y; sums[best].n++;
    }
    centres = sums.map((s, i) => s.n ? { x: s.x / s.n, y: s.y / s.n } : centres[i]);
  }
  return centres;
}

// Check any layout (generated or measured from the game): overlaps, climate each bed gets, speed.
export function checkLayout(layout) {
  const range = layout.range ?? 9;
  const all = [...layout.beds, ...layout.units];
  const problems = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      if (overlaps(all[i], all[j])) problems.push('Overlap: ' + label(all[i]) + ' and ' + label(all[j]));
    }
  }
  const beds = layout.beds.map(bed => {
    const temps = new Set();
    let light = false;
    for (const unit of layout.units) {
      const cover = unit.cover ?? coverage(unit, range);
      if (!overlaps(bed, cover)) continue;
      if (unit.type === 'Sunlamp') light = true;
      else if (unit.temperature !== undefined) temps.add(unit.temperature);
    }
    const mixed = temps.size > 1;
    const temperature = mixed ? null : [...temps][0] ?? 0;
    const needs = bed.needs ?? { temperature: bed.temperature ?? null, light: Boolean(bed.light) };
    const speed = climateSpeed({ temperature: needs.temperature, light: needs.light ? 'required' : null, outputs: [{ name: bed.crop }] }, { temperature: temperature ?? 0, light });
    if (mixed) problems.push(label(bed) + ' is inside two different temperature ranges; read its panel.');
    if (speed < 1) problems.push(label(bed) + ' runs at ' + Math.round(speed * 100) + '% (needs ' + needText(needs) + ').');
    return { crop: bed.crop, x: bed.x, y: bed.y, plot: bed.plot ?? null, gets: { temperature, light }, speed };
  });
  const full = beds.filter(b => b.speed === 1).length;
  return { beds, bedsAtFullSpeed: full, bedsTotal: beds.length, problems };
}

function needText(needs) {
  const parts = [];
  if (needs.temperature) parts.push(temperatureName[needs.temperature] + ' (' + needs.temperature + ')');
  if (needs.light) parts.push('light');
  return parts.join(' + ') || 'nothing';
}

function label(row) {
  return (row.crop ?? row.type ?? row.label ?? row.kind) + ' at ' + row.x + ',' + row.y;
}

export function renderAscii(layout) {
  const rects = [...layout.plots];
  const minX = Math.min(...rects.map(p => p.x));
  const minY = Math.min(...rects.map(p => p.y));
  const maxX = Math.max(...rects.map(p => p.x + p.width));
  const maxY = Math.max(...rects.map(p => p.y + p.height));
  const rows = Array.from({ length: maxY - minY }, () => Array(maxX - minX).fill(' '));
  const paint = (rect, char) => {
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        if (y >= minY && y < maxY && x >= minX && x < maxX) rows[y - minY][x - minX] = char;
      }
    }
  };
  for (const plot of layout.plots) paint(plot, '.');
  for (const block of layout.blocked ?? []) paint(block, '#');
  const crops = [...new Set(layout.beds.map(b => b.crop))];
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const legend = crops.map((crop, i) => letters[i % 26] + ' = ' + crop);
  layout.beds.forEach(bed => paint(bed, letters[crops.indexOf(bed.crop) % 26]));
  const unitChar = { 'Heat Furnace': 'H', 'Cooling Unit': 'C', Sunlamp: 'L', 'Storage Unit': 'S' };
  layout.units.forEach(unit => paint(unit, unitChar[unit.type] ?? 'U'));
  legend.push('H = Heat Furnace, C = Cooling Unit, L = Sunlamp, S = Storage Unit, # = blocked, . = free');
  return rows.map(row => row.join('')).join('\n') + '\n\n' + legend.join('\n');
}

export function renderSvg(layout, scale = 16) {
  const minX = Math.min(...layout.plots.map(p => p.x));
  const minY = Math.min(...layout.plots.map(p => p.y));
  const maxX = Math.max(...layout.plots.map(p => p.x + p.width));
  const maxY = Math.max(...layout.plots.map(p => p.y + p.height));
  const crops = [...new Set(layout.beds.map(b => b.crop))];
  const palette = ['#7fb069', '#e6aa68', '#ca3c25', '#a5be00', '#679436', '#ffd23f', '#3bceac', '#ee4266', '#8d6a9f', '#c5d86d'];
  const unitColor = { 'Heat Furnace': '#d62828', 'Cooling Unit': '#1d70a2', Sunlamp: '#f4d35e', 'Storage Unit': '#6c584c' };
  const r = (x, y, w, h, fill, extra = '') => `<rect x="${(x - minX) * scale}" y="${(y - minY) * scale}" width="${w * scale}" height="${h * scale}" fill="${fill}" ${extra}/>`;
  const parts = [];
  for (const p of layout.plots) parts.push(r(p.x, p.y, p.width, p.height, '#f2efe6', 'stroke="#999"'));
  for (const b of layout.blocked ?? []) parts.push(r(b.x, b.y, b.width, b.height, '#555'));
  for (const u of layout.units) {
    if (u.type === 'Storage Unit') continue;
    const c = u.cover ?? coverage(u, layout.range ?? 9);
    parts.push(r(c.x, c.y, c.width, c.height, unitColor[u.type], 'fill-opacity="0.12" stroke="' + unitColor[u.type] + '" stroke-dasharray="4 3"'));
  }
  for (const b of layout.beds) parts.push(r(b.x, b.y, b.width, b.height, palette[crops.indexOf(b.crop) % palette.length], 'stroke="#333"') +
    `<text x="${(b.x - minX + b.width / 2) * scale}" y="${(b.y - minY + b.height / 2) * scale + 4}" font-size="9" text-anchor="middle">${escape(b.crop.slice(0, 6))}</text>`);
  for (const u of layout.units) parts.push(r(u.x, u.y, u.width, u.height, unitColor[u.type] ?? '#000', 'stroke="#000"'));
  const w = (maxX - minX) * scale;
  const h = (maxY - minY) * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>\n`;
}

const escape = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file, ...rest] = process.argv.slice(2);
  if (!file) {
    console.error('Usage: node planner/farm-layout.mjs LAYOUT.json [--svg OUT.svg] [--json]');
    process.exitCode = 1;
  } else {
    const result = planLayout(loadCatalog(), readJson(file));
    const svgAt = rest.indexOf('--svg');
    if (svgAt >= 0 && rest[svgAt + 1]) writeFileSync(rest[svgAt + 1], renderSvg(result));
    if (rest.includes('--json')) {
      console.log(JSON.stringify({ ...result, map: undefined }, null, 2));
    } else {
      console.log(result.map);
      console.log('\nFull speed: ' + result.check.bedsAtFullSpeed + '/' + result.check.bedsTotal + ' beds');
      for (const line of [...result.warnings, ...result.check.problems]) console.log('- ' + line);
    }
  }
}
