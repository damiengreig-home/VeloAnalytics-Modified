import test from 'node:test';
import assert from 'node:assert/strict';
import {syntheticRecoveryFit,fitCrc} from './browser/synthetic-recovery-fit.mjs';

test('synthetic FIT files have canonical headers, payload sizes and CRCs',()=>{
  assert.equal(fitCrc(new TextEncoder().encode('123456789')),0xbb3d);
  for(const native of [false,true]){
    const bytes=syntheticRecoveryFit('2026-06-30',native);
    const view=new DataView(bytes.buffer);
    assert.equal(bytes[0],14);
    assert.equal(new TextDecoder().decode(bytes.slice(8,12)),'.FIT');
    assert.equal(view.getUint32(4,true),bytes.length-16);
    assert.equal(fitCrc(bytes.subarray(0,14)),0);
    assert.equal(fitCrc(bytes),0);
    assert.deepEqual(bytes,syntheticRecoveryFit('2026-06-30',native));
  }
  assert.notDeepEqual(syntheticRecoveryFit('2026-06-30',false),syntheticRecoveryFit('2026-06-30',true));
  assert.throws(()=>syntheticRecoveryFit('bad',false),/Invalid synthetic FIT date/);
});

import { migrateLegacyAthleteProfile, loadOrMigrateAthleteProfile, writeAthleteProfile, ATHLETE_PROFILE_STORAGE_KEY } from '../src/lib/athleteProfileStorage.ts';
import { withGlobalZoneConfiguration } from '../src/lib/globalZoneConfiguration.ts';
import { putProfileRecord, withFallbackActivityTimeZone } from '../src/lib/athleteProfile.ts';
import { snapshotForActivity, profileSemanticKey, catalogueProfileCurrent } from '../src/lib/athleteCalculationProfile.ts';
import { seedRecoveryMassTimeline, correctRecoveryMass } from './browser/synthetic-recovery-fit.mjs';

const zones=[{name:'Z1',percentMin:0,percentMax:999,color:'#94a3b8'}];
const defaults={cp:250,maxHR:190,cpMode:'estimated',restingHR:55,thresholdRunPaceSecPerKm:270,criticalSwimSpeedSecPer100m:110,powerZoneDefinitions:zones,hrZoneDefinitions:zones};
const legacy=()=>withFallbackActivityTimeZone(withGlobalZoneConfiguration(migrateLegacyAthleteProfile({cp:180,manualCP:180,cpMode:'manual',manualWPrime:15000,userWeight:70,weightUnit:'kg'},defaults),defaults,'2026-01-01'),'UTC',null);
const evidence=date=>({basis:'fit_session',instant:date+'T06:00:00.000Z'});
const dates=['2026-06-30','2026-07-01'];
function store(profile){
  let raw=JSON.stringify(profile);
  return {getItem:key=>key===ATHLETE_PROFILE_STORAGE_KEY?raw:null,setItem:(key,value)=>{assert.equal(key,ATHLETE_PROFILE_STORAGE_KEY);raw=value;}};
}
const reopen=storage=>loadOrMigrateAthleteProfile(storage,defaults,'single_reference_cp');
const snapshots=profile=>dates.map(date=>snapshotForActivity(profile,evidence(date),defaults));
const affected=(before,after)=>dates.filter((_,i)=>!catalogueProfileCurrent(profileSemanticKey(before[i]),after[i],'cycling'));

test('prior isolated finite mass interval is extended at canonical startup and stales both dates',()=>{
  const storage=store(legacy()), profile=reopen(storage), before=snapshots(profile);
  const invalidFixture=putProfileRecord(profile,{id:'synthetic-recovery-body-mass',kind:'bodyMassKg',from:dates[0],to:dates[1],value:90,revision:1,provenance:'configured'});
  storage.setItem(ATHLETE_PROFILE_STORAGE_KEY,JSON.stringify(invalidFixture));
  const opened=reopen(storage);
  assert.equal(opened.records.find(r=>r.id==='synthetic-recovery-body-mass').to,null);
  assert.deepEqual(snapshots(opened).map(s=>s.inputs.bodyMassKg.value),[90,90]);
  assert.deepEqual(affected(before,snapshots(opened)),dates);
});

test('seeded continuous mass timeline and canonical correction stale only the virtual recording after reopen',()=>{
  const storage=store(seedRecoveryMassTimeline(legacy())), profile=reopen(storage), before=snapshots(profile);
  assert.deepEqual(before.map(s=>s.inputs.bodyMassKg.value),[70,70]);
  const saved=writeAthleteProfile(storage,correctRecoveryMass(profile),storage.getItem(ATHLETE_PROFILE_STORAGE_KEY),defaults);
  const opened=reopen(storage), after=snapshots(opened);
  assert.deepEqual(opened,saved);
  assert.equal(JSON.stringify(opened),JSON.stringify(saved));
  assert.deepEqual(after.map(s=>s.inputs.bodyMassKg.value),[90,70]);
  assert.deepEqual(affected(before,after),[dates[0]]);
  assert.deepEqual(after[1],before[1]);
  assert.deepEqual(opened.retiredCriticalPower,profile.retiredCriticalPower);
});
