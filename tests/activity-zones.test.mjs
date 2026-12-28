import assert from 'node:assert/strict';
import test from 'node:test';
import { qualifiedTimeline } from '../src/lib/activityAnalytics.ts';
import { calculateElapsedZones, zoneDisplayPercentages } from '../src/lib/activityZones.ts';
import { cadenceBands, validateCadenceZones } from '../src/lib/cadenceZones.ts';

const boundaries = [
  { name: 'Steady', minimumRpm: 0, color: '#227744' },
  { name: 'Fast', minimumRpm: 80, color: '#5566aa' },
];
const bands = cadenceBands(validateCadenceZones(boundaries));
const points = (rows) => rows.map(([ms, cadence]) => ({ timestamp: new Date(ms), cadence }));
const analyse = (rows) => {
  const samples = points(rows);
  return calculateElapsedZones(qualifiedTimeline(samples), 'cadence', bands, samples);
};
const durations = (result) => result.buckets.map(bucket => bucket.elapsedMs);

test('601 records contain exactly 600 seconds', () => {
  const result = analyse(Array.from({ length: 601 }, (_, i) => [i * 1000, 80]));
  assert.equal(result.elapsedMs, 600000);
  assert.deepEqual(durations(result), [0, 0, 600000, 0]);
});

test('raw values, exact boundaries, coasting and missing reconcile across irregular and gapped coverage', () => {
  const result = analyse([[0, 0], [250, 79.5], [1250, 80], [2000, undefined], [3000, 95], [9000, 0], [9250, 100]]);
  assert.deepEqual(durations(result), [500, 1000, 750, 7000]);
  assert.deepEqual(result.segments, [
    { startMs: 0, endMs: 250, bucket: 0 },
    { startMs: 250, endMs: 1250, bucket: 1 },
    { startMs: 1250, endMs: 2000, bucket: 2 },
    { startMs: 2000, endMs: 9000, bucket: 3 },
    { startMs: 9000, endMs: 9250, bucket: 0 },
  ]);
});

test('conflicting duplicate observations affect only the following interval', () => {
  const result = analyse([[0, 70], [1000, 99], [1000, 80], [2000, 60], [2000, 60], [3000, 70]]);
  assert.deepEqual(durations(result), [0, 2000, 0, 1000]);
});

test('backward or zero-span clocks cannot supply a denominator', () => {
  assert.equal(analyse([[1000, 70], [0, 90]]), null);
  assert.equal(analyse([[1000, 70], [1000, 90]]), null);
});

test('measured zero power is distinct from withheld power and invalid zero HR', () => {
  const samples = [
    { timestamp: new Date(0), power: 0, heartRate: 0 },
    { timestamp: new Date(1000), power: 0, heartRate: 110 },
    { timestamp: new Date(5000) },
  ];
  const timeline = qualifiedTimeline(samples);
  const fullRange = [{ name: 'All', min: 0, max: Infinity, color: '#227744' }];
  assert.deepEqual(durations(calculateElapsedZones(timeline, 'power', fullRange, samples, true)), [5000, 0]);
  assert.deepEqual(durations(calculateElapsedZones(timeline, 'power', fullRange, samples, false)), [0, 5000]);
  assert.deepEqual(durations(calculateElapsedZones(timeline, 'heartRate', fullRange, samples)), [4000, 1000]);
});

test('display percentages add to 100.0% in stable bucket order', () => {
  assert.deepEqual(zoneDisplayPercentages([1, 1, 1], 3), [33.4, 33.3, 33.3]);
});

test('cadence policy excludes fabricated defaults and validates ordered distinct ranges', () => {
  assert.deepEqual(cadenceBands([]), []);
  assert.deepEqual(bands.map(({ min, max }) => [min, max]), [[0, 0], [0, 80], [80, Infinity]]);
  for (const zones of [
    [{ ...boundaries[0], minimumRpm: 10 }],
    [boundaries[0], { ...boundaries[1], minimumRpm: 0 }],
    [boundaries[0], { ...boundaries[1], name: 'coasting' }],
    [boundaries[0], { ...boundaries[1], color: 'red' }],
  ]) assert.throws(() => validateCadenceZones(zones), /Cadence zones/);
});
