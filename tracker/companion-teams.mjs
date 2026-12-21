// Species-level scouting for the player's Egg Heist group. The wiki describes
// a form's kit. Only the player's detail screen establishes the equipped skill.
const profiles = {
  Irisalis: ['Prismana', 'Whirling Blossom Rain', '10001/prismana-form/1000'],
  Somniwing: ['Prismana', 'Ethereal Light Wave', '030/prismana-form/'],
  Leafy: ['Basic', 'Vitality Blooms', '016/basic-form/'],
  Glacy: ['Basic', 'Healing Water', '015/basic-form/'],
  Panpanta: ['Basic', 'Hydro Roll', '052/basic-form/'],
};

const slots = [
  { role: 'Clone damage lead', options: ['Irisalis'] },
  { role: 'Energy recovery', options: ['Somniwing', 'Leafy'] },
  { role: 'Team healing', options: ['Glacy'] },
  { role: 'Escape mobility', options: ['Panpanta'] },
];

function normalized(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function evidenceDate(record, field) {
  const date = record.evidence?.[field]?.at;
  return typeof date === 'string' && Number.isFinite(Date.parse(date)) ? date : null;
}

function candidate(snapshot, species) {
  const [form, skill, page] = profiles[species];
  const profile = { species, formToCheck: form, skillToCheck: skill, source: `https://wiki.aniimo.com/item/${page}` };
  const sameSpecies = snapshot.aniimos.filter(copy => normalized(copy.fields.species) === normalized(species));
  const eligible = sameSpecies.filter(({ fields }) => {
    const observedForm = normalized(fields.form).replace(/ form$/, '');
    return fields.status === 'owned' && (!observedForm || observedForm === normalized(form));
  });
  const matchingForm = eligible.filter(copy => normalized(copy.fields.form));
  const pool = matchingForm.length ? matchingForm : eligible;
  if (pool.length) {
    const copy = pool.length === 1 ? pool[0] : null;
    const dates = copy && ['species', 'status', ...(matchingForm.length ? ['form'] : [])]
      .map(field => evidenceDate(copy, field));
    return {
      ...profile, basis: copy ? 'owned record' : 'multiple recorded copies',
      observedAt: dates && dates.every(Boolean) ? dates.sort()[0] : null,
      copyId: copy?.id ?? null, copiesToCheck: pool.length,
    };
  }

  // A page is historical location evidence. A subsequent release or a
  // conflicting form can invalidate that sighting without identifying a copy.
  const conflicts = sameSpecies.filter(copy => copy.fields.status === 'released' || copy.fields.form);
  const excludedDates = conflicts.map(copy => evidenceDate(copy, copy.fields.status === 'released' ? 'status' : 'form'));
  const lastConflict = excludedDates.sort().at(-1);
  if (excludedDates.includes(null)) return null;
  let latest = null;
  for (const rosterPage of snapshot.pages.details) {
    const at = evidenceDate(rosterPage, 'cards');
    if (!at || (lastConflict && at <= lastConflict)) continue;
    const matches = (rosterPage.fields.cards ?? []).filter(card => normalized(card.species) === normalized(species));
    if (!matches.length || (latest && latest.observedAt >= at)) continue;
    latest = {
      ...profile, basis: 'named page sighting', observedAt: at, copyId: null,
      page: rosterPage.id, slotOnPage: matches[0].slot,
    };
  }
  return latest;
}

function recordedBattleParty(aniimos) {
  const party = 1;
  const assigned = aniimos.filter(({ fields }) => fields.party === party && fields.status !== 'released');
  const batches = new Set();
  const lineup = Array.from({ length: 4 }, (_, index) => {
    const slot = index + 1;
    const matches = assigned.filter(({ fields }) => fields.partySlot === slot);
    if (matches.length === 0) return { slot, state: 'unobserved' };
    if (matches.length > 1) return { slot, state: 'conflict', copyIds: matches.map(copy => copy.id) };
    const [copy] = matches;
    const assignment = copy.evidence?.partySlot;
    const partyEvidence = copy.evidence?.party;
    const coherent = assignment?.batch && assignment.batch === partyEvidence?.batch;
    batches.add(coherent ? assignment.batch : null);
    const state = copy.fields.status === 'owned' && normalized(copy.fields.species) ? 'recorded' : 'identity incomplete';
    return {
      slot, state, species: copy.fields.species ?? null, copyId: copy.id,
      observedAt: evidenceDate(copy, 'partySlot'), reference: assignment?.reference ?? null,
    };
  });
  const full = lineup.every(slot => slot.state === 'recorded');
  const coverage = !full ? 'partial or conflicting'
    : batches.size === 1 && !batches.has(null) ? 'all four in one observation' : 'assembled from separate observations';
  return { party, name: 'Saved Battle Party 1', coverage, slots: lineup };
}

/** Rebuild a draft from the latest stored observations, without changing teams or stock. */
export function planTeams(snapshot) {
  const picks = slots.map(({ role, options }, index) => {
    const pick = options.map(species => candidate(snapshot, species)).find(Boolean);
    return { slot: index + 1, role, ...(pick ?? { species: null, basis: 'unseen', observedAt: null, scout: options }) };
  });
  const training = picks.filter(pick => pick.species).map(pick => {
    const targets = pick.copyId ? snapshot.upgrades.filter(({ fields }) =>
      fields.status === 'planned' && fields.aniimoId === pick.copyId) : [];
    const budgets = targets.map(goal => ({
      id: goal.id, costObservedAt: evidenceDate(goal, 'requirements'),
      budget: snapshot.needs.find(need => need.id === goal.id) ?? null,
    }));
    return {
      species: pick.species, priority: pick.slot === 1 ? 'lead first' : 'support if its skill improves',
      next: !pick.copyId ? 'Identify the copy and check its skill and next training preview'
        : budgets.length ? 'Recheck the skill gain, cost and available stock against the preview'
        : 'Record the next training preview for this copy',
      ...(budgets.length ? { budgets } : {}),
    };
  });
  return {
    mode: 'Egg Heist Team Mode (PvE)', slots: picks, training,
    savedBattle: recordedBattleParty(snapshot.aniimos),
    verify: 'Check the current copies, forms and available Core Skills in the team screen.',
  };
}
