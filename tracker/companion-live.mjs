import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const sessionName = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z_[a-f0-9]{8}$/;
const imageName = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z_([a-z]+)_([a-f0-9]{8})\.png\.json$/;

function captureRoot() {
  const local = process.env.LOCALAPPDATA;
  if (!local) throw new Error('Direct capture needs the Windows desktop session running Aniimo.');
  return join(local, 'AniimoTracker', 'direct-captures');
}

function names(folder) {
  return readdirSync(folder).filter(name => imageName.test(name)).sort().reverse();
}

function sessions(root) {
  return existsSync(root) ? readdirSync(root, {withFileTypes: true})
    .filter(x => x.isDirectory() && sessionName.test(x.name)).map(x => x.name).sort().reverse() : [];
}

function readDetail(folder, name) {
  const result = JSON.parse(readFileSync(join(folder, name), 'utf8'));
  if (!/^[a-f0-9]{64}$/.test(result.id ?? '') || !Array.isArray(result.lines)
      || typeof result.text !== 'string' || basename(result.file) + '.json' !== name) {
    throw new Error('The saved OCR record is incomplete.');
  }
  result.file = join(folder, name.slice(0, -5));
  return result;
}

function summarizeFolder(folder) {
  const files = names(folder);
  const sections = Object.create(null);
  const latest = [];
  for (const name of files) {
    const [, section] = imageName.exec(name);
    sections[section] = (sections[section] ?? 0) + 1;
    if (latest.some(item => item.section === section)) continue;
    const {id, capturedAt, text} = readDetail(folder, name);
    latest.push({id, capturedAt, section, excerpt: text.slice(0, 170)});
  }
  return {folder, files: files.length, sections, latest};
}

export function latestCapture() {
  const root = captureRoot();
  for (const session of sessions(root)) {
    const summary = summarizeFolder(join(root, session));
    if (summary.files) return summary;
  }
  return {folder: null, files: 0, sections: {}, latest: []};
}

export function listFrames(section, offset = 0) {
  const root = captureRoot();
  for (const session of sessions(root)) {
    const folder = join(root, session);
    const files = names(folder).filter(name => !section || imageName.exec(name)[1] === section);
    if (!files.length) continue;
    const items = files.slice(offset, offset + 12).map(name => {
      const {id, capturedAt, section: scope, text} = readDetail(folder, name);
      return {id, capturedAt, section: scope, excerpt: text.slice(0, 100)};
    });
    return {folder, total: files.length, items, nextOffset: offset + 12 < files.length ? offset + 12 : null};
  }
  return {folder: null, total: 0, items: [], nextOffset: null};
}

export function directDetail(id, { verifyImage = false } = {}) {
  if (!/^[0-9a-f]{64}$/.test(id ?? '')) throw new Error('Provide the full image ID from the capture summary.');
  const root = captureRoot();
  for (const session of sessions(root)) {
    const folder = join(root, session);
    for (const file of names(folder).filter(name => name.endsWith('_' + id.slice(0, 8) + '.png.json'))) {
      const detail = readDetail(folder, file);
      if (detail.id !== id) continue;
      if (verifyImage && createHash('sha256').update(readFileSync(detail.file)).digest('hex') !== id) {
        throw new Error('The saved image has changed since capture.');
      }
      return detail;
    }
  }
  return null;
}

export async function collectLive(seconds = 25, inspect = false) {
  if (process.platform !== 'win32') throw new Error('Direct capture needs the Windows desktop session running Aniimo.');
  if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 300) throw new Error('Choose a capture duration from 1 to 300 seconds.');
  const folder = join(captureRoot(), new Date().toISOString().replaceAll(':', '-') + '_' + randomUUID().slice(0, 8));
  mkdirSync(folder, {recursive: true});
  const script = fileURLToPath(new URL('./Capture-AniimoWindow.ps1', import.meta.url));
  const {stdout} = await run('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', script,
    '-OutputFolder', folder, '-Seconds', String(seconds), ...(inspect ? ['-Inspect', '-Limit', '1'] : [])
  ], {encoding: 'utf8', windowsHide: true, timeout: (seconds + 15) * 1000});
  const stats = JSON.parse(stdout.replace(/^\uFEFF/, ''));
  const captures = summarizeFolder(folder);
  return {...captures, ...stats, status: stats.saved ? 'saved' : stats.foregroundSamples ? 'no matching menus' : 'Aniimo window not in foreground'};
}
