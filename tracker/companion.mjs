import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readTracker } from './companion-data.mjs';
import { planFarm } from './companion-farm.mjs';
import { summarizeEconomy } from './companion-economy.mjs';
import { planTeams } from './companion-teams.mjs';
import { scanInbox, readInboxDetail } from './companion-inbox.mjs';
import { verifyChange } from './companion-verify.mjs';
import { recordReviewedImage } from './companion-record.mjs';
import { collectLive, directDetail, latestCapture, listFrames } from './companion-live.mjs';

const usage = [
  'node tracker/cli.mjs companion [--since CURSOR]',
  'node tracker/cli.mjs companion roster [SPECIES-OR-PAGE] [--offset N]',
  'node tracker/cli.mjs companion teams | farm [SCENARIO.json]',
  'node tracker/cli.mjs companion live [SECONDS] | latest | inspect',
  'node tracker/cli.mjs companion frames [SECTION] [--offset N] | text IMAGE-ID [MATCH]',
  'node tracker/cli.mjs companion inbox SCREENSHOT-FOLDER | watch [SECONDS]',
  'node tracker/cli.mjs companion detail IMAGE-ID | verify BEFORE-ID AFTER-ID CHECK.json',
  'node tracker/cli.mjs companion record IMAGE-ID REVIEW.json'
].join('\n');

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
}

function evidence(id, verifyImage = false) {
  return (process.env.LOCALAPPDATA && directDetail(id, {verifyImage})) || readInboxDetail(id);
}

function pageCards(snapshot) {
  return snapshot.pages.details.flatMap(page =>
    (Array.isArray(page.fields.cards) ? page.fields.cards : []).map(card => ({
      page: page.id, slot: card.slot, species: card.species ?? null, cp: card.cp ?? null,
      observedAt: page.evidence?.cards?.at ?? page.asOf
    }))
  );
}

function rosterSummary(snapshot) {
  const slots = pageCards(snapshot);
  const known = slots.filter(x => x.species).length;
  const dates = slots.map(x => x.observedAt).filter(Boolean).sort();
  return {
    pagesScanned: snapshot.pages.details.length,
    recordedCardSightings: slots.length, labeledSightings: known, unlabeledSightings: slots.length - known,
    individualRecordsMarkedOwned: snapshot.aniimos.filter(x => x.fields.status === 'owned').length,
    earliestPageReading: dates[0] ?? null, latestPageReading: dates.at(-1) ?? null
  };
}

function pageArgs(args) {
  let offset = 0;
  if (args.includes('--offset')) {
    if (args.indexOf('--offset') !== args.length - 2 || !/^\d+$/.test(args.at(-1))) throw new Error(usage);
    offset = Number(args.at(-1));
    if (!Number.isSafeInteger(offset)) throw new Error(usage);
    args = args.slice(0, -2);
  }
  if (args.length > 1) throw new Error(usage);
  return {query: args[0]?.toLowerCase(), offset};
}

function roster(snapshot, args) {
  const {query, offset} = pageArgs(args);
  const matches = pageCards(snapshot).filter(row => !query || row.page.toLowerCase() === query || row.species?.toLowerCase() === query);
  const copies = query ? snapshot.aniimos
    .filter(row => row.fields.status !== 'released'
      && [row.id, row.fields.species].some(value => value?.toLowerCase() === query))
    .slice(offset, offset + 12)
    .map(row => ({id: row.id, observedAt: row.asOf, fields: row.fields})) : [];
  return {
    total: matches.length,
    items: matches.slice(offset, offset + 12),
    nextOffset: offset + 12 < matches.length ? offset + 12 : null,
    individualRecords: copies
  };
}

function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
}

export function changedSections(sections, since) {
  const names = Object.keys(sections);
  const old = since?.split('.') ?? [];
  if (since !== undefined && (old.length !== names.length + 1 || old.shift() !== 'v1' || old.some(v => !/^[0-9a-f]{16}$/.test(v)))) {
    throw new Error('Use the cursor returned by the previous companion briefing.');
  }
  const hashes = names.map(name => digest(sections[name]));
  const cursor = ['v1', ...hashes].join('.');
  const changes = Object.fromEntries(names.filter((_, i) => hashes[i] !== old[i]).map(name => [name, sections[name]]));
  return {cursor, changes};
}

export async function runCompanion(args) {
  const [verb, ...options] = args;
  if (verb === 'help' || verb === '--help') return usage;
  if (verb === 'live' || verb === 'watch') {
    if (options.length > 1) throw new Error(usage);
    return collectLive(options.length ? Number(options[0]) : 25);
  }
  if (verb === 'inspect' && options.length === 0) return collectLive(8, true);
  if (verb === 'latest' && options.length === 0) return latestCapture();
  if (verb === 'frames') {
    const {query, offset} = pageArgs(options);
    return listFrames(query, offset);
  }
  if (verb === 'text' && (options.length === 1 || options.length === 2)) {
    const {id, capturedAt, section, lines} = evidence(options[0]);
    const match = options[1]?.toLowerCase();
    const matches = lines.map(x => x.text).filter(x => !match || x.toLowerCase().includes(match));
    return {id, capturedAt, section, lines: matches.slice(0, 60), omitted: Math.max(0, matches.length - 60)};
  }
  if (verb === 'inbox' && options.length === 1) return scanInbox(resolve(options[0]));
  if (verb === 'detail' && options.length === 1) return evidence(options[0]);
  if (verb === 'record' && options.length === 2) {
    return recordReviewedImage(evidence(options[0], true), readJson(options[1]));
  }
  if (verb === 'verify' && options.length === 3) {
    const [before, after, spec] = options;
    return verifyChange(evidence(before), evidence(after), readJson(spec));
  }
  if (verb === 'farm' && options.length === 1) return planFarm(readJson(options[0]));
  if (verb && !['teams', 'roster', 'farm', '--since'].includes(verb)) throw new Error(usage);
  if (verb === '--since' ? options.length !== 1 : (verb !== 'roster' && options.length)) throw new Error(usage);
  const snapshot = readTracker();
  if (verb === 'roster') return roster(snapshot, options);
  if (verb === 'teams') return planTeams(snapshot);
  if (verb === 'farm') return summarizeEconomy(snapshot);
  const team = planTeams(snapshot);
  const facilityCounts = {};
  for (const x of snapshot.production) facilityCounts[x.status] = (facilityCounts[x.status] ?? 0) + 1;
  return changedSections({
    lastGameObservation: snapshot.status.lastLiveObservation,
    roster: rosterSummary(snapshot),
    savedBattle: {coverage: team.savedBattle.coverage, slots: team.savedBattle.slots.map(({slot, species, state}) => ({slot, species, state}))},
    eggHeist: team.slots.map(({slot, species, role}) => ({slot, species, role})),
    materials: snapshot.needs.map(({label, items, status}) => ({label, ...(items ? {shortages:items.map(x => ({item:x.item, missing:x.missing}))} : {status})})),
    facilityChecks: facilityCounts
  }, verb === '--since' ? options[0] : undefined);
}
