import { readFileSync } from 'node:fs';
import { Tracker } from './store.mjs';
import { rosterPageBatch } from './roster-page.mjs';
import { runCapture } from './audit-capture.mjs';
import { recoverObservations } from './observation-files.mjs';
import { catchQueue, checkProduction, planShortages, reviewRoster } from './workflows.mjs';

const usage = 'node tracker/cli.mjs <status|import FILE|scan-page FILE|pages|show KIND [ID]|history KIND ID|review [ID]|needs [ID]|production [ID]|catches [ID]|backup|recover-observations> [--offset N]\nnode tracker/cli.mjs companion [help]\nnode tracker/cli.mjs capture <start|latest|status [FOLDER]|read FOLDER SECTION [MATCH]|checkpoint FOLDER SECTION STATE NOTE|import-reviewed FOLDER SECTION FILE>';
const pageSize = 12;

function readJson(file) {
  return JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8').replace(/^\uFEFF/, ''));
}

function compact(rows, id, offset) {
  if (id) return rows.find(row => row.id === id) ?? null;
  const items = rows.slice(offset, offset + pageSize);
  return { total: rows.length, items, nextOffset: offset + items.length < rows.length ? offset + items.length : null };
}

async function run(args) {
  if (args[0] === 'companion') {
    const { runCompanion } = await import('./companion.mjs');
    return runCompanion(args.slice(1));
  }
  if (args[0] === 'capture') return runCapture(args.slice(1));
  const offsetFlag = args.indexOf('--offset');
  let offset = 0;
  if (offsetFlag !== -1) {
    offset = Number(args[offsetFlag + 1]);
    if (offsetFlag !== args.length - 2 || !Number.isSafeInteger(offset) || offset < 0) {
      throw new Error(usage);
    }
    args = args.slice(0, offsetFlag);
  }
  const [command = 'status', target, id, ...extra] = args;
  if (command === 'help' || command === '--help') return usage;
  if (extra.length || (id && command !== 'show' && command !== 'history')) throw new Error(usage);
  const tracker = new Tracker();
  try {
    switch (command) {
      case 'status':
        if (target) throw new Error(usage);
        return tracker.status();
      case 'recover-observations':
        if (target) throw new Error(usage);
        return recoverObservations(tracker);
      case 'import':
        if (!target) throw new Error(usage);
        return tracker.record(readJson(target));
      case 'scan-page': {
        if (!target) throw new Error(usage);
        const batch = rosterPageBatch(readJson(target));
        const [page] = batch.records;
        return { ...tracker.record(batch), page: page.id, cards: page.fields.occupied };
      }
      case 'pages': {
        if (target) throw new Error(usage);
        const pages = tracker.latest('roster-page').map(({ id: pageId, asOf, fields }) => ({
          id: pageId, asOf, occupied: fields.occupied, capacity: fields.capacity,
        }));
        return compact(pages, null, offset);
      }
      case 'show': {
        if (!target) throw new Error(usage);
        const rows = tracker.latest(target, id ?? null);
        if (id) return rows[0] ?? null;
        return compact(rows.map(({ id: rowId, asOf }) => ({ id: rowId, asOf })), null, offset);
      }
      case 'history':
        if (!target || !id) throw new Error(usage);
        return tracker.history(target, id);
      case 'review': {
        const rows = reviewRoster(tracker.latest('aniimo'));
        if (target) return compact(rows, target, offset);
        const review = rows.filter(row => row.decision === 'review');
        const pending = rows.filter(row => row.decision === 'pending');
        return {
          counts: {
            keep: rows.filter(row => row.decision === 'keep').length,
            pending: pending.length,
            review: review.length,
          },
          ...compact([...review, ...pending], null, offset),
        };
      }
      case 'needs':
        return compact(planShortages(tracker.latest('upgrade'), tracker.latest('stock')), target, offset);
      case 'production':
        return compact(checkProduction(tracker.latest('facility', target ?? null)), target, offset);
      case 'catches':
        return compact(catchQueue(tracker.latest('catch', target ?? null)), target, offset);
      case 'backup':
        if (target) throw new Error(usage);
        return { backup: await tracker.saveBackup() };
      default:
        throw new Error(usage);
    }
  } finally {
    tracker.close();
  }
}

try {
  const output = await run(process.argv.slice(2));
  if (output !== undefined) console.log(typeof output === 'string' ? output : JSON.stringify(output));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
