import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyAthleteProfile, putProfileRecord } from '../src/lib/athleteProfile.ts';
import { snapshotForActivity, calculationSettings } from '../src/lib/athleteCalculationProfile.ts';
import { processActivityData } from '../src/services/activityProcessor.ts';
import { refreshProfileMetrics, refreshProfileBatch } from '../src/services/profileRecalculation.ts';
import { withGlobalZoneConfiguration, saveGlobalZoneConfiguration, zoneConfigurationKey } from '../src/lib/globalZoneConfiguration.ts';
import { calculateZones, getZonesFromDefinitions, DEFAULT_HR_ZONES, DEFAULT_POWER_ZONES } from '../src/services/metrics.ts';
import { profileInputsMatch } from '../src/lib/athleteCalculationProfile.ts';

const zones = [
  { name: 'Z1', percentMin: 0, percentMax: 80, color: '#94a3b8' },
  { name: 'Z2', percentMin: 80, percentMax: 100, color: '#22c55e' },
];
const defaults = { cp: 250, maxHR: 190, cpMode: 'estimated', restingHR: 55,
  thresholdRunPaceSecPerKm: 270, criticalSwimSpeedSecPer100m: 110,
  powerZoneDefinitions: zones, hrZoneDefinitions: zones };
let profile = emptyAthleteProfile();
for (const [kind, first, second] of [['cp', 200, 300], ['maxHR', 180, 200]]) {
  profile = putProfileRecord(profile, { id: kind+'-a', kind, from:'2025-01-01', to:'2025-07-01', value:first, revision:1, provenance:'configured' });
  profile = putProfileRecord(profile, { id: kind+'-b', kind, from:'2025-07-01', to:null, value:second, revision:1, provenance:'configured' });
}
profile=withGlobalZoneConfiguration(profile,defaults,'2025-07-01');
const points = date => Array.from({length:61}, (_, i) => ({
  timestamp: new Date(Date.parse(date+'T00:00:00Z') + i*1000), power:180, heartRate:150,
  speed:36, distance:i*10, altitude:10, cadence:90,
}));
const balance = async (p, cp, w) => p.map(() => w);
async function process(date) {
  const evidence = {basis:'manual',localDate:date};
  const snapshot = snapshotForActivity(profile, evidence, defaults);
  const data = points(date);
  const {summary} = await processActivityData(data,'synthetic.fit',{
    ...calculationSettings(snapshot,defaults), profileStartEvidence:evidence, profileSnapshot:snapshot,
    bikeWeight:8, enableVirtualPower:false, ridingPosition:'hoods', surfaceType:'road', sportCategory:'cycling', source:'fit',
    workerCalculatePowerCurve:async()=>[], workerEstimateCPWPrime:async()=>({cp:230,wPrime:17000}), workerCalculateWPrimeBalance:balance,
  });
  return {summary,data};
}
test('identical source measures on opposite sides of a profile boundary use different CP and HR zone inputs', async () => {
  const a=await process('2025-06-30'), b=await process('2025-07-01');
  assert.equal(a.summary.profileSnapshot.inputs.cp.value,200);
  assert.equal(b.summary.profileSnapshot.inputs.cp.value,300);
  assert.equal(a.summary.profileSnapshot.inputs.maxHR.value,180);
  assert.equal(b.summary.profileSnapshot.inputs.maxHR.value,200);
  assert.equal(a.summary.xPower,b.summary.xPower);
  assert.ok(a.summary.bikeScore>b.summary.bikeScore);
  assert.notDeepEqual(a.summary.powerZones,b.summary.powerZones);
  assert.notDeepEqual(a.summary.hrZones,b.summary.hrZones);
  assert.equal(a.summary.powerModel.applied.wPrime,17000);
  assert.equal(a.summary.powerModel.applied.wPrimeSource,'activity_estimate');
});
test('targeted refresh changes derivatives without changing original measurement points', async () => {
  const a=await process('2025-06-30');
  const corrected=putProfileRecord(profile,{id:'cp-a',kind:'cp',from:'2025-01-01',to:'2025-07-01',value:250,revision:2,provenance:'configured'});
  const snapshot=snapshotForActivity(corrected,a.summary.profileStartEvidence,defaults);
  const original=structuredClone(a.data);
  const result=await refreshProfileMetrics(a.summary,a.data,snapshot,defaults,balance);
  assert.equal(result.status,'refreshed');
  assert.ok(result.summary.bikeScore<a.summary.bikeScore);
  assert.deepEqual(a.data,original);
  assert.equal(result.summary.startTime.getTime(),a.summary.startTime.getTime());
  assert.equal(result.summary.powerModel.applied.wPrime,17000);
  assert.equal((await refreshProfileMetrics({...a.summary,profileSnapshot:undefined},a.data,snapshot,defaults,balance)).status,'blocked');
  assert.equal((await refreshProfileMetrics(a.summary,a.data,snapshot,defaults,async()=>[])).status,'blocked');
});


