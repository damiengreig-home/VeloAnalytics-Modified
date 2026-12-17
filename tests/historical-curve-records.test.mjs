import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticalFingerprint, materialiseActivityCurve, CURVE_METHOD_VERSION } from '../src/lib/historicalCurveRecords.ts';
import { recordCurves } from '../src/lib/historicalMetricCurves.ts';
import { initialHistoricalState, HISTORICAL_STATE_ID, HISTORICAL_DB_VERSION } from '../src/services/historicalCurveSchema.ts';

const summary = { source: 'fit', powerProcessing: { origin: 'source' } };
const point = (second, fields = {}) => ({ timestamp: new Date(second * 1000), power: 200, speed: 30, heartRate: 140, cadence: 80, ...fields });
const samples = [point(0), point(1, { power: 0, speed: 0, heartRate: 0, cadence: 0 }), point(2), point(10), point(15)];
const identity = { id: 'a', date: '2026-01-01', sourceRevision: 'revision-1' };

test('fingerprint tracks relevant observations and qualification rather than display metadata', async () => {
  const original = await analyticalFingerprint(summary, samples);
  assert.match(original, /^sha256:[a-f0-9]{64}$/);
  assert.equal(await analyticalFingerprint({ ...summary, name: 'Renamed', duration: 999 }, samples.map(p => ({ ...p, altitude: 50 }))), original);
  assert.equal(await analyticalFingerprint(summary, samples.map(p => ({ ...p, timestamp: p.timestamp.toISOString() }))), original);
  assert.notEqual(await analyticalFingerprint(summary, samples.map((p, i) => i === 1 ? { ...p, power: null } : p)), original);
  assert.notEqual(await analyticalFingerprint(summary, samples.map((p, i) => i === 1 ? { ...p, timestamp: new Date(1500) } : p)), original);
  assert.notEqual(await analyticalFingerprint({ ...summary, source: 'manual' }, samples), original);
  assert.notEqual(await analyticalFingerprint({ ...summary, powerProcessing: { origin: 'none' } }, samples), original);
});

test('versioned derivative matches the existing engine and reports measured coverage without bridging gaps', async () => {
  const result = await materialiseActivityCurve(identity, summary, samples);
  assert.ok(result);
  assert.equal(result.id, identity.id);
  assert.equal(result.sourceRevision, identity.sourceRevision);
  assert.equal(result.date, identity.date);
  assert.equal(result.methodVersion, CURVE_METHOD_VERSION);
  assert.equal(result.analyticalIdentity, await analyticalFingerprint(summary, samples));
  assert.deepEqual(result.curves, recordCurves(summary, samples));
  assert.equal(result.coverage.elapsedSeconds, 15);
  assert.equal(result.coverage.coveredSeconds.power, 7);
  assert.equal(result.coverage.coveredSeconds.heartRate, 6);
  assert.equal(result.coverage.coveredSeconds.cadence, 7);
  assert.equal(result.curves.power.find(p => p.duration === 10).value, null);
  assert.equal(result.intervalOffsets, null);
});

test('manual and unusable telemetry do not become historical contributors', async () => {
  assert.equal(await materialiseActivityCurve(identity, { ...summary, source: 'manual' }, samples), null);
  assert.equal(await materialiseActivityCurve(identity, summary, [point(0)]), null);
  assert.equal(await materialiseActivityCurve(identity, summary, [point(0), point(10)]), null);
});

test('date and source revision changes are separate from the numerical fingerprint', async () => {
  const first = await materialiseActivityCurve(identity, summary, samples);
  const second = await materialiseActivityCurve({ ...identity, date: '2026-01-02', sourceRevision: 'revision-2' }, summary, samples);
  assert.equal(first.analyticalIdentity, second.analyticalIdentity);
  assert.deepEqual(first.curves, second.curves);
  assert.notEqual(first.date, second.date);
  assert.notEqual(first.sourceRevision, second.sourceRevision);
});

test('initial schema state cannot advertise qualified historical results', () => {
  assert.equal(HISTORICAL_DB_VERSION, 2);
  assert.deepEqual(initialHistoricalState(), { id: HISTORICAL_STATE_ID, methodVersion: CURVE_METHOD_VERSION, sourceEpoch: 0, catalogueIdentity: null, published: null, status: 'pending' });
});
