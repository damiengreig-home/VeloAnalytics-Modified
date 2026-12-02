import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyAthleteProfile, validateAthleteProfile, resolveProfileValue, resolveActivityProfileDate,
  putProfileRecord, profileInputKey, bodyMassToKg, isProfileDate,
} from '../src/lib/athleteProfile.ts';

const cp = (id, from, to, value, revision = 1) => ({
  id, kind: 'cp', from, to, value, revision, provenance: 'configured',
});
const profile = (records, fallbacks = {}) =>
  validateAthleteProfile({ ...emptyAthleteProfile(), records, fallbacks });

test('half-open intervals resolve deterministically across boundary, gap and open end', () => {
  const p = profile([cp('b', '2025-07-01', null, 245), cp('a', '2025-01-01', '2025-06-01', 220)]);
  assert.equal(resolveProfileValue(p, 'cp', '2025-05-31').value, 220);
  assert.equal(resolveProfileValue(p, 'cp', '2025-06-01').provenance, 'unknown');
  assert.equal(resolveProfileValue(p, 'cp', '2025-07-01').value, 245);
  assert.equal(resolveProfileValue(p, 'cp', '2026-01-01').recordId, 'b');
  assert.deepEqual(p.records.map(r => r.id), ['a', 'b']);
});

test('legacy and default values are explicit fallbacks, not dated history', () => {
  const p = profile([cp('a', '2025-01-01', null, 220)], {
    cp: { value: 250, provenance: 'legacy' },
    maxHR: { value: 190, provenance: 'default' },
  });
  assert.deepEqual(resolveProfileValue(p, 'cp', '2024-12-31'), { value: 250, provenance: 'legacy' });
  assert.equal(resolveProfileValue(p, 'cp', '2025-01-01').provenance, 'configured');
  assert.equal(resolveProfileValue(p, 'maxHR', '2024-12-31').provenance, 'default');
  assert.equal(resolveProfileValue(p, 'cp', null).provenance, 'unknown');
  assert.equal(resolveProfileValue(p, 'manualWPrime', '2024-12-31').value, null);
});

test('invalid dates, values, duplicate IDs, overlaps and schemas fail closed', () => {
  for (const date of ['2025-02-29', '2025-04-31', '2025-1-01', '0000-01-01']) {
    assert.equal(isProfileDate(date), false);
  }
  assert.equal(isProfileDate('2024-02-29'), true);
  assert.throws(() => profile([cp('a', '2025-01-01', null, 0)]));
  assert.throws(() => profile([cp('a', '2025-01-01', null, Infinity)]));
  assert.throws(() => profile([cp('a', '2025-01-01', '2025-01-01', 220)]));
  assert.throws(() => profile([cp('a', '2025-01-01', null, 220), cp('b', '2025-02-01', null, 245)]));
  assert.throws(() => profile([cp('a', '2025-01-01', '2025-02-01', 220), cp('a', '2025-02-01', null, 245)]));
  assert.throws(() => validateAthleteProfile({ ...emptyAthleteProfile(), schemaVersion: 99 }));
  assert.throws(() => profile([{ ...cp('a', '2025-01-01', null, 220), provenance: 'estimated' }]));
  assert.throws(() => profile([], { cp: { value: 220, provenance: 'configured' } }));
});

test('date resolution uses attributable source or explicit fallback timezone', () => {
  const start = '2025-06-30T16:30:00Z';
  assert.deepEqual(resolveActivityProfileDate(start, { timeZone: 'Australia/Perth' }),
    { date: '2025-07-01', provenance: 'source_timezone', timeZone: 'Australia/Perth' });
  assert.equal(resolveActivityProfileDate(start, { fallbackTimeZone: 'UTC' }).date, '2025-06-30');
  assert.equal(resolveActivityProfileDate(start, { localDate: '2025-06-29', timeZone: 'UTC' }).date, '2025-06-29');
  assert.equal(resolveActivityProfileDate(start, {}).date, null);
  assert.equal(resolveActivityProfileDate('2025-06-30T16:30:00', { fallbackTimeZone: 'UTC' }).date, null);
  assert.equal(resolveActivityProfileDate(start, { timeZone: 'invalid', fallbackTimeZone: 'UTC' }).date, null);
});

test('record edits are validated and unrelated future inputs do not invalidate earlier calculations', () => {
  const original = profile([cp('a', '2025-01-01', '2025-07-01', 220)]);
  const next = putProfileRecord(original, cp('b', '2025-07-01', null, 245));
  assert.equal(profileInputKey(original, '2025-06-01', ['cp']), profileInputKey(next, '2025-06-01', ['cp']));
  assert.notEqual(profileInputKey(original, '2025-07-01', ['cp']), profileInputKey(next, '2025-07-01', ['cp']));
  assert.throws(() => putProfileRecord(next, cp('b', '2025-07-01', null, 250)));
  const corrected = putProfileRecord(next, cp('b', '2025-07-01', null, 250, 2));
  assert.equal(resolveProfileValue(corrected, 'cp', '2025-07-01').revision, 2);
  assert.equal(resolveProfileValue(next, 'cp', '2025-07-01').value, 245);
});

test('zone definitions retain units and are isolated from input and output mutation', () => {
  const value = [{ name: 'Z1', percentMin: 0, percentMax: 100, color: '#94a3b8' }];
  const p = profile([{ id: 'zones', kind: 'hrZoneDefinitions', from: '2025-01-01', to: null, value, revision: 1, provenance: 'configured' }]);
  value[0].percentMax = 99;
  const resolved = resolveProfileValue(p, 'hrZoneDefinitions', '2025-01-01');
  assert.equal(resolved.value[0].percentMax, 100);
  resolved.value[0].percentMax = 80;
  assert.equal(resolveProfileValue(p, 'hrZoneDefinitions', '2025-01-01').value[0].percentMax, 100);
  assert.equal(bodyMassToKg(100, 'lbs'), 45.359237);
  assert.throws(() => bodyMassToKg(-1, 'kg'));
});

test('validated profile round trips with unchanged effective inputs', () => {
  const p = profile([cp('a', '2025-01-01', null, 220)]);
  const restored = validateAthleteProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(restored, p);
  assert.equal(profileInputKey(restored, '2025-01-01', ['cp', 'maxHR']), profileInputKey(p, '2025-01-01', ['maxHR', 'cp']));
});
