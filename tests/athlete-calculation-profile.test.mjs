import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyAthleteProfile, putProfileRecord } from '../src/lib/athleteProfile.ts';
import { migrateLegacyAthleteProfile } from '../src/lib/athleteProfileStorage.ts';
import {
  snapshotForActivity, snapshotForReferenceDate, calculationSettings, profileReferenceDate, profileInputsMatch,
} from '../src/lib/athleteCalculationProfile.ts';
const zones = [{ name: 'Z1', percentMin: 0, percentMax: 100, color: '#94a3b8' }];
const defaults = { cp: 250, maxHR: 190, cpMode: 'estimated', restingHR: 55,
  thresholdRunPaceSecPerKm: 270, criticalSwimSpeedSecPer100m: 110,
  powerZoneDefinitions: zones, hrZoneDefinitions: zones };
const cp = (id, from, to, value, revision = 1) => ({ id, kind: 'cp', from, to, value, revision, provenance: 'configured' });
const manualDate = localDate => ({ basis: 'manual', localDate });

test('unknown source date uses only explicit undated compatibility values', () => {
  let p = migrateLegacyAthleteProfile({ cp: 210 }, defaults);
  p = putProfileRecord(p, cp('later', '2025-07-01', null, 280));
  const unresolved = snapshotForActivity(p, undefined, defaults);
  assert.equal(unresolved.date.provenance, 'unknown');
  assert.deepEqual(unresolved.inputs.cp, { value: 210, provenance: 'legacy' });
  assert.equal(snapshotForActivity(p, manualDate('2025-07-01'), defaults).inputs.cp.value, 280);
});
test('legacy 125 W conversion is traceable and never applied to dated 125 W', () => {
  let p = migrateLegacyAthleteProfile({ cp: 125 }, defaults);
  assert.equal(p.fallbacks.cp.value, 125);
  const before = snapshotForActivity(p, undefined, defaults);
  assert.deepEqual(before.inputs.cp, { value: 250, provenance: 'legacy', sourceValue: 125, compatibility: 'legacy_cp_125_to_250' });
  p = putProfileRecord(p, cp('actual', '2025-01-01', null, 125));
  assert.equal(snapshotForReferenceDate(p, '2025-01-01', defaults).inputs.cp.value, 125);
});
test('future changes preserve unaffected input key and historical corrections change it', () => {
  let p = putProfileRecord(emptyAthleteProfile(), cp('early', '2025-01-01', '2025-07-01', 220));
  const original = snapshotForActivity(p, manualDate('2025-06-30'), defaults);
  p = putProfileRecord(p, cp('late', '2025-07-01', null, 240));
  assert.equal(snapshotForActivity(p, manualDate('2025-06-30'), defaults).key, original.key);
  p = putProfileRecord(p, cp('early', '2025-01-01', '2025-07-01', 225, 2));
  assert.notEqual(snapshotForActivity(p, manualDate('2025-06-30'), defaults).key, original.key);
});
test('missing optional inputs remain unknown and required defaults are attributed', () => {
  const p = emptyAthleteProfile();
  const snapshot = snapshotForActivity(p, undefined, defaults);
  assert.equal(snapshot.inputs.manualCP.provenance, 'unknown');
  assert.equal(snapshot.inputs.bodyMassKg.value, null);
  assert.equal(snapshot.inputs.maxHR.provenance, 'default');
  assert.equal(calculationSettings(snapshot, defaults).manualWPrime, null);
});
test('body mass remains canonical while display preference does not change input identity', () => {
  const p = migrateLegacyAthleteProfile({ userWeight: 100, weightUnit: 'lbs' }, defaults);
  const snapshot = snapshotForActivity(p, undefined, defaults);
  assert.equal(calculationSettings(snapshot, defaults, 'kg').userWeight, 45.359237);
  assert.ok(Math.abs(calculationSettings(snapshot, defaults, 'lbs').userWeight - 100) < 1e-9);
});
test('current reference date uses configured timezone, else explicit UTC', () => {
  const now = new Date('2025-06-30T16:30:00Z');
  assert.equal(profileReferenceDate(emptyAthleteProfile(), now), '2025-06-30');
  assert.equal(profileReferenceDate({ ...emptyAthleteProfile(), fallbackTimeZone: 'Australia/Perth' }, now), '2025-07-01');
});

