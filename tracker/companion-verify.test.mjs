import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyChange } from './companion-verify.mjs';

const rule = {
  panel: [0.4, 0.1, 0.95, 0.85], field: [0.45, 0.38, 0.90, 0.52],
  context: 'Plot 3', target: 'Woodworking Bench', before: 'Standard Planks', after: 'Laminated Beams',
};
function row(text, x, y, width = 25) {
  return { text, words: [{ text, x, y, width, height: 4 }] };
}
function frame(id, second, value, { context = rule.context, target = rule.target, extra = [] } = {}) {
  return { width: 100, height: 100, file: id + '.png', id,
    capturedAt: '2026-11-15T12:15:' + second + 'Z',
    lines: [row(context, 50, 16), row(target, 50, 28), row(value, 50, 44), ...extra] };
}
const first = () => frame('first', '02', rule.before);

test('confirms the exact field in the same named panel despite resolution changes', () => {
  const second = frame('second', '12', rule.after);
  second.width *= 2;
  for (const line of second.lines) for (const word of line.words) {
    word.x *= 2;
    word.width *= 2;
  }
  assert.equal(verifyChange(first(), second, { ...rule, actionAt:'2026-11-15T12:15:05Z' }).status, 'confirmed');
});

test('distinguishes unchanged from a changed value elsewhere, other plots, and ambiguous readings', () => {
  const outside = frame('second', '12', rule.before, { extra:[row(rule.after, 1, 44)] });
  assert.equal(verifyChange(first(), outside, rule).status, 'unchanged');
  for (const after of [
    frame('second', '12', rule.after, {context:'Plot 4'}),
    frame('second', '12', rule.after, {extra:[row(rule.context, 60, 65)]}),
    frame('second', '12', rule.after, {extra:[row(rule.before, 55, 39)]}),
    frame('second', '12', rule.after, {extra:[row('999', 21, 43)]}),
    frame('second', '12', rule.after + ' Recipe'),
  ]) assert.equal(verifyChange(first(), after, rule).status, 'inconclusive');
});

test('duplicate, reversed, unorderable, and unrelated-time evidence stays inconclusive', () => {
  const before = first();
  for (const after of [frame('first', '12', rule.after), frame('old', '01', rule.after),
    {...frame('unknown', '12', rule.after), capturedAt:undefined, recognizedAt:'2026-12-01T10:00:00Z'}]) {
    assert.equal(verifyChange(before, after, rule).status, 'inconclusive');
  }
  assert.equal(verifyChange(before,frame('second','12',rule.after),{...rule,actionAt:'2026-12-02T10:00:00Z'}).status, 'inconclusive');
  assert.equal(verifyChange({...before,id:undefined},{...before,file:'copy.png',id:undefined,capturedAt:'2026-11-15T12:16:00Z'},rule).status, 'inconclusive');
});

test('reads saved tracker capture and Steam screenshot timestamps', () => {
  const before = first();
  const after = frame('second','12',rule.after);
  delete before.capturedAt;
  delete after.capturedAt;
  before.file = '2026-11-15T12-15-02.000Z_bench_aabbccdd.jpg';
  after.file = '2026-11-15T12-15-12.000Z_bench_ddccbbaa.jpg';
  assert.equal(verifyChange(before, after, rule).status, 'confirmed');
  before.file = 'C:\\shots\\20261115121502_1.jpg';
  after.file = 'C:\\shots\\20261115121512_1.jpg';
  assert.equal(verifyChange(before, after, rule).status, 'confirmed');
  after.file = 'D:\\other\\20261115121512_1.jpg';
  assert.equal(verifyChange(before, after, rule).status, 'inconclusive');
});

test('rejects invalid rules and reports malformed OCR as inconclusive', () => {
  const after = frame('second','12',rule.after);
  assert.throws(() => verifyChange(first(),after,{...rule,field:[0,0,1,1]}),/inside/);
  assert.throws(() => verifyChange(first(),after,{...rule,after:rule.before}),/distinct/);
  after.lines[1].words[0].x = NaN;
  assert.equal(verifyChange(first(),after,rule).status, 'inconclusive');
});
