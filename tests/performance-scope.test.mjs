import { performanceOverview } from '../src/lib/performanceScope.ts';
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

test('period totals retain same-day identities and reconcile across grains', () => {
  const period = { start: '2024-02-29', end: '2024-03-01' };
  const history = [
    ride('outside', '2024-02-28'),
    ride('a', period.start, { name: 'Ride', bikeScore: 1.24, totalAscent: 10 }),
    ride('b', period.start, { name: 'Ride', bikeScore: 1.24, totalAscent: 20, work: 0, avgPower: 0 }),
    ride('c', period.end, { bikeScore: 1.24, totalAscent: 5, work: undefined, avgPower: 200 }),
    ride('future', '2024-03-02'), ride('unknown', null), ride('run', period.end, { sportCategory: 'running' }),
  ];
  const { scoped } = performancePopulation(history, null, period);
  const overview = performanceOverview(scoped, new Set(), false);
  assert.deepEqual(overview.rows.map(row => row.id), ['c', 'b', 'a']);
  const expected = { duration: 10800, distance: 30000, elevation: 35, work: 820, bikeScore: 3.72 };
  for (const [metric, total] of Object.entries(expected)) {
    assert.ok(Math.abs(overview.totals[metric] - total) < 1e-10);
  }
  assert.equal(overview.estimatedWork, 1);
  for (const grain of ['daily', 'weekly', 'monthly', 'yearly']) {
    const buckets = performanceBuckets(scoped, period, grain, period.end);
    for (const [metric, total] of Object.entries(expected)) {
      assert.ok(Math.abs(buckets.reduce((sum, bucket) => sum + bucket[metric], 0) - total) < 1e-10);
    }
  }
});

test('missing and stale values remain absent while usable volume survives', () => {
  const rows = performancePopulation([
    ride('a', '2026-01-01', { distance: 0, totalAscent: NaN, work: undefined }),
    ride('b', '2026-01-02', { distance: -1, totalAscent: 5 }),
  ], null, null).scoped;
  const overview = performanceOverview(rows, new Set(['b']), true);
  assert.deepEqual(overview.counts, { duration: 2, distance: 0, elevation: 1, work: 0, bikeScore: 0 });
  assert.equal(overview.totals.duration, 7200);
  assert.equal(overview.totals.elevation, 5);
  assert.equal(overview.totals.work, undefined);
  assert.equal(overview.totals.bikeScore, undefined);
  assert.equal(performanceBuckets(rows, null, 'daily', '2026-01-02')[0].distance, undefined);
});

test('wide custom periods retain both boundary rides without enumerating empty days', () => {
  const period = { start: '1900-01-01', end: '9999-12-31' };
  const rows = performancePopulation([ride('first', period.start), ride('last', period.end)], null, period).scoped;
  assert.deepEqual(performanceBuckets(rows, period, 'daily', period.end).map(b => b.label), [period.start, period.end]);
});

test('catalogue scale uses summaries only, with independent expected values and unique IDs', () => {
  for (const size of [120, 500, 1500]) {
    const history = Array.from({ length: size }, (_, i) => {
      const row = ride(String(i), i % 2 ? '2026-03-08' : '2026-03-09', {
        duration: 60, work: 12, totalAscent: 3, bikeScore: 2, source: 'manual',
      });
      Object.defineProperty(row, 'fullData', { get() { throw new Error('Unexpected telemetry access'); } });
      return row;
    });
    const period = { start: '2026-03-08', end: '2026-03-08' };
    const started = performance.now();
    const { scoped } = performancePopulation([...history, history[1]], 'America/New_York', period);
    const overview = performanceOverview(scoped, new Set(), false);
    const count = size / 2;
    assert.deepEqual(overview.rows.map(r => r.id), Array.from({ length: count }, (_, i) => String(size - 1 - i * 2)));
    assert.deepEqual(overview.totals, { duration: count * 60, distance: count * 10000, elevation: count * 3, work: count * 12, bikeScore: count * 2 });
    for (const grain of ['daily', 'weekly', 'monthly', 'yearly']) {
      const [bucket] = performanceBuckets(scoped, period, grain, period.end);
      assert.equal(bucket.activityCount, count);
      assert.equal(bucket.work, count * 12);
    }
    console.log(size, 'catalogue entries, scope + overview + four grains', (performance.now() - started).toFixed(2), 'ms');
  }
});

test('DST fallback, inclusive presets and manual load coverage use source evidence', () => {
  const history = [
    ride('before', '2026-03-07'),
    ride('indoor', null, { subSport: 'indoor_cycling', profileStartEvidence: { basis: 'fit_session', instant: '2026-03-08T07:01:00Z' } }),
    ride('manual', '2026-03-08', { source: 'manual', stressSource: 'srpe', work: undefined, bikeScore: 12 }),
    ride('missing', '2026-03-08', { bikeScore: 0, work: undefined, avgPower: undefined }),
    ride('later', '2026-03-09'),
  ];
  const period = { start: '2026-03-08', end: '2026-03-08' };
  const { scoped, predecessors } = performancePopulation(history, 'America/New_York', period);
  assert.deepEqual(scoped.map(row => row.activity.id), ['indoor', 'manual', 'missing']);
  assert.equal(predecessors.length, 4);
  const overview = performanceOverview(scoped, new Set(), false);
  assert.equal(overview.estimatedLoad, 1);
  assert.equal(overview.totals.bikeScore, 62);
  assert.equal(overview.counts.bikeScore, 2);
  assert.equal(overview.counts.work, 1);
  for (const preset of ['6weeks', '3months', '6months', '1year']) {
    const range = presetPeriod(preset, period.end);
    assert.equal(performancePopulation(history, 'America/New_York', range).scoped.length, 4);
  }
  assert.equal(performancePopulation(history, null, null).unknownDates, 1);
  assert.equal(performanceOverview([], new Set(), false).totals.duration, undefined);
});
