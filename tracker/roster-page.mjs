const layouts = {
  storage: [4, 5, 6, 5, 4],
  warehouse: [6, 6, 6, 6, 6],
};

export function rosterPageBatch(scan) {
  const { id, observedAt, area, page, occupied, rows, speciesBySlot = {} } = scan ?? {};
  if (area !== 'storage' && area !== 'warehouse') {
    throw new Error('Expected area storage or warehouse');
  }
  if (!Number.isSafeInteger(page) || page < 1) throw new Error('Expected a positive page number');
  const layout = layouts[area];
  if (!Array.isArray(rows) || rows.length !== layout.length
      || layout.some((size, row) => !Array.isArray(rows[row]) || rows[row].length !== size)) {
    throw new Error(`Expected row sizes ${layout.join(', ')} for ${area}`);
  }
  const slots = rows.flat();
  for (const cp of slots) {
    if (cp !== null && (!Number.isSafeInteger(cp) || cp < 0)) {
      throw new Error('Each slot must be a nonnegative CP or null for an empty slot');
    }
  }
  if (speciesBySlot === null || typeof speciesBySlot !== 'object' || Array.isArray(speciesBySlot)) {
    throw new Error('Expected speciesBySlot to map occupied slots to confirmed names');
  }
  for (const [slot, name] of Object.entries(speciesBySlot)) {
    if (!/^[1-9]\d*$/.test(slot) || !Number.isSafeInteger(slots[Number(slot) - 1])
        || typeof name !== 'string' || !name.trim()) {
      throw new Error(`Invalid species label for occupied slot ${slot}`);
    }
  }
  const cards = slots.flatMap((cp, index) => {
    if (cp === null) return [];
    const slot = index + 1;
    return [{ slot, cp, species: speciesBySlot[slot]?.trim() ?? null }];
  });
  if (cards.length !== occupied) {
    throw new Error(`Page shows ${occupied} occupied slots but the scan contains ${cards.length} cards`);
  }
  const label = `${area === 'storage' ? 'Storage' : 'Aniimo Warehouse'} ${page}`;
  return {
    schemaVersion: 1, id, observedAt, source: 'screen',
    scope: `${label} occupancy scan`, reference: `Aniimo > ${label}`,
    records: [{
      kind: 'roster-page', id: `${area}-${page}`,
      fields: { area, page, occupied, capacity: slots.length, cards },
    }],
  };
}
