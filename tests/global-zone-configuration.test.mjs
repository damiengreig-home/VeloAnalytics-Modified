import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyAthleteProfile, putProfileRecord, resolveProfileValue } from '../src/lib/athleteProfile.ts';
import { withGlobalZoneConfiguration, saveGlobalZoneConfiguration, zoneConfigurationKey, applyProfileSettingsDraft } from '../src/lib/globalZoneConfiguration.ts';
import { loadOrMigrateAthleteProfile, profileFromConfigBundle, ATHLETE_PROFILE_STORAGE_KEY } from '../src/lib/athleteProfileStorage.ts';
import { updateZoneLowerBoundary, appendZone, removeZone } from '../src/lib/zoneEditing.ts';
const zones = (boundary=75, end=999) => [{name:'Z1',percentMin:0,percentMax:boundary,color:'#123456'},{name:'Z2',percentMin:boundary,percentMax:end,color:'#654321'}];
const defaults = {cp:250,maxHR:180,cpMode:'estimated',powerZoneDefinitions:zones(),hrZoneDefinitions:zones(90,100),restingHR:50,thresholdRunPaceSecPerKm:300,criticalSwimSpeedSecPer100m:100};
const rec = (id,kind,from,to,value) => ({id,kind,from,to,value,revision:1,provenance:'configured'});
function legacy(){let p=emptyAthleteProfile();for(const r of [rec('cp1','cp','2024-01-01','2025-01-01',200),rec('cp2','cp','2025-01-01',null,250),rec('z1','powerZoneDefinitions','2024-01-01','2099-01-01',zones(70)),rec('z2','powerZoneDefinitions','2099-01-01',null,zones(85))])p=putProfileRecord(p,r);return p;}
function memory(raw){const map=new Map(raw===undefined?[]:[[ATHLETE_PROFILE_STORAGE_KEY,raw]]);let writes=0;return {getItem:k=>map.get(k)??null,setItem(k,v){writes++;map.set(k,v)},get writes(){return writes}};}
test('current policy migrated once, scalar dates retained, future zone changes archived',()=>{const old=legacy();const p=withGlobalZoneConfiguration(old,defaults,'2025-01-01');assert.equal(p.schemaVersion,3);assert.equal(p.records.length,2);assert.equal(p.retiredZoneConfiguration.source.records.length,2);for(const date of ['2023-01-01','2025-01-01','2099-01-01',null])assert.equal(resolveProfileValue(p,'powerZoneDefinitions',date).value[0].percentMax,70);assert.equal(resolveProfileValue(p,'cp','2024-12-31').value,200);assert.equal(resolveProfileValue(p,'cp','2025-01-01').value,250);assert.equal(resolveProfileValue(p,'hrZoneDefinitions',null).value.at(-1).percentMax,999);assert.deepEqual(withGlobalZoneConfiguration(p,defaults,'2099-01-01'),p);});
test('startup persists migration once; schema 3 export round trips',()=>{const s=memory(JSON.stringify(legacy()));const p=loadOrMigrateAthleteProfile(s,defaults);assert.equal(s.writes,1);assert.equal(p.fallbacks.powerZoneDefinitions.value[0].percentMax,70);assert.deepEqual(loadOrMigrateAthleteProfile(s,defaults),p);assert.equal(s.writes,1);assert.deepEqual(profileFromConfigBundle({schemaVersion:2,athleteProfile:p},defaults),p);});
test('global edits adjust shared boundaries and leave scalar history and other zones untouched',()=>{const p=withGlobalZoneConfiguration(legacy(),defaults,'2025-01-01');const key=zoneConfigurationKey(p,'powerZoneDefinitions');const next=saveGlobalZoneConfiguration(p,'powerZoneDefinitions',updateZoneLowerBoundary(p.fallbacks.powerZoneDefinitions.value,1,80),key);assert.equal(next.fallbacks.powerZoneDefinitions.value[0].percentMax,80);assert.equal(next.fallbacks.powerZoneDefinitions.value[1].percentMin,80);assert.deepEqual(next.records,p.records);assert.deepEqual(next.retiredZoneConfiguration,p.retiredZoneConfiguration);assert.deepEqual(next.fallbacks.hrZoneDefinitions,p.fallbacks.hrZoneDefinitions);assert.throws(()=>saveGlobalZoneConfiguration(next,'powerZoneDefinitions',zones(77),key),/changed/);assert.throws(()=>saveGlobalZoneConfiguration(next,'powerZoneDefinitions',zones(1000),zoneConfigurationKey(next,'powerZoneDefinitions')));});
test('unbounded heart rate terminal survives append and removal',()=>{const p=withGlobalZoneConfiguration(emptyAthleteProfile(),defaults,'2025-01-01');const z=p.fallbacks.hrZoneDefinitions.value;const a=appendZone(z,'hrZoneDefinitions');assert.equal(a.at(-1).percentMin,95);assert.equal(a.at(-1).percentMax,999);const next=saveGlobalZoneConfiguration(p,'hrZoneDefinitions',a,zoneConfigurationKey(p,'hrZoneDefinitions'));assert.deepEqual(removeZone(next.fallbacks.hrZoneDefinitions.value,2),z);});
test('invalid legacy boundaries fail without modifying original storage',()=>{const p=legacy();p.records=p.records.filter(r=>!r.kind.endsWith('ZoneDefinitions'));p.fallbacks.powerZoneDefinitions={provenance:'legacy',value:[{...zones()[0],percentMax:60},zones()[1]]};const raw=JSON.stringify(p),s=memory(raw);assert.throws(()=>loadOrMigrateAthleteProfile(s,defaults));assert.equal(s.writes,0);assert.equal(s.getItem(ATHLETE_PROFILE_STORAGE_KEY),raw);});
test('legacy independent zone history resolves at migration date and is retained only in archive',()=>{const p={...emptyAthleteProfile(),schemaVersion:2,fallbacks:{powerZoneDefinitions:{provenance:'default',value:zones()},hrZoneDefinitions:{provenance:'default',value:zones(90,100)}},zoneVersions:[{id:'z2v1',kind:'powerZoneDefinitions',number:2,version:1,revision:1,from:'2024-01-01',to:null,value:{name:'Z2',color:'#654321',percentMin:70,observedUpper:999,terminalCap:999},provenance:'configured'}]};const n=withGlobalZoneConfiguration(p,defaults,'2025-01-01');assert.equal(n.zoneVersions,undefined);assert.equal(n.retiredZoneConfiguration.source.zoneVersions[0].id,'z2v1');assert.equal(n.fallbacks.powerZoneDefinitions.value[0].percentMax,70);assert.deepEqual(profileFromConfigBundle({schemaVersion:2,athleteProfile:n},defaults),n);});


