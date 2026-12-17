import test from 'node:test';
import assert from 'node:assert/strict';
import { planOriginalFileBackfill } from '../src/lib/originalFileBackfill.ts';
const bytes = new Uint8Array([1, 2, 255]).buffer;
const patch = { originalFileBytes: bytes, originalFile: new Blob([bytes]), originalFileName: 'source.fit', originalFileType: 'application/octet-stream', garminActivityId: 42 };
const source = { fullSummary: { name: 'Ride', profileSnapshot: { key: 'receipt' } }, fullData: [{ power: 200 }], garminActivityId: 42, unrelated: 'preserve' };

test('original file cache merges only raw-file fields and preserves current telemetry and unknown metadata', () => {
  const actual = planOriginalFileBackfill(source, structuredClone(source), patch);
  assert.deepEqual(actual, { ...source, ...patch });
  assert.equal(actual.fullSummary, source.fullSummary);
  assert.equal(actual.fullData, source.fullData);
  assert.equal(source.originalFileBytes, undefined);
});
test('deleted or unobserved source cannot be recreated by original file cache', () => {
  assert.equal(planOriginalFileBackfill(null, source, patch), null);
  assert.equal(planOriginalFileBackfill(source, null, patch), null);
});
test('replacement telemetry, receipt, Garmin identity or original name rejects obsolete download', () => {
  for (const changed of [
    { ...source, fullData: [{ power: 300 }] },
    { ...source, fullSummary: { ...source.fullSummary, profileSnapshot: { key: 'changed' } } },
    { ...source, garminActivityId: 43 },
    { ...source, originalFileName: 'changed.fit' },
  ]) assert.equal(planOriginalFileBackfill(changed, source, patch), null);
});
test('existing original bytes and malformed downloads cannot be overwritten or cached', () => {
  for (const original of [bytes, new Uint8Array(bytes), new Blob([bytes])]) {
    assert.equal(planOriginalFileBackfill({ ...source, originalFile: original }, source, patch), null);
  }
  assert.equal(planOriginalFileBackfill(source, source, { ...patch, garminActivityId: 43 }), null);
  assert.equal(planOriginalFileBackfill(source, source, { ...patch, originalFileBytes: new ArrayBuffer(0) }), null);
  assert.equal(planOriginalFileBackfill(source, source, { ...patch, originalFile: new Blob([]) }), null);
});