test('terminal heart-rate and power ranges classify exact boundaries and above-reference measurements', () => {
  const hr = getZonesFromDefinitions(DEFAULT_HR_ZONES, 200);
  assert.equal(hr.at(-1).min, 180);
  assert.equal(hr.at(-1).max, Infinity);
  const readings = [179, 180, 200, 205];
  const distribution = calculateZones(readings, hr);
  assert.equal(distribution.at(-2).seconds, 1);
  assert.equal(distribution.at(-1).seconds, 3);
  assert.equal(distribution.reduce((total, zone) => total + zone.seconds, 0), readings.length);
  const power = getZonesFromDefinitions(DEFAULT_POWER_ZONES, 200);
  assert.equal(power.at(-1).max, Infinity);
  assert.equal(calculateZones([300, 10000], power).at(-1).seconds, 2);
});

test('changing a global zone policy refreshes historical classifications using each activity’s effective thresholds', async () => {
  const before = await process('2025-06-30');
  const after = await process('2025-07-01');
  const oldRanges = profile.fallbacks.hrZoneDefinitions.value;
  const changedRanges = oldRanges.map((zone, index) => ({
    ...zone, ...(index === 0 ? { percentMax: 70 } : { percentMin: 70 }),
  }));
  const updated = saveGlobalZoneConfiguration(profile, 'hrZoneDefinitions', changedRanges,
    zoneConfigurationKey(profile, 'hrZoneDefinitions'));
  assert.deepEqual(updated.records, profile.records);
  for (const [activity, expectedCP, expectedMaxHR] of [[before,200,180],[after,300,200]]) {
    const current = snapshotForActivity(updated, activity.summary.profileStartEvidence, defaults);
    assert.equal(current.inputs.cp.value, expectedCP);
    assert.equal(current.inputs.maxHR.value, expectedMaxHR);
    assert.equal(current.inputs.hrZoneDefinitions.value[0].percentMax, 70);
    assert.ok(!profileInputsMatch(activity.summary.profileSnapshot, current));
    const original = structuredClone(activity.data);
    const result = await refreshProfileMetrics(activity.summary, activity.data, current, defaults, balance);
    assert.equal(result.status, 'refreshed');
    assert.deepEqual(result.summary.powerZones, activity.summary.powerZones);
    assert.equal(result.summary.bikeScore, activity.summary.bikeScore);
    assert.deepEqual(activity.data, original);
    assert.ok(profileInputsMatch(result.summary.profileSnapshot, current));
    assert.equal(result.summary.hrZones.at(-1).seconds, activity.data.length);
  }
  assert.equal(before.summary.hrZones.at(-1).seconds, before.data.length);
  assert.equal(after.summary.hrZones.at(-1).seconds, 0);
});

test('batch profile refresh is sequential, deduplicated and reports blocked and failed items', async () => {
  const visits = [], progress = [];
  let active = 0;
  const result = await refreshProfileBatch(['ok','blocked','fail','ok','last'], async id => {
    assert.equal(active++,0);
    visits.push(id);
    await Promise.resolve();
    active--;
    if (id === 'fail') throw new Error('synthetic failure');
    return id === 'blocked' ? 'Original source required' : null;
  }, value => progress.push(value));
  assert.deepEqual(visits,['ok','blocked','fail','last']);
  assert.deepEqual(progress.map(p=>p.completed),[0,1,2,3,4]);
  assert.equal(result.refreshed,2);
  assert.deepEqual(result.blocked.map(p=>p.id),['blocked','fail']);
  assert.equal(result.total,4);
  assert.equal(progress[0].blocked.length,0);
});

