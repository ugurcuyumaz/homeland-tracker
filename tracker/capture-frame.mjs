import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const captureSections = ['warehouse', 'residents', 'production', 'targets'];
export const framePattern = /^(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z)_[a-z0-9-]+_[a-f0-9]{8}\.(?:png|jpg)$/;

export function newCapture(observedAt = new Date()) {
  return observedAt.toISOString().replaceAll(':', '-') + '_' + randomUUID().slice(0, 8);
}

export function saveAuditFrame(folder, section, anchor, screenshotUrl, observedAt = new Date()) {
  if (!captureSections.includes(section)) throw new Error('Unknown audit section.');
  if (typeof anchor !== 'string' || anchor.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(anchor)) {
    throw new Error('Use a short capture anchor such as raw-top or plot-01-grapes.');
  }
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(screenshotUrl);
  if (!match) throw new Error('Expected a PNG or JPEG data URL from the selected window.');
  const [stamp, suffix] = newCapture(observedAt).split('_');
  const extension = match[1] === 'jpeg' ? 'jpg' : 'png';
  const path = join(folder, section, `${stamp}_${anchor}_${suffix}.${extension}`);
  writeFileSync(path, Buffer.from(match[2], 'base64'), { flag: 'wx' });
  return path;
}
