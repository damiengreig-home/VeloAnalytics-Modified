import test from 'node:test';
import assert from 'node:assert/strict';
import { CURVE_METRICS, CURVE_DURATIONS } from '../src/lib/activityAnalytics.ts';
import { aggregateHistoricalBest, buildHistoricalChangePoints, lookupHistoricalChangePoint } from '../src/lib/historicalCurveIndex.ts';

const row = (id, date, values) => ({ id, date, curves: Object.fromEntries(CURVE_METRICS.map(metric => [metric, CURVE_DURATIONS.map(duration => ({ duration, value: duration === 1 ? values[metric] ?? null : null }))])) });
const point = (best, metric = 'power', duration = 1) => best[metric].find(p => p.duration === duration);
const winner = (value, activityId, activityDate, duration = 1) => ({ duration, value, activityId, activityDate });
const missing = winner(null, null, null);

test('period maxima retain independent contributors and distinguish zero from missing', () => {
  const rows = [row('a', '2026-01-01', { power: 300, speed: 20, cadence: 0 }), row('b', '2026-01-02', { power: 200, speed: 30 }), row('c', '2026-01-03', { power: 900, speed: 99 })];
  const best = aggregateHistoricalBest(rows, { start: '2026-01-01', end: '2026-01-02' });
  assert.deepEqual(point(best), winner(300, 'a', '2026-01-01'));
  assert.deepEqual(point(best, 'speed'), winner(30, 'b', '2026-01-02'));
  assert.deepEqual(point(best, 'cadence'), winner(0, 'a', '2026-01-01'));
  assert.deepEqual(point(best, 'heartRate'), missing);
  assert.deepEqual(point(best, 'power', 2), winner(null, null, null, 2));
});

test('ties prefer earliest date and then ascending activity ID regardless of input order', () => {
  const rows = [row('z', '2026-01-01', { power: 300 }), row('a', '2026-01-02', { power: 300 }), row('b', '2026-01-01', { power: 300 })];
  for (const order of [rows, [...rows].reverse()]) assert.deepEqual(point(aggregateHistoricalBest(order)), winner(300, 'b', '2026-01-01'));
});

test('as-of lookup includes same-day rides and expires a rolling winner without another ride', () => {
  const rows = [row('a', '2026-01-01', { power: 300 }), row('b', '2026-02-01', { power: 250 }), row('c', '2026-02-01', { power: 275 }), row('future', '2026-04-02', { power: 400 })];
  const changes = buildHistoricalChangePoints(rows);
  assert.equal(lookupHistoricalChangePoint(changes, '2025-12-31'), null);
  assert.deepEqual(point(lookupHistoricalChangePoint(changes, '2026-03-31').rolling90DayBest), winner(300, 'a', '2026-01-01'));
  const expired = lookupHistoricalChangePoint(changes, '2026-04-01');
  assert.deepEqual(point(expired.allTimeBest), winner(300, 'a', '2026-01-01'));
  assert.deepEqual(point(expired.rolling90DayBest), winner(275, 'c', '2026-02-01'));
  assert.deepEqual(point(lookupHistoricalChangePoint(changes, '2026-07-02').rolling90DayBest), missing);
});

test('change points agree with an independent date-and-value oracle across arbitrary dates', () => {
  const day = offset => new Date(Date.UTC(2024, 0, 1 + offset)).toISOString().slice(0, 10);
  const rows = Array.from({ length: 170 }, (_, i) => row(String(i).padStart(3, '0'), day(i * 3), { power: i % 9 === 0 ? null : i % 17, speed: i % 5 }));
  const index = buildHistoricalChangePoints([...rows].reverse());
  for (let offset = 0; offset < 610; offset += 7) {
    const date = day(offset);
    const actual = lookupHistoricalChangePoint(index, date);
    for (const [key, start] of [['allTimeBest', '0001-01-01'], ['rolling90DayBest', day(offset - 89)]]) {
      for (const metric of ['power', 'speed']) {
        const eligible = rows.filter(r => r.date >= start && r.date <= date).map(r => ({ ...r, value: r.curves[metric][0].value })).filter(r => r.value !== null);
        eligible.sort((a, b) => b.value - a.value || a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
        const best = eligible[0];
        assert.deepEqual(point(actual[key], metric), best ? winner(best.value, best.id, best.date) : missing, `${key} ${date} ${metric}`);
      }
    }
  }
});
