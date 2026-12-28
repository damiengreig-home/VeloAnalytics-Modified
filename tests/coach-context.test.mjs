import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachContext, selectedCoachContext } from '../src/lib/coachContext.ts';

const reference = { date: { date: '2026-12-04', provenance: 'source_date' }, inputs: { cp: { value: 270, provenance: 'configured', recordId: 'private-id' }, manualCP: { value: null, provenance: 'unknown' }, manualWPrime: { value: 20000, provenance: 'default' }, maxHR: { value: 185, provenance: 'configured_baseline' } } };
const activity = { sportCategory: 'cycling', name: 'private-ride', notes: 'private-note', profileSnapshot: reference, duration: 3600, distance: 25000, avgPower: 200, avgHeartRate: 150, avgCadence: 85, bikeScore: 50, stressSource: 'bikeScore', powerProcessing: { origin: 'source' }, powerModel: { applied: { cp: 270, cpSource: 'manual', wPrime: 20000, wPrimeSource: 'default' } }, powerCurve: [{ duration: 60, power: 320, label: 'private-curve-label' }], cyclingDynamics: { hasDynamics: true, avgLeftBalance: 49, avgRightBalance: 51, avgLeftPco: 0, seatedSeconds: 0 } };
const scope = { period: { start: '2026-12-01', end: '2026-12-04' }, population: { scoped: [{ date: '2026-12-04', activity: { id: 'private-id', bikeScore: 50, name: 'private-ride' } }], unknownDates: 0 }, loadBlocked: false, blocked: false, pmcPending: false, pmcFailed: false, volume: [{ duration: 3600, distance: 25000, elevation: 500 }], load: [{ bikeScore: 50 }], summary: { date: '2026-12-04', lts: 40, sts: 50, sb: -10 }, bestCurve: [{ duration: 60, power: 320, label: 'private-curve-label' }] };

test('context is opt-in, projected and qualified; no raw objects or identifiers', () => {
  const available = buildCoachContext(reference, activity, scope, new Set());
  assert.equal(selectedCoachContext(available, []), '');
  const data = JSON.parse(selectedCoachContext(available, ['activity', 'athlete', 'pmc', 'performance', 'dynamics', 'powerCurve']));
  assert.equal(data.activity.averagePower.value, 200);
  assert.equal(data.activity.averagePower.unit, 'W');
  assert.equal(data.athlete.criticalPower.provenance, 'configured');
  assert.equal(data.athlete.manualWPrime, undefined);
  assert.equal(data.activity.appliedWPrime, undefined);
  assert.equal(data.dynamics.left.value, 49);
  assert.equal(data.dynamics.avgLeftPco, undefined);
  assert.doesNotMatch(JSON.stringify(data), /private-id|private-ride|private-note|private-curve-label|seatedSeconds/);
});

test('missing dates, stale load and unavailable context are withheld', () => {
  const available = buildCoachContext(reference, { ...activity, profileSnapshot: undefined }, { ...scope, loadBlocked: true, blocked: true, population: { ...scope.population, unknownDates: 1 } }, new Set(['private-id']));
  assert.equal(available.activity, undefined);
  assert.equal(available.dynamics, undefined);
  assert.equal(available.pmc, undefined);
  assert.equal(available.powerCurve, undefined);
  assert.equal(available.performance.cyclingLoad, undefined);
  assert.equal(selectedCoachContext(available, ['activity','pmc']), '');
});

test('schema-4 Coach context exposes one reference only and attributes applied manual CP to that reference', () => {
  const migrated = { ...reference, schemaVersion: 2, inputs: { ...reference.inputs, manualCP: { value: 999, provenance: 'configured' } } };
  const available = buildCoachContext(migrated, { ...activity, profileSnapshot: migrated }, scope, new Set());
  assert.equal(Object.hasOwn(available.athlete,'manualCriticalPower'),false);
  assert.equal(available.athlete.criticalPower.value,270);
  assert.equal(available.activity.appliedCriticalPower.provenance,'effective_reference_cp');
  assert.doesNotMatch(selectedCoachContext(available,['athlete','activity']),/999|manualCriticalPower/);
});

test('Coach uses complete elapsed zone coverage and withholds legacy or partial totals', () => {
  const zones = [{ name: 'All', percentMin: 0, percentMax: 999, color: '#123456' }];
  const snapshot = { ...reference, inputs: { ...reference.inputs,
    powerZoneDefinitions: { value: zones }, hrZoneDefinitions: { value: zones } } };
  const selected = { ...activity, profileSnapshot: snapshot,
    powerZones: [{ seconds: 601, percentage: 100 }], hrZones: [{ seconds: 601, percentage: 100 }] };
  const points = Array.from({ length: 601 }, (_, i) => ({ timestamp: new Date(i * 1000), power: 200, heartRate: 140 }));
  const context = samples => buildCoachContext(reference, selected, scope, new Set(), samples).activity;
  assert.equal(context().powerZones, undefined);
  assert.equal(context(points).powerZones[0].duration, 600);
  assert.equal(context(points).heartRateZones[0].duration, 600);
  points[1].heartRate = undefined;
  assert.equal(context(points).heartRateZones, undefined);
  assert.equal(context(points).powerZones[0].duration, 600);
});
