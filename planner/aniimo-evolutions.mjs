import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const normalized = value => String(value ?? '').trim().toLowerCase();
const read = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const referencePath = new URL('./aniimo-reference.json', import.meta.url);

export function findForms(reference, query = '*') {
  const match = normalized(query);
  const hits = reference.forms.filter(row => query === '*' ||
    normalized([row.id, row.name, row.form, row.family, ...row.elements ?? []].join(' ')).includes(match));
  const ids = new Set(hits.map(row => row.id));
  return { metadata: reference.metadata, forms: hits,
    evolutions: reference.evolutions.filter(edge => ids.has(edge.from) || ids.has(edge.to)) };
}

export function staffingCandidates(reference, input) {
  const gaps = input.gaps ?? [];
  const byId = new Map(reference.forms.map(row => [String(row.id), row]));
  const protectedIds = new Set(input.protectedIds ?? []);
  const spares = (input.copies ?? []).filter(copy =>
    copy.reservation === 'spare' && !protectedIds.has(copy.id));
  const forms = reference.forms.filter(row => row.work && !row.temporary && row.availability !== 'unverified');
  const outgoing = new Map();
  for (const edge of reference.evolutions) {
    if (edge.kind !== 'evolution') continue;
    const id = String(edge.from);
    if (!outgoing.has(id)) outgoing.set(id, []);
    outgoing.get(id).push(edge);
  }

  return gaps.map(({ id, abilities, family }) => {
    const required = Object.entries(abilities ?? {});
    if (!required.length || !required.every(([key, level]) => key && Number.isInteger(level) && level >= 1 && level <= 4)) {
      throw new Error('Provide verified ability and level for gap ' + id);
    }
    const matches = (skills, workerFamily) => (!family || family === workerFamily) &&
      required.every(([skill, level]) => (skills?.[skill] ?? 0) >= level);
    const owned = spares.filter(copy => matches(copy.abilities, copy.family)).map(copy => copy.id);
    const evolutions = [];
    for (const copy of spares) {
      if (owned.includes(copy.id)) continue;
      const origin = byId.get(String(copy.formId));
      if (!origin || origin.temporary || origin.availability === 'unverified') continue;
      const paths = [{ current: origin.id, steps: [] }];
      const seen = new Set([String(origin.id)]);
      for (const path of paths) {
        for (const edge of outgoing.get(String(path.current)) ?? []) {
          const key = String(edge.to);
          if (seen.has(key)) continue;
          seen.add(key);
          const target = byId.get(key);
          if (!target || target.temporary || !target.work) continue;
          const steps = [...path.steps, edge];
          if (matches(target.work, target.family)) {
            evolutions.push({ copyId: copy.id, from: origin, target, steps, status: 'verify_live_preview' });
          } else paths.push({ current: target.id, steps });
        }
      }
    }
    return { id, owned, evolutions, referenceForms: forms.filter(row => matches(row.work, row.family)) };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode, arg] = process.argv.slice(2);
    const reference = read(referencePath);
    if (mode === 'find' && arg) console.log(JSON.stringify(findForms(reference, arg), null, 2));
    else if (mode === 'gap' && arg) console.log(JSON.stringify(staffingCandidates(reference, read(arg)), null, 2));
    else throw new Error('Usage: aniimo-evolutions.mjs find NAME | gap STAFFING-GAPS.json');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
