import test from 'node:test';
import assert from 'node:assert/strict';
import FitParser from 'fit-file-parser';
import { build } from 'esbuild';

const compiled = await build({
  entryPoints: ['src/lib/fitParserUtils.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { normalizeFitData, parsePco } = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].contents).toString('base64')
);

import { syntheticDynamicsFit } from './browser/synthetic-dynamics-fit.mjs';

const stamp = 1150000000;
const timestamp = seconds => new Date((stamp + 631065600 + seconds) * 1000);

test('native FIT PCO and position decode with independent provenance and temporal scope', async () => {
  const raw = syntheticDynamicsFit();
  const decoded = await new FitParser({ force: true }).parseAsync(raw);
  assert.equal(decoded.records[0].left_pco, 0);
  assert.equal(decoded.records[0].right_pco, -8);
  assert.equal(decoded.records[1].left_pco, undefined);
  assert.deepEqual(decoded.events.map(e => e.data), [0, 2, 3, 1, 9, 0]);
  const { points } = normalizeFitData(decoded, raw);
  assert.deepEqual(points.map(p => p.leftPco), [0, 0, 0, undefined, undefined, undefined]);
  assert.deepEqual(points.map(p => p.rightPco), [-8, 0, 0, 0, undefined, undefined]);
  assert.deepEqual(points.map(p => p.leftPcoEvidence), ['measured', 'carried-forward', 'carried-forward', undefined, undefined, undefined]);
  assert.deepEqual(points.map(p => p.riderPosition), [undefined, 'transition', 'transition', 'standing', undefined, undefined]);
});

test('only valid signed native PCO readings qualify and balance cannot renew them', () => {
  for (const invalid of [' ', '0x10', 'bad', null, 127, -129, 1.5, Infinity]) {
    assert.equal(parsePco(invalid), undefined);
  }
  assert.equal(parsePco('0'), 0);
  assert.equal(parsePco('0.0'), 0);
  const { points } = normalizeFitData({
    records: [0, 2, 4].map((s, i) => ({
      timestamp: timestamp(s), cadence: 90, left_right_balance: 50,
      ...(i === 0 ? { left_pco: 0 } : {}),
    })),
  });
  assert.deepEqual(points.map(p => p.leftPco), [0, 0, undefined]);
});



import { positionCoverage, peakDynamicsWindow, qualifiedDynamicsPoint } from '../src/lib/cyclingDynamicsEvidence.ts';
import { planLegacyConfigRestore } from '../src/lib/configurationRestore.ts';
const { dynamicsVisibilityOptions, dynamicsVisibilityKeys, showDynamicsMetric } = await import('../src/lib/cyclingDynamicsPreferences.ts');

test('elapsed position coverage clips timer pauses, weights recorded power and omits the terminal interval', () => {
  const timed = (s, data) => ({ timestamp: timestamp(s), ...data });
  const records = [
    timed(0, { power: 100, cadence: 90 }),
    timed(1.5, { cadence: 90 }),
    timed(3, { power: 0, cadence: 90 }),
    timed(4, { power: 200, cadence: 90 }),
    timed(5.5, { power: 300, cadence: 90 }),
    timed(8.5, { power: 1000, cadence: 90 }),
    timed(9.5, { power: 500, cadence: 90 }),
  ];
  const events = [
    timed(0, { event: 'timer', event_type: 'start' }),
    timed(1, { event: 'rider_position_change', data: 0 }),
    timed(3.5, { event: 'rider_position_change', data: 2 }),
    timed(4, { event: 'rider_position_change', data: 1 }),
    timed(5, { event: 'timer', event_type: 'stop_all' }),
    timed(5.5, { event: 'timer', event_type: 'start' }),
    timed(8.5, { event: 'rider_position_change', data: 1 }),
  ];
  const { points } = normalizeFitData({ records, events });
  assert.deepEqual(positionCoverage(points), {
    seatedSeconds: 2.5,
    standingSeconds: 2,
    transitionSeconds: 0.5,
    unknownPositionSeconds: 1,
    unqualifiedPositionSeconds: 3,
    seatedAvgPower: 50,
    standingAvgPower: 600,
  });
  assert.equal(positionCoverage(points, timestamp(3).getTime()).seatedSeconds, 2);
  assert.equal(positionCoverage(points, Infinity, false).standingAvgPower, undefined);
  assert.equal(peakDynamicsWindow(points, 2), null);
  assert.equal(peakDynamicsWindow(points, 1).avgPower, 1000);
});

test('duplicate, backward, malformed and conflicting position evidence cannot fill gaps', () => {
  const event = (s, data) => ({ timestamp: timestamp(s), event: 'rider_position_change', data });
  const records = [
    { timestamp: timestamp(0), rider_position: 0, cadence: 90, left_pco: 2, right_pco: 0 },
    { timestamp: timestamp(1), rider_position: 1, cadence: 90 },
    { timestamp: timestamp(1), cadence: 90 },
    { timestamp: timestamp(0.5), cadence: 90 },
    { timestamp: 'malformed', cadence: 90 },
    { timestamp: timestamp(2), cadence: 90 },
    { timestamp: timestamp(3), cadence: 90 },
  ];
  const events = [{ timestamp: timestamp(0), event: 'timer', event_type: 'start' }, event(1, 0), event(3, 0), event(3, 1)];
  const { points } = normalizeFitData({ records, events, field_descriptions: [{ field_name: 'left_pco' }] });
  assert.ok(points.every(p => p.leftPco === undefined));
  assert.equal(points[0].rightPco, 0);
  assert.ok(points.slice(1).every(p => p.riderPosition === undefined));
  assert.equal(points.filter(p => p.rightPco === 0).length, 2);
  assert.equal(points.filter(p => p.rightPcoEvidence === 'carried-forward').length, 1);
  assert.equal(positionCoverage(points).seatedSeconds, 1);
  assert.equal(positionCoverage(points).unqualifiedPositionSeconds, 1);
});

test('older cached observations are withheld without mutating original saved points', () => {
  const legacy = { timestamp: timestamp(0), leftPco: 0, riderPosition: 'seated', leftRightBalance: 51 };
  assert.deepEqual(qualifiedDynamicsPoint(legacy), { ...legacy, leftPco: undefined, rightPco: undefined, riderPosition: undefined });
  assert.equal(legacy.leftPco, 0);
  assert.equal(legacy.riderPosition, 'seated');
  const fresh = { ...legacy, leftPcoEvidence: 'measured', riderPositionEvidence: 'measured' };
  assert.equal(qualifiedDynamicsPoint(fresh), fresh);
});

test('visibility choices are independent for all nine pairs and four availability states', () => {
  const expected = { auto: [false, true], show: [true, true], hide: [false, false] };
  for (const pco of dynamicsVisibilityOptions) for (const position of dynamicsVisibilityOptions) {
    for (const hasPco of [false, true]) for (const hasPosition of [false, true]) {
      assert.equal(showDynamicsMetric(pco, hasPco), expected[pco][Number(hasPco)]);
      assert.equal(showDynamicsMetric(position, hasPosition), expected[position][Number(hasPosition)]);
    }
  }
});

test('config restore validates both optional preferences and preserves omitted settings', () => {
  const zones = [{ name: 'Zone', percentMin: 0, percentMax: 999, color: '#94a3b8' }];
  const defaults = { cp: 250, maxHR: 190, cpMode: 'estimated', restingHR: 55, thresholdRunPaceSecPerKm: 270,
    criticalSwimSpeedSecPer100m: 110, powerZoneDefinitions: zones, hrZoneDefinitions: zones };
  const restore = input => planLegacyConfigRestore({ schemaVersion: 1, ...input }, defaults, {}, '', value => value, {}, true);
  assert.deepEqual(restore({ pcoVisibility: 'hide', riderPositionVisibility: 'show' }), [
    [dynamicsVisibilityKeys.pcoVisibility, 'hide'],
    [dynamicsVisibilityKeys.riderPositionVisibility, 'show'],
  ]);
  assert.deepEqual(restore({}), []);
  assert.throws(() => restore({ pcoVisibility: 0 }), /Invalid configuration field: pcoVisibility/);
  assert.throws(() => restore({ riderPositionVisibility: 'maybe' }), /Invalid configuration field: riderPositionVisibility/);
});

test('irregular peak windows consider an end-aligned boundary and clip fractional coverage', () => {
  const points = [0, 1.4, 2.4, 4].map((seconds, i) => ({ timestamp: timestamp(seconds), power: [0, 20, 200][i] }));
  const peak = peakDynamicsWindow(points, 2);
  assert.equal(peak.startTime, timestamp(2).getTime());
  assert.equal(peak.endTime, timestamp(4).getTime());
  assert.equal(peak.avgPower, 164);
  points[1].riderPositionIntervals = [{ start: timestamp(1.4).getTime(), end: timestamp(2.4).getTime(), position: "seated" }];
  assert.equal(positionCoverage(points, peak.endTime, true, peak.startTime).seatedSeconds, 0.4);
});
