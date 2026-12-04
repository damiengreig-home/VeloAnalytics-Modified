import test from 'node:test';
import assert from 'node:assert/strict';
import { presetPeriod, validPeriod, inPerformancePeriod, performancePopulation, performanceBestCurve, performanceBuckets } from '../src/lib/performanceScope.ts';

const ride = (id, date, overrides = {}) => ({ id, name: id, date: '2000-01-01', sportCategory: 'cycling', duration: 3600, bikeScore: 50, distance: 10000, work: 100, profileStartEvidence: date ? { basis: 'manual', localDate: date } : { basis: 'unknown' }, powerCurve: [{ duration: 1, power: 300, label: '1s' }], ...overrides });

test('inclusive calendar dates and leap-month presets', () => {
  assert.equal(validPeriod('2024-02-29', '2024-02-29'), true);
  assert.equal(validPeriod('2025-02-29', '2025-03-01'), false);
  assert.equal(validPeriod('2025-03-02', '2025-03-01'), false);
  assert.deepEqual(presetPeriod('6weeks', '2026-12-04'), { start: '2026-10-24', end: '2026-12-04' });
  assert.equal(inPerformancePeriod('2024-02-29', { start: '2024-02-29', end: '2024-02-29' }), true);
});

test('cycling scope excludes unknown dates and non-cycling, keeps predecessors', () => {
  const population = performancePopulation([ride('before','2026-01-01'), ride('start','2026-02-01'), ride('end','2026-02-28'), ride('after','2026-03-01'), ride('unknown', null), ride('run','2026-02-02',{ sportCategory: 'running' })], null, { start:'2026-02-01',end:'2026-02-28' });
  assert.deepEqual(population.scoped.map(row => row.activity.id), ['start','end']);
  assert.deepEqual(population.predecessors.map(row => row.activity.id), ['before','start','end']);
  assert.equal(population.unknownDates, 1);
});

test('period best excludes stale and out-of-range activities; buckets use scoped rows', () => {
  const period = { start: '2026-01-31', end: '2026-02-02' };
  const { scoped } = performancePopulation([ride('out','2026-01-30',{ bikeScore: 1000 }), ride('a','2026-01-31'), ride('b','2026-02-02',{ bikeScore: 70, powerCurve:[{ duration:1,power:500,label:'1s'}] })], null, period);
  assert.equal(performanceBestCurve(scoped, new Set(['b']))[0].power, 300);
  assert.deepEqual(performanceBuckets(scoped, period, 'monthly', '2026-12-04').map(({label,bikeScore,distance})=>({label,bikeScore,distance})), [{label:'2026-01',bikeScore:50,distance:10000},{label:'2026-02',bikeScore:70,distance:10000}]);
  assert.equal(performanceBuckets([], period, 'weekly','2026-12-04').length,0);
});

test('source-local date precedence, fallback timezone and all-time coverage', () => {
  const rows = [
    ride('local','2026-02-02',{ profileStartEvidence:{ basis:'fit_session', instant:'2026-02-01T17:00:00Z', localDate:'2026-02-02' } }),
    ride('utc',null,{ profileStartEvidence:{ basis:'fit_session', instant:'2026-02-01T17:00:00Z' } }),
    ride('unknown',null),
  ];
  const withZone = performancePopulation(rows, 'Australia/Perth', null);
  assert.deepEqual(withZone.dated.map(row=>row.date), ['2026-02-02','2026-02-02']);
  assert.equal(withZone.unknownDates, 1);
  const noZone = performancePopulation(rows, null, null);
  assert.equal(noZone.scoped.length, 1);
  assert.equal(noZone.unknownDates, 2);
});