test('closing an open interval does not invalidate an unchanged earlier result', () => {
  let p = putProfileRecord(emptyAthleteProfile(), cp('early', '2025-01-01', null, 220));
  const original = snapshotForActivity(p, manualDate('2025-06-30'), defaults);
  p = putProfileRecord(p, cp('early', '2025-01-01', '2025-07-01', 220, 2));
  p = putProfileRecord(p, cp('late', '2025-07-01', null, 240));
  assert.ok(profileInputsMatch(original, snapshotForActivity(p, manualDate('2025-06-30'), defaults)));
  assert.ok(!profileInputsMatch(original, snapshotForActivity(p, manualDate('2025-07-01'), defaults)));
});


test('pre-version calculation receipts remain current until effective inputs actually change', () => {
  const p = putProfileRecord(emptyAthleteProfile(), cp('a', '2025-01-01', null, 250));
  const evidence = manualDate('2025-06-30');
  const current = snapshotForActivity(p, evidence, defaults);
  const old = structuredClone(current);
  delete old.inputs.cp.version;
  old.key = JSON.stringify([old.date, old.inputs]);
  assert.equal(current.inputs.cp.version, 1);
  assert.ok(profileInputsMatch(old, current));
  const corrected = putProfileRecord(p, cp('a', '2025-01-01', null, 255, 2));
  const next = snapshotForActivity(corrected, evidence, defaults);
  assert.equal(next.inputs.cp.version, 1);
  assert.ok(!profileInputsMatch(old, next));
});

import { configurationHistoryRows } from '../src/lib/athleteProfileHistory.ts';

test('history baseline reflects actual undated calculation inputs without fabricated dates or identities', () => {
  const p = putProfileRecord(migrateLegacyAthleteProfile({cp:125},defaults),cp('a','2025-01-01',null,265));
  const baseline = snapshotForActivity(p,undefined,defaults).inputs;
  const labels = {cp:['Reference CP','W'],maxHR:['Maximum HR','BPM'],manualCP:['Manual CP','W'],powerZoneDefinitions:['Power zones','% CP'],hrZoneDefinitions:['Heart rate zones','% HR']};
  const {parameterRows,zoneRows} = configurationHistoryRows(p.records,labels,baseline);
  assert.deepEqual(parameterRows.filter(r=>r.kind==='cp').map(r=>[r.record?.id??null,r.value,r.provenance]),[[null,250,'legacy'],['a',265,'configured']]);
  assert.equal(parameterRows.find(r=>r.kind==='manualCP').value,null);
  assert.equal(parameterRows.find(r=>r.kind==='maxHR').value,defaults.maxHR);
  assert.equal(zoneRows.length,defaults.powerZoneDefinitions.length+defaults.hrZoneDefinitions.length);
  assert.ok(zoneRows.every(r=>r.record===null));
  assert.equal(p.records.length,1);
});


import { createProfileVersion } from '../src/lib/athleteProfileVersion.ts';
test('same-day version creation invalidates changed effective inputs but correction of empty history does not', () => {
  const p = putProfileRecord(emptyAthleteProfile(), cp('a','2025-01-01',null,250));
  const evidence = manualDate('2025-01-01');
  const original = snapshotForActivity(p,evidence,defaults);
  const next = createProfileVersion(p,'a',1,cp('b','2025-01-01',null,265));
  const applied = snapshotForActivity(next,evidence,defaults);
  assert.equal(applied.inputs.cp.version,2);
  assert.ok(!profileInputsMatch(original,applied));
  const corrected = putProfileRecord(next,{...next.records[0],revision:3,value:255});
  assert.ok(profileInputsMatch(applied,snapshotForActivity(corrected,evidence,defaults)));
});
