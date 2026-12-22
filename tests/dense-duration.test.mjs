import test from 'node:test';
import assert from 'node:assert/strict';
import { bestDurationCurve, CURVE_DURATIONS, CURVE_METRICS, packCoveredIntervals, qualifiedTimeline } from '../src/lib/activityAnalytics.ts';
import { coveredMeans, denseDurations, DENSE_DURATION_LIMIT } from '../src/lib/coveredDuration.ts';

function oracle(points, metric, width, powerAvailable = true) {
  if (metric === 'power' && !powerAvailable) return [NaN, NaN];
  const runs = [];
  const offsets = points.map(point => +point.timestamp - +points[0].timestamp);
  if (offsets.some((time, i) => !Number.isFinite(time) || time < offsets[i - 1])) return [NaN, NaN];
  let run = [];
  for (let i = 0; i < points.length - 1; i++) {
    const value = points[i][metric];
    const start = offsets[i], end = offsets[i + 1];
    if (end === start || end - start > 5000 || !Number.isFinite(value) || value < 0 || (metric === 'heartRate' && value === 0)) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push({ start, end, value });
  }
  if (run.length) runs.push(run);
  let peak = -Infinity, winner = Infinity;
  for (const run of runs) {
    const candidates = [run[0].start, ...run.map(interval => interval.end)];
    for (const start of candidates.flatMap(boundary => [boundary, boundary - width])) {
      if (start < run[0].start || start + width > run.at(-1).end) continue;
      const total = run.reduce((sum, interval) => sum + interval.value *
        Math.max(0, Math.min(interval.end, start + width) - Math.max(interval.start, start)), 0);
      if (total > peak || (total === peak && start < winner)) {
        peak = total;
        winner = start;
      }
    }
  }
  return Number.isFinite(peak) ? [peak / width, winner] : [NaN, NaN];
}

test('dense and sparse durations agree with direct overlap integration and earliest exact ties', () => {
  let seed = 0x5eeda008;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  for (let fixture = 0; fixture < 128; fixture++) {
    let time = 0;
    const points = Array.from({ length: 16 }, (_, i) => {
      const point = { timestamp: new Date(time), power: next() % 600, speed: next() % 60,
        heartRate: 40 + next() % 150, cadence: next() % 140 };
      if (fixture % 3 === 0 && i === 3) point.power = undefined;
      if (fixture % 3 === 0 && i === 5) point.heartRate = 0;
      if (fixture % 4 === 0 && i === 8) point.speed = -1;
      if (fixture % 5 === 0 && i === 10) point.cadence = Infinity;
      time += fixture % 4 === 0 ? 1000 : i === 2 && fixture % 4 === 1 ? 0 : i === 12 && fixture % 4 === 2 ? 6000 : 250 + next() % 2200;
      return point;
    });
    const timeline = qualifiedTimeline(points);
    for (const metric of CURVE_METRICS) {
      const powerAvailable = fixture % 11 !== 0;
      const input = packCoveredIntervals(timeline, metric, powerAvailable);
      const durations = denseDurations(input);
      const { means, startsMs } = coveredMeans(input, durations);
      for (let i = 0; i < durations.length; i++) {
        const [expected, start] = oracle(points, metric, 1000 * durations[i], powerAvailable);
        assert.ok(Math.abs(means[i] - expected) <= 1e-9 + Math.abs(expected) * 1e-12);
        assert.equal(startsMs[i], start);
      }
      for (const point of bestDurationCurve(timeline, metric, powerAvailable)) {
        const [expected] = oracle(points, metric, 1000 * point.duration, powerAvailable);
        assert.equal(point.value, Number.isNaN(expected) ? null : expected);
      }
    }
  }
});

test('dense coverage respects the cap, earliest ties and prior activity clock rules', () => {
  const withOffsets = offsets => offsets.map(timestamp => ({ timestamp: new Date(timestamp), power: 0 }));
  for (const offsets of [[], [1000], [1000, 0], [0, NaN], [0, 6000]]) {
    assert.deepEqual(denseDurations(packCoveredIntervals(qualifiedTimeline(withOffsets(offsets)), 'power', true)), []);
  }
  const input = packCoveredIntervals(qualifiedTimeline(withOffsets(Array.from({ length: 3602 }, (_, i) => 1000 * i))), 'power', true);
  const durations = denseDurations(input);
  assert.equal(durations.at(-1), DENSE_DURATION_LIMIT);
  assert.deepEqual([...coveredMeans(input, [1, 2, 3600]).startsMs], [0, 0, 0]);
  assert.deepEqual([...coveredMeans(input, CURVE_DURATIONS).means], Array(CURVE_DURATIONS.length).fill(0));
});
