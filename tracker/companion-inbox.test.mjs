import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readInboxDetail, scanInbox, watchInbox } from './companion-inbox.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'aniimo-inbox-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = join(root, 'Steam Screenshot Folder');
  const cacheRoot = join(root, 'cache');
  await mkdir(folder);
  return { folder, cacheRoot };
}

async function recognize(folder, names) {
  const images = await Promise.all(names.map(async name => {
    const file = join(folder, name);
    const text = await readFile(file, 'utf8');
    return { file, text, lines: [{ text, words: [] }] };
  }));
  return { language: 'en-US', images };
}

test('reads mixed screenshot extensions in batches, caches identical bytes and preserves source files', async t => {
  const { folder, cacheRoot } = await fixture(t);
  const names = ['00 one, two.JpG', '01 renamed.PNG', '02 missing.jpg', 'ignore.txt'];
  await Promise.all(names.map((name, i) => writeFile(join(folder, name), ['text1', 'text1', 'text2', 'ignore'][i])));
  const scan = await scanInbox(folder, { cacheRoot, recognize });
  assert.equal(scan.files, 3);
  assert.equal(scan.recognized, 2);
  assert.equal(scan.cached, 1);
  assert.equal(scan.failed, 0);
  assert.deepEqual(scan.items.map(row => row.file), [names[0], names[2]]);
  const detail = readInboxDetail(scan.items[0].id, { cacheRoot });
  assert.deepEqual(readInboxDetail(join(folder, names[1]), { cacheRoot }), { ...detail, file: join(folder, names[1]) });
  assert.equal(detail.language, 'en-US');
  assert.equal(detail.file, join(folder, names[0]));
  assert.equal(detail.lines[0].text, 'text1');
  assert.deepEqual((await readdir(folder)).sort(), names);
  await writeFile(join(folder, '03 new name.jpeg'), 'text2');
  const again = await scanInbox(folder, { cacheRoot, recognize: assert.fail });
  assert.equal(again.cached, 4);
  assert.equal(again.recognized, 0);
  await writeFile(join(folder, names[0]), 'updated');
  assert.throws(() => readInboxDetail(join(folder, names[0]), { cacheRoot }), /changed/);
  const changed = await scanInbox(folder, { cacheRoot, recognize });
  assert.equal(changed.recognized, 1);
  assert.equal(changed.items[0].excerpt, 'updated');
  assert.equal(await readFile(join(folder, names[1]), 'utf8'), 'text1');
});

test('failures are retryable, output is bounded, and a failed batch releases its transaction', async t => {
  const { folder, cacheRoot } = await fixture(t);
  for (let i = 0; i < 13; i++) await writeFile(join(folder, `img${String(i).padStart(2, '0')}.png`), String(i));
  const failed = await scanInbox(folder, {
    cacheRoot, recognize: async (_dir, names) => ({ images: names.map(file => ({ file, error: 'decode failed' })) }),
  });
  assert.equal(failed.failed, 13);
  assert.equal(failed.errors.length, 5);
  assert.equal(failed.omittedErrors, 8);

  let batches = 0;
  await assert.rejects(scanInbox(folder, { cacheRoot, recognize: (...args) => {
    if (++batches === 2) throw new Error('helper stopped');
    return recognize(...args);
  } }), /helper stopped/);
  const retry = await scanInbox(folder, { cacheRoot, recognize });
  assert.equal(retry.cached, 12);
  assert.equal(retry.recognized, 1);
  assert.equal(retry.items[0].file, 'img12.png');

  const fresh = await scanInbox(folder, { cacheRoot: join(cacheRoot, 'fresh'), recognize });
  assert.equal(fresh.items.length, 5);
  assert.equal(fresh.omittedItems, 8);
});

test('overlapping scans recognize a file once and watch can stop after its initial report', async t => {
  const { folder, cacheRoot } = await fixture(t);
  await writeFile(join(folder, 'shot.jpg'), 'once');
  let calls = 0;
  const options = { cacheRoot, recognize: async (...args) => {
    calls++;
    await new Promise(resolve => setTimeout(resolve, 30));
    return recognize(...args);
  } };
  const scans = await Promise.all([scanInbox(folder, options), scanInbox(folder, options)]);
  assert.equal(calls, 1);
  assert.deepEqual(scans.map(row => row.recognized).sort(), [0, 1]);
  const controller = new AbortController();
  const watch = watchInbox(folder, { ...options, signal: controller.signal });
  assert.equal((await watch.next()).value.cached, 1);
  controller.abort();
  assert.equal((await watch.next()).done, true);
});

test('a save wakes the watcher before the fallback and preserves the Steam filename for verification', async t => {
  const { folder, cacheRoot } = await fixture(t);
  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(3000)]);
  const listener = watchInbox(folder, { cacheRoot, recognize, signal, debounceMs: 40, intervalMs: 60000 });
  try {
    assert.equal((await listener.next()).value.files, 0);
    const next = listener.next();
    const source = join(folder, '20261130124501_1.jpg');
    await writeFile(source, 'partial');
    await writeFile(source, 'complete screenshot');
    const { value } = await next;
    assert.equal(value.items[0].excerpt, 'complete screenshot');
    assert.equal(readInboxDetail(value.items[0].id, { cacheRoot }).file, source);
    const waiting = listener.next();
    stop.abort();
    assert.equal((await waiting).done, true);
  } finally {
    stop.abort();
    await listener.return();
  }
});

test('periodic reconciliation retries a failed helper without needing another file event', async t => {
  const { folder, cacheRoot } = await fixture(t);
  await writeFile(join(folder, 'shot.png'), 'ready');
  let calls = 0;
  const stop = new AbortController();
  const listener = watchInbox(folder, {
    cacheRoot, signal: stop.signal, intervalMs: 1000,
    recognize: (...args) => { if (!calls++) throw new Error('OCR unavailable'); return recognize(...args); },
  });
  try {
    assert.equal((await listener.next()).value.watchError, 'OCR unavailable');
    assert.equal((await listener.next()).value.recognized, 1);
  } finally {
    stop.abort();
    await listener.return();
  }
});