test('schema-4 guarded refresh calls the W-prime calculator only for changed or unbound receipts', async () => {
  const { migrateLegacyAthleteProfile } = await import('../src/lib/athleteProfileStorage.ts');
  const { migrateSingleReferenceCPProfile } = await import('../src/lib/referenceCriticalPowerMigrationProjection.ts');
  const { profileSemanticKey } = await import('../src/lib/athleteCalculationProfile.ts');
  for (const override of [180, 200]) {
    const prior = withGlobalZoneConfiguration(migrateLegacyAthleteProfile({ cp:180, manualCP:override, cpMode:'manual', manualWPrime:15000 },defaults),defaults,'2025-06-30');
    const evidence={basis:'fit_session',localDate:'2025-06-30'};
    const receipt=snapshotForActivity(prior,evidence,defaults);
    const data=points(evidence.localDate);
    const {summary}=await processActivityData(data,'synthetic.fit',{
      ...calculationSettings(receipt,defaults),profileStartEvidence:evidence,profileSnapshot:receipt,
      bikeWeight:8,enableVirtualPower:false,ridingPosition:'hoods',surfaceType:'road',sportCategory:'cycling',source:'fit',
      workerCalculatePowerCurve:async()=>[],workerEstimateCPWPrime:async()=>({cp:230,wPrime:17000}),workerCalculateWPrimeBalance:balance,
    });
    const target=snapshotForActivity(migrateSingleReferenceCPProfile(prior,defaults),evidence,defaults);
    const catalogue={id:'synthetic',name:summary.name,date:evidence.localDate,source:'fit',sportCategory:'cycling',profileStartEvidence:evidence,profileInputIdentity:profileSemanticKey(receipt)};
    let calls=0;
    const worker=async(p,cp,w)=>{calls++;assert.equal(cp,180);assert.equal(w,15000);return p.map(()=>w);};
    const source=structuredClone(data);
    const result=await refreshProfileMetrics(summary,data,target,defaults,worker,catalogue);
    assert.equal(result.status,'refreshed');
    assert.equal(calls,override===180?0:1);
    assert.equal(result.summary.retiredReferenceCPReceipt.method,override===180?'equivalent_applied_inputs':'recalculated');
    assert.deepEqual(result.summary.retiredReferenceCPReceipt.previous,receipt);
    assert.deepEqual(data,source);
    await refreshProfileMetrics(summary,data,target,defaults,worker);
    assert.equal(calls,override===180?1:2,'unbound cache requires recalculation');
  }
});

test('D8-F02 and F03: cached refresh cannot qualify unknown date or malformed estimation evidence', async () => {
  const { migrateSingleReferenceCPProfile } = await import('../src/lib/referenceCriticalPowerMigrationProjection.ts');
  const prior = await process('2025-06-30');
  const migrated = migrateSingleReferenceCPProfile(profile, defaults);
  const unresolved = snapshotForActivity(migrated,{basis:'unknown'},defaults);
  const target = snapshotForActivity(migrated,prior.summary.profileStartEvidence,defaults);
  let calls=0;
  const worker=async(p,cp,w)=>{calls++;return p.map(()=>w);};
  const original=structuredClone(prior.data);
  assert.equal((await refreshProfileMetrics(prior.summary,prior.data,unresolved,defaults,worker)).status,'blocked');
  for (const estimated of [undefined,null,{}, {cp:null}, {cp:NaN,wPrime:15000}]) {
    const altered={...prior.summary,powerModel:{...prior.summary.powerModel,estimated}};
    assert.equal((await refreshProfileMetrics(altered,prior.data,target,defaults,worker)).status,'blocked');
  }
  assert.equal(calls,0);
  const valid={...prior.summary,powerModel:{...prior.summary.powerModel,estimated:{cp:null,wPrime:null}}};
  const result=await refreshProfileMetrics(valid,prior.data,target,defaults,worker);
  assert.equal(result.status,'refreshed');
  assert.equal(result.summary.powerModel.applied.wPrimeSource,'default');
  assert.equal(calls,1);
  assert.deepEqual(prior.data,original);
});

test('D8-F04: source commit retained after catalogue failure; retry qualifies only after verified write', async () => {
  const { persistProfileCatalogueRow } = await import('../src/lib/profileCataloguePersistence.ts');
  const prior={id:'synthetic',date:'2025-06-30',name:'Synthetic',profileInputIdentity:'old'};
  const next={...prior,profileInputIdentity:'new'};
  let bytes=JSON.stringify([prior]), fail=true, sourceCommitted=false, sourceWrites=0;
  const storage={getItem:()=>bytes,setItem:(_key,value)=>{if(fail) throw Error('injected quota');bytes=value;}};
  const refresh=async()=>{
    if(!sourceCommitted){sourceCommitted=true;sourceWrites++;}
    return persistProfileCatalogueRow(storage,prior,next) ? null : 'Source committed; catalogue unverified';
  };
  const first=await refreshProfileBatch([prior.id],refresh,()=>{});
  assert.equal(first.refreshed,0);
  assert.equal(first.blocked.length,1);
  assert.equal(sourceWrites,1);
  assert.deepEqual(JSON.parse(bytes),[prior]);
  fail=false;
  const retry=await refreshProfileBatch([prior.id],refresh,()=>{});
  assert.equal(retry.refreshed,1);
  assert.equal(retry.blocked.length,0);
  assert.equal(sourceWrites,1);
  assert.deepEqual(JSON.parse(bytes),[next]);
});
