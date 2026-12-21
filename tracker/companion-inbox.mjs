import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpathSync, statSync, watch } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve, win32 } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const samples = 5;
const batchSize = 12;
const maxBytes = 64 * 1024 * 1024;
const supported = /\.(?:png|jpe?g)$/i;
const cacheName = 'screenshot-ocr-v1.sqlite';

function defaultCache() {
  const local = process.env.LOCALAPPDATA || join(homedir(), '.local', 'share');
  return join(local, 'AniimoTracker', 'inbox');
}

async function windowsOcr(folder, files) {
  const script = fileURLToPath(new URL('./Read-AniimoScreenshot.ps1', import.meta.url));
  const { stdout } = await run('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', script,
    '-Path', folder, '-FileNames', files.join(','),
  ], { encoding: 'utf8', windowsHide: true, timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
  return JSON.parse(stdout.replace(/^\uFEFF/, ''));
}

function stamp(info) {
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join('/');
}

// Yield while another scanner owns its batch. SQLite releases the lock on process exit.
async function waitForLock(operation) {
  const end = Date.now() + 150000;
  for (;;) {
    try {
      return operation();
    } catch (error) {
      if (![5, 6].includes(error.errcode & 255) || Date.now() >= end) throw error;
      await delay(100);
    }
  }
}

function failure(report, name, error) {
  report.failed++;
  if (report.errors.length < samples) {
    report.errors.push({ file: name, error: String(error.message || error).slice(0, 240) });
  }
}

async function scanBatch(db, folder, names, report, recognize) {
  await waitForLock(() => db.exec('BEGIN IMMEDIATE'));
  let staging;
  try {
    const knownFile = db.prepare('SELECT stamp FROM sources WHERE path = ?');
    const knownHash = db.prepare('SELECT 1 FROM images WHERE id = ?');
    const saveSource = db.prepare('INSERT OR REPLACE INTO sources (path, stamp, id) VALUES (?, ?, ?)');
    const saveImage = db.prepare('INSERT INTO images (id, detail) VALUES (?, ?)');
    const pending = new Map();

    for (const name of names) {
      const source = join(folder, name);
      let fileStamp, bytes;
      try {
        const info = await stat(source, { bigint: true });
        fileStamp = stamp(info);
        if (knownFile.get(source)?.stamp === fileStamp) {
          report.cached++;
          continue;
        }
        if (!info.isFile() || info.size === 0n || info.size > maxBytes) {
          throw new Error('Expected a nonempty screenshot of 64 MiB or less.');
        }
        bytes = await readFile(source);
        if (fileStamp !== stamp(await stat(source, { bigint: true }))) {
          throw new Error('File changed during reading. Retry once it is saved.');
        }
      } catch (error) {
        failure(report, name, error);
        continue;
      }

      const id = createHash('sha256').update(bytes).digest('hex');
      if (knownHash.get(id)) {
        saveSource.run(source, fileStamp, id);
        report.cached++;
        continue;
      }
      const alias = { source, fileStamp, name };
      const existing = pending.get(id);
      if (existing) {
        existing.aliases.push(alias);
        continue;
      }
      staging ??= await mkdtemp(join(tmpdir(), 'aniimo-ocr-'));
      // The exact hashed bytes go to OCR. Machine-generated names also handle commas in Steam filenames.
      const stagedName = id + extname(name).toLowerCase();
      await writeFile(join(staging, stagedName), bytes);
      pending.set(id, { stagedName, aliases: [alias] });
    }

    if (pending.size) {
      const batch = await recognize(staging, [...pending.values()].map(item => item.stagedName));
      if (!Array.isArray(batch?.images)) throw new Error('OCR returned an invalid image list.');
      const images = new Map(batch.images.map(image => [win32.basename(image.file), image]));
      for (const [id, { aliases, stagedName }] of pending) {
        const image = images.get(stagedName);
        if (!image || image.error || typeof image.text !== 'string' || !Array.isArray(image.lines)) {
          for (const { name } of aliases) failure(report, name, image?.error || 'OCR result is missing or incomplete.');
          continue;
        }
        const file = aliases[0].source;
        const detail = { ...image, file, id, recognizedAt: new Date().toISOString(), language: batch.language ?? null };
        saveImage.run(id, JSON.stringify(detail));
        for (const { source, fileStamp } of aliases) saveSource.run(source, fileStamp, id);
        report.recognized++;
        report.cached += aliases.length - 1;
        if (report.items.length < samples) {
          report.items.push({ id, file: aliases[0].name, excerpt: image.text.replace(/\s+/g, ' ').trim().slice(0, 120) });
        }
      }
    }
    await waitForLock(() => db.exec('COMMIT'));
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    if (staging) await rm(staging, { recursive: true, force: true });
  }
}

export async function scanInbox(folder, { cacheRoot = defaultCache(), recognize = windowsOcr } = {}) {
  if (typeof folder !== 'string' || !folder.trim()) throw new Error('Provide a screenshot folder.');
  folder = await realpath(folder);
  const names = (await readdir(folder, { withFileTypes: true }))
    .filter(entry => entry.isFile() && supported.test(entry.name)).map(entry => entry.name).sort();
  const cacheFile = resolve(cacheRoot, cacheName);
  await mkdir(cacheRoot, { recursive: true });
  const db = new DatabaseSync(cacheFile);
  const report = { folder, cacheFile, files: names.length, recognized: 0, cached: 0, failed: 0, items: [], errors: [] };
  try {
    await waitForLock(() => db.exec(`
      CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, detail TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sources (path TEXT PRIMARY KEY, stamp TEXT NOT NULL, id TEXT NOT NULL REFERENCES images(id));
    `));
    for (let offset = 0; offset < names.length; offset += batchSize) {
      await scanBatch(db, folder, names.slice(offset, offset + batchSize), report, recognize);
    }
  } finally {
    db.close();
  }
  return { ...report, omittedItems: report.recognized - report.items.length, omittedErrors: report.failed - report.errors.length };
}

export function readInboxDetail(idOrPath, { cacheRoot = defaultCache() } = {}) {
  if (typeof idOrPath !== 'string' || !idOrPath.trim()) throw new Error('Provide a screenshot SHA-256 ID or file path.');
  const db = new DatabaseSync(resolve(cacheRoot, cacheName), { readOnly: true, timeout: 5000 });
  try {
    const row = /^[a-f0-9]{64}$/i.test(idOrPath)
      ? db.prepare('SELECT detail FROM images WHERE id = ?').get(idOrPath.toLowerCase())
      : db.prepare('SELECT detail, path, stamp FROM sources JOIN images USING (id) WHERE path = ?').get(realpathSync.native(idOrPath));
    if (!row) throw new Error('Screenshot is absent from the OCR cache.');
    const detail = JSON.parse(row.detail);
    if (row.path) {
      if (stamp(statSync(row.path, { bigint: true })) !== row.stamp) throw new Error('Screenshot has changed. Scan its folder again.');
      // Capture time belongs to the requested filename, including a cached alias.
      detail.file = row.path;
    }
    return detail;
  } finally {
    db.close();
  }
}

export async function* watchInbox(folder, { intervalMs = 30000, debounceMs = 350, signal, ...options } = {}) {
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 1000) throw new Error('Polling interval must be at least one second.');
  if (!Number.isSafeInteger(debounceMs) || debounceMs < 0) throw new Error('Screenshot debounce must be a nonnegative millisecond count.');
  folder = await realpath(folder);
  let watcher, wake, previous;
  let revision = 0;
  let lastEvent = 0;
  const notify = () => wake?.();
  signal?.addEventListener('abort', notify);
  try {
    while (!signal?.aborted) {
      if (!watcher) {
        try {
          watcher = watch(folder, (_event, file) => {
            if (file && !supported.test(file)) return;
            revision++;
            lastEvent = Date.now();
            notify();
          });
          watcher.once('error', () => watcher?.close());
          watcher.once('close', () => { watcher = undefined; });
        } catch {
          // A disconnected or unsupported filesystem still gets periodic scans.
        }
      }

      const startRevision = revision;
      let report, summary;
      try {
        report = await scanInbox(folder, options);
        summary = JSON.stringify([report.files, report.failed, report.errors]);
      } catch (error) {
        const watchError = String(error.message || error).slice(0, 360);
        report = { folder, watchError, retryAfterMs: intervalMs };
        summary = JSON.stringify([watchError]);
        if (error.code === 'ENOENT') watcher?.close();
      }
      const fallbackAt = Date.now() + intervalMs;
      if (!signal?.aborted && (summary !== previous || report.recognized)) yield report;
      previous = summary;
      while (!signal?.aborted) {
        const nextScan = revision === startRevision ? fallbackAt : Math.min(fallbackAt, lastEvent + debounceMs);
        const remaining = nextScan - Date.now();
        if (remaining <= 0) break;
        await new Promise(resolve => {
          const timer = setTimeout(resolve, remaining);
          wake = () => { clearTimeout(timer); resolve(); };
        });
        wake = undefined;
      }
    }
  } finally {
    watcher?.close();
    signal?.removeEventListener('abort', notify);
  }
}