import { snapshotForActivity, calculationSettings, profileInputsMatch } from '../src/lib/athleteCalculationProfile.ts';
test('global power and HR policy changes invalidate historical and unknown-date receipts without changing physiological inputs', () => {
  const p = withGlobalZoneConfiguration(legacy(), defaults, '2025-01-01');
  const evidence = [{basis:'manual',localDate:'2024-12-31'}, {basis:'manual',localDate:'2025-01-01'}, undefined];
  const previous = evidence.map(e => snapshotForActivity(p,e,defaults));
  let next = saveGlobalZoneConfiguration(p,'powerZoneDefinitions',zones(80),zoneConfigurationKey(p,'powerZoneDefinitions'));
  next = saveGlobalZoneConfiguration(next,'hrZoneDefinitions',zones(85),zoneConfigurationKey(next,'hrZoneDefinitions'));
  const current = evidence.map(e => snapshotForActivity(next,e,defaults));
  assert.deepEqual(previous.map(s=>calculationSettings(s,defaults).cp),[200,250,250]);
  assert.deepEqual(current.map(s=>calculationSettings(s,defaults).cp),[200,250,250]);
  for (let i=0; i<current.length; i++) {
    assert.equal(current[i].inputs.powerZoneDefinitions.value[0].percentMax,80);
    assert.equal(current[i].inputs.hrZoneDefinitions.value[0].percentMax,85);
    assert.equal(current[i].inputs.maxHR.value,previous[i].inputs.maxHR.value);
    assert.ok(!profileInputsMatch(previous[i],current[i]));
    assert.ok(profileInputsMatch(current[i],snapshotForActivity(next,evidence[i],defaults)));
  }
  assert.deepEqual(next.records,p.records);
  assert.deepEqual(next.retiredZoneConfiguration,p.retiredZoneConfiguration);
  assert.equal(saveGlobalZoneConfiguration(next,'hrZoneDefinitions',zones(85),zoneConfigurationKey(next,'hrZoneDefinitions')),next);
});

test('shared Settings save validates both zone drafts and timezone as one candidate', () => {
  const p = withGlobalZoneConfiguration(legacy(),defaults,'2025-01-01');
  const before = structuredClone(p);
  const power = zones(80), hr = zones(85);
  const next = applyProfileSettingsDraft(p,p,power,hr,'Australia/Perth');
  assert.equal(next.fallbacks.powerZoneDefinitions.value[0].percentMax,80);
  assert.equal(next.fallbacks.hrZoneDefinitions.value[0].percentMax,85);
  assert.equal(next.fallbackTimeZone,'Australia/Perth');
  assert.deepEqual(next.records,p.records);
  assert.deepEqual(p,before);
  assert.throws(()=>applyProfileSettingsDraft(p,p,power,zones(1000),'Australia/Perth'),/Heart rate zones:/);
  assert.throws(()=>applyProfileSettingsDraft(p,p,power,hr,'Invalid/Timezone'));
  assert.deepEqual(p,before);
  assert.throws(()=>applyProfileSettingsDraft(next,p,power,hr,'Australia/Perth'),/changed/);
  assert.equal(applyProfileSettingsDraft(p,p,p.fallbacks.powerZoneDefinitions.value,p.fallbacks.hrZoneDefinitions.value,''),p);
});
