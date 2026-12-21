import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tracker } from './store.mjs';
import { captureSections as sections, framePattern, newCapture } from './capture-frame.mjs';
import { saveReviewedBatch } from './observation-files.mjs';

const trackerFolder = dirname(fileURLToPath(import.meta.url));
const captureName = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z_[a-f0-9]{8}$/;
const usage = 'Use capture start | latest | status [FOLDER] | read FOLDER SECTION [MATCH] | checkpoint FOLDER SECTION STATE NOTE | import-reviewed FOLDER SECTION FILE.';

function captureRoot() {
  if (!process.env.LOCALAPPDATA) throw new Error('Run from the local Windows shell with LOCALAPPDATA set.');
  return join(process.env.LOCALAPPDATA, 'AniimoTracker', 'captures');
}

function latestCapture() {
  const root = captureRoot();
  if (!existsSync(root)) return null;
  const folders = readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && captureName.test(entry.name))
    .map(entry => entry.name)
    .sort()
    .reverse();
  for (const name of folders) {
    const folder = join(root, name);
    const status = summary(folder);
    if (Object.values(status).some(section => section.saved || section.checkpoint)) {
      return { folder, sections: status };
    }
  }
  return null;
}

function listFrames(folder, section) {
  if (!sections.includes(section)) throw new Error(`Expected a section: ${sections.join(', ')}`);
  return readdirSync(join(folder, section), { withFileTypes: true })
    .filter(entry => entry.isFile() && framePattern.test(entry.name))
    .map(entry => entry.name)
    .sort();
}

function summary(folder) {
  const log = join(folder, 'progress.jsonl');
  const checkpoints = existsSync(log)
    ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
    : [];
  return Object.fromEntries(sections.map(section => {
    const files = listFrames(folder, section);
    return [section, {
      saved: files.length,
      lastFrame: files.at(-1) ?? null,
      checkpoint: checkpoints.findLast(point => point.section === section) ?? null,
    }];
  }));
}

function checkpoint(folder, section, state, note) {
  const frames = listFrames(folder, section);
  if (!['partial', 'complete', 'blocked'].includes(state) || !note?.trim()) {
    throw new Error('Provide partial, complete, or blocked and a note with coverage and the next view.');
  }
  if (state === 'complete' && !frames.length) throw new Error('Save evidence before marking a section complete.');
  const entry = { section, state, note, saved: frames.length, at: new Date().toISOString() };
  appendFileSync(join(folder, 'progress.jsonl'), JSON.stringify(entry) + '\n', 'utf8');
  return entry;
}

function readSection(folder, section, anchor) {
  const files = listFrames(folder, section);
  const selected = anchor ? files.filter(name => name.includes(anchor)) : files;
  if (!selected.length) throw new Error(`No matching saved frames for ${section}.`);
  const report = join(folder, `${section}-ocr.json`);
  const saved = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : { images: [] };
  const byName = new Map(saved.images.map(image => [image.file.split(/[\\/]/).at(-1), image]));
  const pending = selected.filter(name => !byName.has(name) || byName.get(name).error);
  let language = saved.language;
  for (let start = 0; start < pending.length; start += 24) {
    const result = spawnSync('powershell.exe', [
      '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-File',
      join(trackerFolder, 'Read-AniimoScreenshot.ps1'), '-Path', join(folder, section),
      '-FileNames', pending.slice(start, start + 24).join(','),
    ], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr.trim() || `OCR exited with code ${result.status}`);
    const batch = JSON.parse(result.stdout.replace(/^\uFEFF/, ''));
    language = batch.language;
    for (const image of batch.images) byName.set(image.file.split(/[\\/]/).at(-1), image);
    const images = files.filter(name => byName.has(name)).map(name => byName.get(name));
    writeFileSync(report, JSON.stringify({ language, images }, null, 2), 'utf8');
  }
  const frames = selected.map(frame => {
    const image = byName.get(frame);
    if (!image) throw new Error(`OCR did not return ${frame}.`);
    return {
      frame,
      ...(image.error ? { error: image.error } : { lines: image.lines.map(line => line.text) }),
    };
  });
  return { section, report, language, processed: pending.length, frames };
}

function prepareBatches(folder, section, reviewFile) {
  const files = new Set(listFrames(folder, section));
  const review = JSON.parse(readFileSync(reviewFile, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(review) || !review.length) throw new Error('Expected a nonempty array of reviewed frames.');
  const seen = new Set();
  return review.map(({ frame, scope, records }) => {
    if (!files.has(frame) || seen.has(frame)) throw new Error(`Unknown or repeated capture: ${frame}`);
    seen.add(frame);
    const [date, time] = framePattern.exec(frame)[1].split('T');
    const reference = join(folder, section, frame);
    const id = createHash('sha256').update(JSON.stringify([section, frame, scope, records])).digest('hex').slice(0, 24);
    return {
      schemaVersion: 1, id: `audit-${id}`, source: 'screen',
      observedAt: `${date}T${time.replaceAll('-', ':')}`,
      reference, scope, records,
    };
  });
}

function importReviewed(folder, section, reviewFile) {
  const batches = prepareBatches(folder, section, reviewFile);
  const validation = new Tracker(':memory:');
  try {
    for (const batch of batches) validation.record(batch);
  } finally {
    validation.close();
  }
  const tracker = new Tracker();
  try {
    const results = batches.map(batch => {
      saveReviewedBatch(batch);
      return tracker.record(batch);
    });
    return { section, results };
  } finally {
    tracker.close();
  }
}

export function runCapture([verb, folderArg, section, detail, note, ...rest]) {
  if (rest.length || (note && verb !== 'checkpoint')) throw new Error('Unexpected capture arguments.');
  if (verb === 'start' && !folderArg) {
    const folder = join(captureRoot(), newCapture());
    for (const name of sections) mkdirSync(join(folder, name), { recursive: true });
    return { folder };
  }
  if ((verb === 'status' || verb === 'latest') && !folderArg) return latestCapture() ?? { folder: null };
  if (!folderArg || !existsSync(folderArg)) throw new Error('Provide an existing audit folder from capture start.');
  const folder = resolve(folderArg);
  if (verb === 'status' && !section) return { folder, sections: summary(folder) };
  if (verb === 'read' && section) return readSection(folder, section, detail);
  if (verb === 'checkpoint' && section) return checkpoint(folder, section, detail, note);
  if (verb === 'import-reviewed' && section && detail) return importReviewed(folder, section, detail);
  throw new Error(usage);
}
