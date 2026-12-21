import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

const kinds = new Set([
  'account', 'aniimo', 'catch', 'event', 'facility', 'mutation',
  'reference', 'roster-page', 'session', 'stock', 'upgrade',
]);
const sources = new Set(['screen', 'user', 'manual', 'guide', 'diagnostic']);

export function defaultDatabasePath() {
  const dataDirectory = process.env.LOCALAPPDATA || join(homedir(), '.local', 'share');
  return process.env.ANIIMO_TRACKER_DB || join(dataDirectory, 'AniimoTracker', 'tracker.sqlite');
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireText(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${label} must be a nonempty string`);
  }
}

function validateBatch(batch) {
  if (!isObject(batch) || batch.schemaVersion !== 1) {
    throw new Error('Expected an observation batch with schemaVersion 1');
  }
  requireText(batch.id, 'Batch ID');
  requireText(batch.scope, 'Batch scope');
  if (!sources.has(batch.source)) {
    throw new Error('Source must be screen, user, manual, guide, or diagnostic');
  }
  if (batch.reference != null) requireText(batch.reference, 'Source reference');
  const time = new Date(batch.observedAt);
  if (!Number.isFinite(time.getTime()) || time.toISOString() !== batch.observedAt) {
    throw new Error('observedAt must be a UTC ISO timestamp with milliseconds');
  }
  if (!Array.isArray(batch.records) || batch.records.length === 0) {
    throw new Error('Expected at least one record');
  }

  const seen = new Set();
  for (const record of batch.records) {
    if (!isObject(record) || !kinds.has(record.kind)) {
      throw new Error('Unsupported record kind');
    }
    requireText(record.id, 'Record ID');
    if (batch.source === 'guide' && record.kind !== 'reference') {
      throw new Error('Guide data belongs in reference records');
    }
    const key = JSON.stringify([record.kind, record.id]);
    if (seen.has(key)) throw new Error(`Duplicate record in batch: ${record.kind}/${record.id}`);
    seen.add(key);
    if (!isObject(record.fields) || Object.keys(record.fields).length === 0) {
      throw new Error(`Expected fields for ${record.kind}/${record.id}`);
    }
    for (const [field, value] of Object.entries(record.fields)) {
      requireText(field, 'Field name');
      if (JSON.stringify(value) === undefined) {
        throw new Error(`Field ${field} must be a JSON value`);
      }
    }
  }
}

function digestBatch(batch) {
  const canonical = JSON.stringify(batch, (_key, value) => {
    if (!isObject(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export class Tracker {
  constructor(path = defaultDatabasePath(), { readOnly = false } = {}) {
    this.path = path;
    if (!readOnly && path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path, { readOnly });
    try {
      this.db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
      if (readOnly) {
        const { user_version: version } = this.db.prepare('PRAGMA user_version').get();
        if (version !== 1) throw new Error(`Unsupported tracker database version ${version}`);
      } else {
        this.migrate();
      }
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  migrate() {
    this.transaction(() => {
      const version = this.db.prepare('PRAGMA user_version').get().user_version;
      if (version === 1) return;
      if (version !== 0) throw new Error(`Unsupported tracker database version ${version}`);
      this.db.exec(`
        CREATE TABLE batches (
          seq INTEGER PRIMARY KEY,
          id TEXT UNIQUE NOT NULL,
          digest TEXT NOT NULL,
          observed_at TEXT NOT NULL,
          imported_at TEXT NOT NULL,
          source TEXT NOT NULL,
          reference TEXT,
          scope TEXT NOT NULL
        ) STRICT;
        CREATE TABLE fields (
          batch_seq INTEGER NOT NULL REFERENCES batches(seq),
          kind TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          name TEXT NOT NULL,
          value TEXT NOT NULL CHECK (json_valid(value)),
          PRIMARY KEY (batch_seq, kind, entity_id, name)
        ) STRICT;
        CREATE INDEX fields_by_entity ON fields (kind, entity_id, name);
        PRAGMA user_version = 1;
      `);
    });
  }

  transaction(action) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  record(batch) {
    validateBatch(batch);
    const digest = digestBatch(batch);
    return this.transaction(() => {
      const existing = this.db.prepare('SELECT digest FROM batches WHERE id = ?').get(batch.id);
      if (existing) {
        if (existing.digest !== digest) throw new Error(`Batch ID already has different content: ${batch.id}`);
        return { id: batch.id, imported: false };
      }
      const result = this.db.prepare(`
        INSERT INTO batches (id, digest, observed_at, imported_at, source, reference, scope)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(batch.id, digest, batch.observedAt, new Date().toISOString(), batch.source,
        batch.reference ?? null, batch.scope);
      const insertField = this.db.prepare('INSERT INTO fields VALUES (?, ?, ?, ?, ?)');
      for (const record of batch.records) {
        for (const [name, value] of Object.entries(record.fields)) {
          insertField.run(result.lastInsertRowid, record.kind, record.id, name, JSON.stringify(value));
        }
      }
      return { id: batch.id, imported: true, records: batch.records.length };
    });
  }

  latest(kind, id = null) {
    if (!kinds.has(kind)) throw new Error(`Unsupported record kind: ${kind}`);
    const rows = this.db.prepare(`
      SELECT * FROM (
        SELECT f.entity_id, f.name, f.value, b.id AS batch_id, b.observed_at, b.source, b.reference,
               ROW_NUMBER() OVER (
                 PARTITION BY f.entity_id, f.name ORDER BY b.observed_at DESC, b.seq DESC
               ) AS position
        FROM fields f JOIN batches b ON b.seq = f.batch_seq
        WHERE f.kind = ? AND (? IS NULL OR f.entity_id = ?)
      )
      WHERE position = 1 ORDER BY entity_id, observed_at DESC, name
    `).all(kind, id, id);

    const entities = new Map();
    for (const row of rows) {
      if (!entities.has(row.entity_id)) {
        entities.set(row.entity_id, {
          id: row.entity_id, asOf: row.observed_at,
          fields: Object.create(null), evidence: Object.create(null),
        });
      }
      const entity = entities.get(row.entity_id);
      entity.fields[row.name] = JSON.parse(row.value);
      entity.evidence[row.name] = {
        batch: row.batch_id, at: row.observed_at, source: row.source, reference: row.reference,
      };
    }
    return [...entities.values()];
  }

  status() {
    const account = this.latest('account', 'main')[0];
    const session = this.latest('session', 'current')[0];
    const officialNotice = this.latest('reference', 'latest-official')[0];
    const counts = this.db.prepare(`
      SELECT kind, COUNT(DISTINCT entity_id) AS count FROM fields GROUP BY kind ORDER BY kind
    `).all();
    const live = this.db.prepare(`
      SELECT observed_at, scope FROM batches WHERE source = 'screen'
      ORDER BY observed_at DESC, seq DESC LIMIT 1
    `).get();
    return {
      account: account ? {
        server: account.fields.server ?? null,
        platform: account.fields.platform ?? null,
        pathfinderLevel: account.fields.pathfinderLevel ?? null,
        rvLevel: account.fields.rvLevel ?? null,
        clientBuild: account.fields.clientBuild ?? null,
        partySlotLevels: account.fields.partySlotLevels ?? null,
      } : null,
      accountAsOf: account?.asOf ?? null,
      pathfinderLevelSource: account?.evidence.pathfinderLevel?.source ?? null,
      lastLiveObservation: live ?? null,
      officialNotice: officialNotice ? {
        checkedAt: officialNotice.asOf, url: officialNotice.fields.url ?? null,
      } : null,
      recordedEntities: Object.fromEntries(counts.map(({ kind, count }) => [kind, count])),
      nextStep: session?.fields.nextStep ?? null,
      blocker: session?.fields.blocker ?? null,
    };
  }

  history(kind, id) {
    if (!kinds.has(kind)) throw new Error(`Unsupported record kind: ${kind}`);
    return this.db.prepare(`
      SELECT b.id AS batch, b.observed_at AS at, b.source, b.reference,
             json_group_object(f.name, json(f.value)) AS fields
      FROM fields f JOIN batches b ON b.seq = f.batch_seq
      WHERE f.kind = ? AND f.entity_id = ?
      GROUP BY b.seq ORDER BY b.observed_at DESC, b.seq DESC LIMIT 12
    `).all(kind, id).map(row => ({ ...row, fields: JSON.parse(row.fields) }));
  }

  async saveBackup() {
    const directory = join(dirname(this.path), 'backups');
    mkdirSync(directory, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const destination = join(directory, `tracker-${stamp}-${randomUUID().slice(0, 8)}.sqlite`);
    await backup(this.db, destination);
    return destination;
  }

  close() {
    this.db.close();
  }
}
