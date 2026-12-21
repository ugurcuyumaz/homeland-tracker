import { Tracker } from './store.mjs';
import { checkProduction, planShortages, reviewRoster } from './workflows.mjs';

/** Read one SQLite snapshot, including per-field evidence for later decisions. */
export function readTracker(path) {
  const tracker = new Tracker(path, { readOnly: true });
  try {
    tracker.db.exec('BEGIN');
    const status = tracker.status();
    const pages = { details: tracker.latest('roster-page') };
    const aniimos = tracker.latest('aniimo');
    const upgrades = tracker.latest('upgrade');
    const stock = tracker.latest('stock');
    const facilities = tracker.latest('facility');
    tracker.db.exec('COMMIT');

    return {
      status, pages, aniimos, upgrades, stock, facilities,
      needs: planShortages(upgrades, stock),
      production: checkProduction(facilities),
      review: reviewRoster(aniimos),
    };
  } finally {
    tracker.close();
  }
}
