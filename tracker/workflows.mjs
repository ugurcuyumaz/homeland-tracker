const ratings = new Map([['Common', 0], ['Good', 1], ['Elite', 2], ['Perfect', 3]]);

function protection(fields) {
  if (fields.special === true || fields.specialTags?.length > 0) return 'Special variant';
  if (fields.favorite === true) return 'Favorite';
  if (fields.trained === true) return 'Training investment';
  if (Array.isArray(fields.roles) && fields.roles.length) return 'Assigned or reserved role';
  if (ratings.get(fields.rating) >= ratings.get('Elite')) return 'Elite or Perfect';
  return null;
}

function ordinaryKey(fields) {
  if (fields.status !== 'owned' || fields.special !== false
      || !Array.isArray(fields.specialTags) || fields.specialTags.length
      || typeof fields.species !== 'string' || !fields.species.trim()
      || fields.form !== 'Basic') return null;
  return JSON.stringify([fields.species, fields.form]);
}

function betterReplacement(candidate, current) {
  const candidateRating = ratings.get(candidate.rating);
  const currentRating = ratings.get(current.rating);
  if (candidateRating > currentRating) return true;
  if (candidateRating !== currentRating) return false;
  const retained = protection(candidate) !== null;
  if (!Number.isFinite(current.potentialScore)) return retained;
  return Number.isFinite(candidate.potentialScore)
    && (candidate.potentialScore > current.potentialScore
      || (candidate.potentialScore === current.potentialScore && retained));
}

export function reviewRoster(roster) {
  const byForm = new Map();
  for (const aniimo of roster) {
    const key = ordinaryKey(aniimo.fields);
    if (key === null) continue;
    if (!byForm.has(key)) byForm.set(key, []);
    byForm.get(key).push(aniimo);
  }

  const retainedByForm = new Map();
  for (const [key, group] of byForm) {
    const retained = group.filter(aniimo => protection(aniimo.fields)
      || !group.some(other => other.id !== aniimo.id && betterReplacement(other.fields, aniimo.fields)));
    retainedByForm.set(key, retained);
  }

  return roster.filter(aniimo => aniimo.fields.status !== 'released').map(aniimo => {
    const fields = aniimo.fields;
    const result = { id: aniimo.id, species: fields.species ?? null, form: fields.form ?? null };
    const reason = protection(fields);
    if (reason) return { ...result, decision: 'keep', reason };

    const key = ordinaryKey(fields);
    if (key === null || !ratings.has(fields.rating)
        || fields.favorite !== false || fields.trained !== false
        || !Array.isArray(fields.roles) || fields.roles.length !== 0) {
      return { ...result, decision: 'pending', reason: 'Verify identity, rating, or keeper flags' };
    }

    const replacement = retainedByForm.get(key).find(other => other.id !== aniimo.id
      && betterReplacement(other.fields, fields));
    if (replacement) {
      return { ...result, decision: 'review', reason: 'Ordinary duplicate', replacement: replacement.id };
    }
    return { ...result, decision: 'keep', reason: 'Best known or tied copy of this exact form' };
  });
}

function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function priority(entity) {
  return isCount(entity.fields.priority) ? entity.fields.priority : Number.MAX_SAFE_INTEGER;
}

function totals(requirements) {
  if (!Array.isArray(requirements) || requirements.length === 0) return null;
  const total = new Map();
  for (const line of requirements) {
    if (!line || typeof line.item !== 'string' || !line.item.trim() || !isCount(line.quantity)) return null;
    const quantity = (total.get(line.item) ?? 0) + line.quantity;
    if (!isCount(quantity)) return null;
    total.set(line.item, quantity);
  }
  return total;
}

export function planShortages(goals, stock) {
  const available = new Map(stock.map(({ id, fields }) => [id, isCount(fields.count) ? fields.count : null]));
  return goals.filter(goal => goal.fields.status === 'planned')
    .sort((left, right) => priority(left) - priority(right))
    .map(goal => {
      const result = { id: goal.id, label: goal.fields.label ?? goal.id };
      const required = totals(goal.fields.requirements);
      if (required === null) return { ...result, items: null, status: 'cost unknown' };

      const items = [...required].map(([item, quantity]) => {
        if (quantity === 0) return { item, required: 0, allocated: 0, missing: 0 };
        const remaining = available.get(item) ?? null;
        if (remaining === null) return { item, required: quantity, allocated: null, missing: null };
        const allocated = Math.min(remaining, quantity);
        available.set(item, remaining - allocated);
        return { item, required: quantity, allocated, missing: quantity - allocated };
      });
      return { ...result, items };
    });
}

const productionChecks = [
  ['awaitingMutation', true, 'First-time mutation awaiting harvest'],
  ['outputFull', true, 'Facility output is full'],
  ['inputsReady', false, 'Recipe inputs are missing'],
  ['foodReady', false, 'Worker food is unavailable'],
  ['workersReady', false, 'Required worker coverage is missing'],
  ['environmentReady', false, 'Temperature or light requirement is unmet'],
  ['powerReady', false, 'Power requirement is unmet'],
];

export function checkProduction(facilities) {
  return facilities.map(({ id, fields, evidence }) => {
    const result = { id, label: fields.label ?? id };
    const statusAt = evidence.status?.at ?? null;
    const observed = productionChecks.find(([field, value]) => fields[field] === value
      && (statusAt === null || evidence[field]?.at >= statusAt));
    if (observed) {
      const [field, , reason] = observed;
      return { ...result, status: 'blocker recorded', reason, observedAt: evidence[field]?.at ?? null };
    }
    if (fields.status === 'running' || fields.status === 'paused') {
      return { ...result, status: fields.status, observedAt: statusAt };
    }
    return { ...result, status: 'needs check', observedAt: statusAt };
  });
}

function deadline(entity) {
  const time = Date.parse(entity.fields.deadline);
  return Number.isFinite(time) ? time : Number.MAX_SAFE_INTEGER;
}

export function catchQueue(targets) {
  return targets.filter(target => target.fields.status !== 'done')
    .sort((left, right) => deadline(left) - deadline(right) || priority(left) - priority(right))
    .map(({ id, fields }) => ({
      id, target: fields.label ?? id, status: fields.status ?? 'pending',
      next: fields.next ?? null, deadline: fields.deadline ?? null,
    }));
}
