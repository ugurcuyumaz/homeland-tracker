// Co-op sale advice with the account's standing rules:
// 1. Never sell raw materials (seeds, crops, ore, water, family products).
// 2. Never sell anything that is an input to another recipe.
// 3. Keep at least `reserve` (default 50) of every sellable item for daily orders.
// 4. Never sell protected items (event goods, evolution and outing materials, mutations).
// The advice is a list for the player to review. It does not sell anything.
import { pathToFileURL } from 'node:url';
import { isIngredient, isRawMaterial, loadCatalog, readJson } from './catalog.mjs';

export const defaultProtectedPatterns = [
  'Pine Needle', 'Ginger', 'Gingerbread', 'Cedarwood', 'Frostpine', 'Moondew', 'Waxing Moon',
  'Umbral', 'Star Wish', 'Magic Pumpkin', 'Memory Lanternfruit', 'Mutat',
];

export function adviseSales(catalog, inventory, options = {}) {
  const reserve = options.reserve ?? 50;
  if (!Number.isInteger(reserve) || reserve < 50) throw new Error('Reserve must be a whole number of at least 50.');
  const reserves = options.reserves ?? {};
  const protectedItems = new Set(options.protectedItems ?? []);
  const patterns = (options.protectedPatterns ?? defaultProtectedPatterns).map(text => text.toLowerCase());
  const prices = options.prices ?? {};
  const rows = [];
  for (const [item, quantity] of Object.entries(inventory)) {
    if (!Number.isSafeInteger(quantity) || quantity < 0) throw new Error('Invalid quantity for ' + item);
    const keep = Math.max(reserve, reserves[item] ?? 0);
    const price = prices[item] ?? catalog.prices.get(item) ?? null;
    let status;
    let reason;
    if (protectedItems.has(item) || patterns.some(text => item.toLowerCase().includes(text))) {
      status = 'keep'; reason = 'protected (event, evolution, outing or mutation item)';
    } else if (!catalog.byOutput.has(item) && !catalog.ingredientOf.has(item)) {
      status = 'keep'; reason = 'not in the recipe catalog; check in game';
    } else if (isRawMaterial(catalog, item)) {
      status = 'keep'; reason = 'raw material';
    } else if (isIngredient(catalog, item)) {
      status = 'keep'; reason = 'input for ' + [...catalog.ingredientOf.get(item)].slice(0, 4).join(', ');
    } else if (price == null || price <= 0) {
      status = 'keep'; reason = 'no Co-op price';
    } else if (quantity <= keep) {
      status = 'keep'; reason = 'at or below reserve of ' + keep;
    } else {
      status = 'sell'; reason = 'end product above reserve of ' + keep;
    }
    const sell = status === 'sell' ? quantity - keep : 0;
    rows.push({ item, stock: quantity, status, sell, keep: quantity - sell, price, revenue: sell * (price ?? 0), reason });
  }
  rows.sort((a, b) => b.revenue - a.revenue || a.item.localeCompare(b.item));
  const sales = rows.filter(row => row.status === 'sell');
  const convert = rows.filter(row => row.status === 'keep' && row.reason.startsWith('input for') && row.stock > 10 * Math.max(reserve, reserves[row.item] ?? 0));
  return {
    reserve,
    totalRevenue: sales.reduce((sum, row) => sum + row.revenue, 0),
    sales,
    convertInstead: convert.map(row => ({ item: row.item, stock: row.stock, reason: row.reason })),
    kept: rows.filter(row => row.status === 'keep'),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node planner/sell-advisor.mjs INVENTORY.json   ({"inventory": {...}, "reserve": 50, "reserves": {}, "protectedItems": []})');
    process.exitCode = 1;
  } else {
    const input = readJson(file);
    console.log(JSON.stringify(adviseSales(loadCatalog(), input.inventory ?? input, input), null, 2));
  }
}
