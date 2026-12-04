import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyAthleteProfile, putProfileRecord, withFallbackActivityTimeZone } from '../src/lib/athleteProfile.ts';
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
test('current reference uses the device local calendar date across UTC midnight', () => {
  const previousTZ = process.env.TZ;
  try {
    process.env.TZ = 'Australia/Perth';
    assert.equal(profileReferenceDate(new Date('2025-06-30T16:30:00Z')), '2025-07-01');
    process.env.TZ = 'America/Los_Angeles';
    assert.equal(profileReferenceDate(new Date('2025-07-01T01:30:00Z')), '2025-06-30');
    assert.throws(() => profileReferenceDate(new Date(NaN)), /Invalid profile reference clock/);
  } finally {
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test('today selects the effective record, not a scheduled future version or historical edit', () => {
  let p = putProfileRecord(emptyAthleteProfile(), cp('old', '2025-01-01', '2025-07-01', 200));
  p = putProfileRecord(p, cp('current', '2025-07-01', '2025-07-02', 250));
  p = putProfileRecord(p, cp('future', '2025-07-02', null, 300));
  const today = profileReferenceDate(new Date(2025, 6, 1, 12));
  assert.equal(snapshotForReferenceDate(p, today, defaults).inputs.cp.value, 250);
  assert.equal(snapshotForActivity(p, manualDate('2025-06-30'), defaults).inputs.cp.value, 200);
  assert.equal(snapshotForActivity(p, manualDate('2025-07-02'), defaults).inputs.cp.value, 300);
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

import { configurationHistoryRows, BASELINE_START, BASELINE_VERSION, baselineEditKey, correctProfileBaseline } from '../src/lib/athleteProfileHistory.ts';

test('history baseline reflects actual undated calculation inputs without fabricated dates or identities', () => {
  const p = putProfileRecord(migrateLegacyAthleteProfile({cp:125},defaults),cp('a','2025-01-01',null,265));
  const baseline = snapshotForActivity(p,undefined,defaults).inputs;
  const labels = {cp:['Reference CP','W'],maxHR:['Maximum HR','BPM'],manualCP:['Manual CP','W'],powerZoneDefinitions:['Power zones','% CP'],hrZoneDefinitions:['Heart rate zones','% HR']};
  const {parameterRows} = configurationHistoryRows(p.records,labels,baseline);
  assert.deepEqual(parameterRows.filter(r=>r.kind==='cp').map(r=>[r.record?.id??null,r.value,r.provenance]),[[null,250,'legacy'],['a',265,'configured']]);
  assert.equal(parameterRows.find(r=>r.kind==='manualCP').value,null);
  assert.equal(parameterRows.find(r=>r.kind==='maxHR').value,defaults.maxHR);
  assert.ok(parameterRows.every(r=>r.kind!=='powerZoneDefinitions'&&r.kind!=='hrZoneDefinitions'));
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


test('baseline correction persists as version zero fallback without changing dated versions', () => {
  const p = putProfileRecord(migrateLegacyAthleteProfile({cp:125},defaults),cp('a','2025-01-01',null,265));
  assert.equal(BASELINE_START,'1900-01-01');
  assert.equal(BASELINE_VERSION,0);
  const key = baselineEditKey(p,'cp');
  assert.deepEqual(correctProfileBaseline(p,'cp',250,key,defaults),p);
  const corrected = correctProfileBaseline(p,'cp',125,key,defaults);
  assert.deepEqual(corrected.records,p.records);
  assert.equal(snapshotForActivity(corrected,manualDate('2024-01-01'),defaults).inputs.cp.value,125);
  assert.equal(snapshotForActivity(corrected,undefined,defaults).inputs.cp.value,125);
  assert.ok(profileInputsMatch(snapshotForActivity(p,manualDate('2025-01-01'),defaults),snapshotForActivity(corrected,manualDate('2025-01-01'),defaults)));
  assert.ok(!profileInputsMatch(snapshotForActivity(p,undefined,defaults),snapshotForActivity(corrected,undefined,defaults)));
  assert.throws(()=>correctProfileBaseline(corrected,'cp',240,key,defaults),/baseline changed/);
  assert.throws(()=>correctProfileBaseline(p,'cp',null,key,defaults),/requires a value/);
});
test('baseline optional value corrections preserve dated records and validate inputs', () => {
  const p = migrateLegacyAthleteProfile({},defaults);
  const withMass = correctProfileBaseline(p,'bodyMassKg',75,baselineEditKey(p,'bodyMassKg'),defaults);
  assert.equal(snapshotForActivity(withMass,undefined,defaults).inputs.bodyMassKg.value,75);
  const cleared = correctProfileBaseline(withMass,'bodyMassKg',null,baselineEditKey(withMass,'bodyMassKg'),defaults);
  assert.equal(snapshotForActivity(cleared,undefined,defaults).inputs.bodyMassKg.value,null);
  assert.throws(()=>correctProfileBaseline(cleared,'bodyMassKg',NaN,baselineEditKey(cleared,'bodyMassKg'),defaults));
  assert.deepEqual(cleared.records,p.records);
  assert.throws(()=>correctProfileBaseline(cleared,'hrZoneDefinitions',defaults.hrZoneDefinitions,baselineEditKey(cleared,'hrZoneDefinitions'),defaults),/Training Zone Configuration/);
});


import { deleteProfileVersion } from '../src/lib/athleteProfileVersion.ts';
test('deleting a dated version invalidates only affected resolved activity inputs', () => {
  const p=putProfileRecord(emptyAthleteProfile(),cp('a','2025-01-01',null,250));
  const next=createProfileVersion(p,'a',1,cp('b','2025-07-01',null,265));
  const removed=deleteProfileVersion(next,'b',1);
  for (const [date,match] of [['2025-06-30',true],['2025-07-01',false]]) {
    const evidence=manualDate(date);
    assert.equal(profileInputsMatch(snapshotForActivity(next,evidence,defaults),snapshotForActivity(removed,evidence,defaults)),match);
  }
});


import { withGlobalZoneConfiguration, saveGlobalZoneConfiguration, zoneConfigurationKey } from '../src/lib/globalZoneConfiguration.ts';
test('global zone changes invalidate historical and unknown-date receipts but preserve effective CP',()=>{
  const base=[{name:'Z1',percentMin:0,percentMax:60,color:'#94a3b8'},{name:'Z2',percentMin:60,percentMax:100,color:'#22c55e'}];
  const d={...defaults,hrZoneDefinitions:base};
  let p=withGlobalZoneConfiguration(migrateLegacyAthleteProfile({},d),d,'2025-07-01');
  p=putProfileRecord(p,cp('a','2025-01-01','2025-07-01',220));
  p=putProfileRecord(p,cp('b','2025-07-01',null,265));
  const evidence=[manualDate('2025-06-30'),manualDate('2025-07-01'),undefined];
  const before=evidence.map(e=>snapshotForActivity(p,e,d));
  const changed=base.map((z,i)=>({...z,...(i===0?{percentMax:65}:{percentMin:65})}));
  const next=saveGlobalZoneConfiguration(p,'hrZoneDefinitions',changed,zoneConfigurationKey(p,'hrZoneDefinitions'));
  const after=evidence.map(e=>snapshotForActivity(next,e,d));
  assert.deepEqual(after.map(s=>s.inputs.cp.value),before.map(s=>s.inputs.cp.value));
  assert.ok(after.every(s=>s.inputs.hrZoneDefinitions.value[0].percentMax===65));
  assert.ok(after.every((s,i)=>!profileInputsMatch(before[i],s)));
  assert.deepEqual(next.records,p.records);
});

test('explicit fallback qualifies UTC-only activity dates without changing the current profile or source-local evidence', () => {
  let profile = putProfileRecord(migrateLegacyAthleteProfile({ cp: 210 }, defaults), cp('dated', '2025-07-01', null, 280));
  const utcOnly = { basis: 'fit_session', instant: '2025-06-30T16:30:00.000Z' };
  const unknown = snapshotForActivity(profile, utcOnly, defaults);
  const sourceLocal = snapshotForActivity(profile, manualDate('2025-06-30'), defaults);
  const current = snapshotForReferenceDate(profile, '2025-07-01', defaults);
  assert.equal(unknown.date.date, null);
  assert.equal(unknown.inputs.cp.value, 210);
  profile = withFallbackActivityTimeZone(profile, 'Australia/Perth', null);
  const resolved = snapshotForActivity(profile, utcOnly, defaults);
  assert.deepEqual(resolved.date, { date: '2025-07-01', provenance: 'fallback_timezone', timeZone: 'Australia/Perth' });
  assert.equal(resolved.inputs.cp.value, 280);
  assert.ok(!profileInputsMatch(unknown, resolved));
  assert.ok(profileInputsMatch(sourceLocal, snapshotForActivity(profile, manualDate('2025-06-30'), defaults)));
  assert.ok(profileInputsMatch(current, snapshotForReferenceDate(profile, '2025-07-01', defaults)));
  assert.equal(snapshotForActivity(profile, undefined, defaults).date.date, null);
  profile = withFallbackActivityTimeZone(profile, '', 'Australia/Perth');
  assert.ok(profileInputsMatch(unknown, snapshotForActivity(profile, utcOnly, defaults)));
  assert.ok(!profileInputsMatch(resolved, snapshotForActivity(profile, utcOnly, defaults)));
});
