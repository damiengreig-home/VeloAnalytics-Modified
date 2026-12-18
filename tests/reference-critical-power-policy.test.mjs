import test from 'node:test';
import assert from 'node:assert/strict';
import { assessReferenceCP, legacyCPIntervals } from '../src/lib/referenceCriticalPowerPolicy.ts';

const fallback = (value, provenance = 'configured_baseline') => ({ value, provenance });
const record = (kind, id, from, to, value, version = 1) => ({ kind, id, from, to, value, version, revision: 1, provenance: 'configured' });
const profile = (records = [], fallbacks = {}) => ({ records, fallbacks });

test('configured reference wins without modifying original legacy override', () => {
  assert.deepEqual(assessReferenceCP(fallback(180), fallback(200)), {
    referenceWatts: 180, manualOverrideWatts: 200, status: 'conflict', compatibility: null,
  });
  assert.equal(assessReferenceCP(fallback(180), fallback(180)).status, 'equivalent');
});
test('default or estimated reference does not become configured manual CP', () => {
  for (const reference of [undefined, fallback(250, 'default'), fallback(250, 'estimated')]) {
    assert.equal(assessReferenceCP(reference, fallback(200)).status, 'missing_reference');
    assert.equal(assessReferenceCP(reference, fallback(200)).referenceWatts, null);
  }
});
test('legacy reference conversion is applied only to legacy reference 125', () => {
  assert.deepEqual(assessReferenceCP(fallback(125, 'legacy'), fallback(250)), {
    referenceWatts: 250, manualOverrideWatts: 250, status: 'equivalent', compatibility: 'legacy_cp_125_to_250',
  });
  assert.equal(assessReferenceCP(fallback(125), fallback(125)).referenceWatts, 125);
  assert.equal(assessReferenceCP(fallback(250), fallback(125, 'legacy')).manualOverrideWatts, 125);
});
test('unknown date and pre-history use only undated evidence; same-day empty records do not resolve', () => {
  const source = profile([
    record('cp', 'c1', '2025-01-01', '2025-01-01', 180),
    record('cp', 'c2', '2025-01-01', '2025-06-01', 190, 2),
    record('cp', 'c3', '2025-06-01', null, 200, 3),
    record('manualCP', 'm1', '2025-03-01', null, 200),
  ], { cp: fallback(170), manualCP: fallback(180) });
  const result = legacyCPIntervals(source);
  assert.deepEqual(result.map(({ from, to, referenceWatts, manualOverrideWatts, status }) => [from, to, referenceWatts, manualOverrideWatts, status]), [
    [null, '2025-01-01', 170, 180, 'conflict'],
    ['2025-01-01', '2025-03-01', 190, 180, 'conflict'],
    ['2025-03-01', '2025-06-01', 190, 200, 'conflict'],
    ['2025-06-01', null, 200, 200, 'equivalent'],
  ]);
  assert.equal(result[0].from, null);
});
test('no override is distinguished from conflicting or unresolved migration', () => {
  assert.equal(assessReferenceCP(fallback(180), undefined).status, 'no_override');
  assert.equal(assessReferenceCP(undefined, undefined).status, 'no_override');
});
test('future-only CP starts do not contaminate undated or preceding fallback', () => {
  const source = profile([record('cp', 'future', '2030-01-01', null, 220)], { manualCP: fallback(200) });
  assert.deepEqual(legacyCPIntervals(source).map(({from, to, status}) => [from, to, status]), [
    [null, '2030-01-01', 'missing_reference'], ['2030-01-01', null, 'conflict'],
  ]);
});
