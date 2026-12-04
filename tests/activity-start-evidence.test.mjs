import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fitActivityStart, csvActivityStart, garminActivityStart, manualActivityStart, resolveEvidenceDate,
} from '../src/lib/activityStartEvidence.ts';

test('native FIT session wins over record timestamps and does not invent a timezone', () => {
  const native = new Date('2025-06-30T16:30:00Z');
  const evidence = fitActivityStart(native, new Date('2025-06-30T16:31:00Z'));
  assert.deepEqual(evidence, { basis: 'fit_session', instant: native.toISOString() });
  assert.equal(resolveEvidenceDate(evidence, null).date, null);
  assert.equal(resolveEvidenceDate(evidence, 'Australia/Perth').date, '2025-07-01');
  assert.equal(fitActivityStart(undefined, native).basis, 'fit_first_record');
  assert.equal(fitActivityStart(new Date(NaN), undefined).basis, 'unknown');
  assert.equal(fitActivityStart(undefined, '2025-07-01T00:30:00').basis, 'unknown');
});

test('explicit non-zero source offset determines local date independently of browser timezone', () => {
  const e = csvActivityStart('2025-07-01T00:30:00+08:00');
  assert.equal(e.localDate, '2025-07-01');
  assert.equal(e.instant, '2025-06-30T16:30:00.000Z');
  assert.deepEqual(resolveEvidenceDate(e, 'UTC'), { date: '2025-07-01', provenance: 'source_date' });
  assert.equal(resolveEvidenceDate(csvActivityStart('2025-06-30T16:30:00Z'), null).date, null);
});

test('elapsed, ambiguous numeric, missing and corrupt timestamps cannot become historical dates', () => {
  for (const raw of [undefined, '', '00:30:00', '60', '1700000000', '2025-07-01 00:30:00',
    '2025-02-29T12:00:00Z', '2025-04-31T12:00:00Z', '2025-07-01T24:00:00Z',
    '2025-07-01T12:00:00+15:00']) {
    const e = csvActivityStart(raw);
    assert.equal(e.basis, 'unknown', String(raw));
    assert.equal(resolveEvidenceDate(e, 'Australia/Perth').date, null);
  }
  assert.equal(resolveEvidenceDate(undefined, 'Australia/Perth').date, null);
});

test('identified FitCSVTool native epoch is treated as an instant, not local date', () => {
  const epoch = 1000000000;
  const e = csvActivityStart(String(epoch), true);
  assert.equal(e.instant, new Date((epoch + 631065600) * 1000).toISOString());
  assert.equal(e.localDate, undefined);
  assert.equal(csvActivityStart('4294967295', true).basis, 'unknown');
});

test('Garmin named local dates and manually entered dates have attributable provenance', () => {
  const e = garminActivityStart('2025-07-01 00:30:00', '2025-06-30 16:30:00');
  assert.deepEqual(e, {
    basis: 'garmin', instant: '2025-06-30T16:30:00.000Z', localDate: '2025-07-01',
  });
  assert.equal(resolveEvidenceDate(e, 'UTC').date, '2025-07-01');
  assert.equal(garminActivityStart('2025-07-02 00:30:00', '2025-06-30 16:30:00').localDate, undefined);
  assert.equal(resolveEvidenceDate(manualActivityStart('2024-02-29'), null).date, '2024-02-29');
  assert.equal(manualActivityStart('2025-02-29').basis, 'unknown');
});


test('malformed or unrecognised archive evidence cannot supply an effective date', () => {
  for (const value of [
    { basis: 'import_time', localDate: '2025-07-01' },
    { basis: 'manual', localDate: '2025-02-29' },
    { basis: 'fit_session', instant: '2025-07-01T00:30:00', localDate: '2025-07-01' },
  ]) assert.equal(resolveEvidenceDate(value, 'Australia/Perth').date, null);
  assert.equal(garminActivityStart(undefined, '2025-07-01T00:30:00+08:00').basis, 'unknown');
});


test('native FIT numeric date_time uses FIT epoch, never import time', () => {
  const raw = 1000000000;
  const e = fitActivityStart(raw, undefined);
  assert.equal(e.instant, new Date((raw + 631065600) * 1000).toISOString());
  assert.equal(fitActivityStart(0xffffffff, undefined).basis, 'unknown');
  assert.equal(fitActivityStart(1.5, undefined).basis, 'unknown');
  assert.equal(fitActivityStart(0x0fffffff, undefined).basis, 'unknown');
  assert.equal(csvActivityStart('3600', true).basis, 'unknown');
  assert.equal(resolveEvidenceDate(e, null).date, null);
});
