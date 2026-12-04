import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATHLETE_PROFILE_STORAGE_KEY, loadOrMigrateAthleteProfile, migrateLegacyAthleteProfile,
  profileFromConfigBundle, readAthleteProfile, writeAthleteProfile,
} from '../src/lib/athleteProfileStorage.ts';
import { emptyAthleteProfile, putProfileRecord, withFallbackActivityTimeZone, activityTimeZoneOptions, isProfileTimeZone } from '../src/lib/athleteProfile.ts';
import { withGlobalZoneConfiguration, saveGlobalZoneConfiguration, zoneConfigurationKey } from '../src/lib/globalZoneConfiguration.ts';

const zones = [{ name: 'Z1', percentMin: 0, percentMax: 100, color: '#94a3b8' }];
const defaults = {
  cp: 250, maxHR: 190, cpMode: 'estimated', restingHR: 55,
  thresholdRunPaceSecPerKm: 270, criticalSwimSpeedSecPer100m: 110,
  powerZoneDefinitions: zones, hrZoneDefinitions: zones,
};
function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values, writes: 0,
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { this.writes++; values.set(key, value); },
  };
}

test('legacy migration preserves undated values, labels defaults and converts pounds', () => {
  const p = migrateLegacyAthleteProfile({
    cp: 125, manualWPrime: 20000, userWeight: 100, weightUnit: 'lbs',
    multisportThresholds: { restingHR: 48 },
  }, defaults);
  assert.deepEqual(p.records, []);
  assert.equal(p.fallbackTimeZone, null);
  assert.deepEqual(p.fallbacks.cp, { value: 125, provenance: 'legacy' });
  assert.deepEqual(p.fallbacks.manualWPrime, { value: 20000, provenance: 'legacy' });
  assert.deepEqual(p.fallbacks.bodyMassKg, { value: 45.359237, provenance: 'legacy' });
  assert.deepEqual(p.fallbacks.maxHR, { value: 190, provenance: 'default' });
  assert.deepEqual(p.fallbacks.restingHR, { value: 48, provenance: 'legacy' });
  assert.equal(p.fallbacks.manualCP, undefined);
});

test('migration persists once and preserves all original and unrelated keys', () => {
  const storage = memoryStorage({
    veloanalytics_cp: '230', veloanalytics_manual_cp: '240',
    veloanalytics_history: 'opaque-history', veloanalytics_weight_unit: 'kg',
  });
  const first = loadOrMigrateAthleteProfile(storage, defaults);
  const second = loadOrMigrateAthleteProfile(storage, defaults);
  assert.deepEqual(first, second);
  assert.equal(storage.writes, 1);
  assert.equal(storage.getItem('veloanalytics_cp'), '230');
  assert.equal(storage.getItem('veloanalytics_manual_cp'), '240');
  assert.equal(storage.getItem('veloanalytics_history'), 'opaque-history');
  assert.deepEqual(readAthleteProfile(storage), first);
});

test('invalid migration and malformed canonical profile never overwrite stored data', () => {
  for (const initial of [
    { veloanalytics_cp: 'NaN' },
    { veloanalytics_hr_zones: '[' },
    { veloanalytics_max_hr: '0' },
    { [ATHLETE_PROFILE_STORAGE_KEY]: 'invalid', veloanalytics_cp: '230' },
    { [ATHLETE_PROFILE_STORAGE_KEY]: '{"schemaVersion":99}', veloanalytics_cp: '230' },
  ]) {
    const storage = memoryStorage(initial);
    assert.throws(() => loadOrMigrateAthleteProfile(storage, defaults));
    assert.equal(storage.writes, 0);
    assert.deepEqual(Object.fromEntries(storage.values), initial);
  }
});

test('persistence rejects stale expected bytes and validates before writes', () => {
  const storage = memoryStorage();
  const p = loadOrMigrateAthleteProfile(storage, defaults);
  const original = storage.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  const edited = putProfileRecord(p, {
    id: 'cp-one', revision: 1, kind: 'cp', from: '2025-01-01', to: null,
    value: 245, provenance: 'configured',
  });
  writeAthleteProfile(storage, edited, original);
  assert.deepEqual(readAthleteProfile(storage), edited);
  assert.throws(() => writeAthleteProfile(storage, p, original), /changed/);
  assert.throws(() => writeAthleteProfile(storage, {}, storage.getItem(ATHLETE_PROFILE_STORAGE_KEY)));
  assert.equal(storage.writes, 2);
});

test('atomic storage failure and failed readback do not report success', () => {
  const storage = memoryStorage();
  storage.setItem = () => { throw new Error('synthetic quota failure'); };
  assert.throws(() => loadOrMigrateAthleteProfile(storage, defaults), /quota/);
  assert.equal(storage.getItem(ATHLETE_PROFILE_STORAGE_KEY), null);
  storage.setItem = () => {};
  assert.throws(() => loadOrMigrateAthleteProfile(storage, defaults), /verified/);
  assert.equal(storage.getItem(ATHLETE_PROFILE_STORAGE_KEY), null);
});

test('legacy config and versioned config profile restore validate without mutation', () => {
  const v1 = profileFromConfigBundle({ schemaVersion: 1, cp: 225 }, defaults);
  assert.equal(v1.fallbacks.cp.value, 225);
  assert.deepEqual(v1.records, []);
  const p = putProfileRecord(emptyAthleteProfile(), {
    id: 'cp', revision: 1, kind: 'cp', from: '2025-01-01', to: null,
    value: 240, provenance: 'configured',
  });
  const v2 = { schemaVersion: 2, athleteProfile: p, theme: 'dark' };
  assert.deepEqual(profileFromConfigBundle(JSON.parse(JSON.stringify(v2)), defaults), withGlobalZoneConfiguration(p,defaults));
  assert.throws(() => profileFromConfigBundle({ schemaVersion: 99 }, defaults));
  assert.throws(() => profileFromConfigBundle({ schemaVersion: 2, athleteProfile: null }, defaults));
  assert.throws(() => profileFromConfigBundle({ schemaVersion: 1, cp: '250' }, defaults));
});


test('legacy zone gaps and overlaps are retained without treating them as validated dated sets', () => {
  const zones = [
    { name: 'First', percentMin: 0, percentMax: 65, color: '#94a3b8' },
    { name: 'Second', percentMin: 60, percentMax: 80, color: '#22c55e' },
    { name: 'Third', percentMin: 90, percentMax: 100, color: '#ef4444' },
  ];
  const p = migrateLegacyAthleteProfile({ hrZoneDefinitions: zones }, defaults);
  assert.deepEqual(p.fallbacks.hrZoneDefinitions, { value: zones, provenance: 'legacy' });
  assert.throws(() => putProfileRecord(p, {
    id: 'new-zone', revision: 1, kind: 'hrZoneDefinitions', from: '2025-01-01',
    to: null, value: zones, provenance: 'configured',
  }));
});


test('existing dated storage gains stable business versions without modifying original bytes until a verified save', () => {
  const legacy = { ...emptyAthleteProfile(), records: [
    { id: 'late', revision: 4, kind: 'cp', from: '2025-07-01', to: null, value: 265, provenance: 'configured' },
    { id: 'early', revision: 2, kind: 'cp', from: '2025-01-01', to: '2025-07-01', value: 250, provenance: 'configured' },
  ] };
  const raw = JSON.stringify(legacy);
  const storage = memoryStorage({ [ATHLETE_PROFILE_STORAGE_KEY]: raw });
  const migrated = readAthleteProfile(storage, defaults);
  assert.deepEqual(migrated.records.map(r => [r.id, r.version, r.revision]), [['early',1,2], ['late',2,4]]);
  assert.equal(storage.writes, 0);
  assert.equal(storage.getItem(ATHLETE_PROFILE_STORAGE_KEY), raw);
  const corrected = putProfileRecord(migrated, { ...migrated.records[0], revision: 3, value: 255 });
  writeAthleteProfile(storage, corrected, raw);
  assert.deepEqual(readAthleteProfile(storage), corrected);
  assert.deepEqual(profileFromConfigBundle({ schemaVersion: 2, athleteProfile: corrected }, defaults), corrected);
  assert.equal(storage.writes, 1);
});


import { createProfileVersion } from '../src/lib/athleteProfileVersion.ts';
test('same-day superseded intervals survive profile persistence and version-2 restore', () => {
  const p = putProfileRecord(emptyAthleteProfile(), {
    id:'a',kind:'cp',from:'2025-01-01',to:null,revision:1,value:250,provenance:'configured',
  });
  const next = createProfileVersion(p,'a',1,{
    id:'b',kind:'cp',from:'2025-01-01',to:null,revision:1,value:265,provenance:'configured',
  });
  const storage = memoryStorage();
  writeAthleteProfile(storage,next,null);
  assert.deepEqual(readAthleteProfile(storage),next);
  assert.deepEqual(profileFromConfigBundle({schemaVersion:2,athleteProfile:JSON.parse(JSON.stringify(next))},defaults),withGlobalZoneConfiguration(next,defaults));
  assert.equal(next.records[0].from,next.records[0].to);
});


import { baselineEditKey, correctProfileBaseline } from '../src/lib/athleteProfileHistory.ts';
test('corrected baseline values persist and round-trip without adding dated records', () => {
  const initial = loadOrMigrateAthleteProfile(memoryStorage(),defaults);
  const storage = memoryStorage({[ATHLETE_PROFILE_STORAGE_KEY]:JSON.stringify(initial)});
  const original = storage.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  const corrected = correctProfileBaseline(initial,'cp',225,baselineEditKey(initial,'cp'),defaults);
  writeAthleteProfile(storage,corrected,original);
  const loaded = readAthleteProfile(storage);
  assert.deepEqual(loaded,corrected);
  assert.deepEqual(loaded.records,[]);
  assert.deepEqual(loaded.fallbacks.cp,{value:225,provenance:'configured_baseline'});
  assert.deepEqual(profileFromConfigBundle({schemaVersion:2,athleteProfile:loaded},defaults),corrected);
});


import { deleteProfileVersion } from '../src/lib/athleteProfileVersion.ts';
test('sequential versions and continuous dates persist through storage and restore', () => {
  const p=putProfileRecord(emptyAthleteProfile(),{id:'a',kind:'cp',from:'2025-01-01',to:null,revision:1,value:250,provenance:'configured'});
  const next=createProfileVersion(p,'a',1,{id:'b',kind:'cp',from:'2025-07-01',to:null,revision:1,value:265,provenance:'configured'});
  const removed=deleteProfileVersion(next,'b',1);
  const storage=memoryStorage();
  writeAthleteProfile(storage,removed,null);
  assert.deepEqual(readAthleteProfile(storage),removed);
  assert.deepEqual(profileFromConfigBundle({schemaVersion:2,athleteProfile:removed},defaults),withGlobalZoneConfiguration(removed,defaults));
  assert.equal(removed.versionHighWater?.cp,undefined);
  assert.equal(removed.records[0].to,null);
  const newer=createProfileVersion(removed,'a',removed.records[0].revision,{id:'c',kind:'cp',from:'2026-01-01',to:null,revision:1,value:280,provenance:'configured'});
  assert.equal(newer.records[1].version,2);
});


test('legacy gaps are reconciled on read and restore without overwriting the source bytes', () => {
  const raw = JSON.stringify({...emptyAthleteProfile(),records:[
    {id:'a',kind:'cp',from:'2025-01-01',to:'2025-03-01',revision:1,value:220,provenance:'configured'},
    {id:'b',kind:'cp',from:'2025-07-01',to:'2025-08-01',revision:1,value:265,provenance:'configured'},
  ]});
  const storage=memoryStorage({[ATHLETE_PROFILE_STORAGE_KEY]:raw});
  const loaded=readAthleteProfile(storage);
  assert.deepEqual(loaded.records.map(r=>[r.version,r.to,r.revision]),[[1,'2025-07-01',2],[2,null,2]]);
  assert.equal(storage.getItem(ATHLETE_PROFILE_STORAGE_KEY),raw);
  assert.equal(storage.writes,0);
  assert.deepEqual(profileFromConfigBundle({schemaVersion:2,athleteProfile:JSON.parse(raw)},defaults),withGlobalZoneConfiguration(loaded,defaults));
  writeAthleteProfile(storage,loaded,raw);
  assert.deepEqual(readAthleteProfile(storage),loaded);
  assert.equal(storage.writes,1);
});



test('legacy zone-set migration preserves selected ranges and archives dated history in one verified startup write',()=>{
  const baseline=[{name:'Z1',percentMin:0,percentMax:60,color:'#94a3b8'},{name:'Z2',percentMin:60,percentMax:100,color:'#22c55e'}];
  const localDefaults={...defaults,hrZoneDefinitions:baseline};
  const p=migrateLegacyAthleteProfile({},localDefaults);
  const updated=baseline.map((z,i)=>({...z,...(i===0?{percentMax:65}:{percentMin:65})}));
  const legacy=putProfileRecord(p,{id:'legacy-set',kind:'hrZoneDefinitions',from:'2025-01-01',to:null,revision:1,value:updated,provenance:'configured'});
  const raw=JSON.stringify(legacy);
  const storage=memoryStorage({[ATHLETE_PROFILE_STORAGE_KEY]:raw});
  const preview=readAthleteProfile(storage,localDefaults);
  assert.equal(storage.getItem(ATHLETE_PROFILE_STORAGE_KEY),raw);
  const migrated=loadOrMigrateAthleteProfile(storage,localDefaults);
  assert.deepEqual(migrated,preview);
  assert.equal(storage.writes,1);
  assert.equal(migrated.schemaVersion,3);
  assert.deepEqual(migrated.records,[]);
  assert.equal(migrated.zoneVersions,undefined);
  assert.equal(migrated.fallbacks.hrZoneDefinitions.value[0].percentMax,65);
  assert.equal(migrated.fallbacks.hrZoneDefinitions.value[1].percentMax,999);
  assert.deepEqual(migrated.retiredZoneConfiguration.source.records,legacy.records);
  const persisted=storage.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  assert.notEqual(persisted,raw);
  assert.deepEqual(loadOrMigrateAthleteProfile(storage,localDefaults),migrated);
  assert.equal(storage.writes,1);
  const next=saveGlobalZoneConfiguration(migrated,'hrZoneDefinitions',baseline,zoneConfigurationKey(migrated,'hrZoneDefinitions'));
  writeAthleteProfile(storage,next,persisted,localDefaults);
  assert.deepEqual(readAthleteProfile(storage,localDefaults),next);
  assert.deepEqual(profileFromConfigBundle({schemaVersion:2,athleteProfile:next},localDefaults),next);
  assert.throws(()=>profileFromConfigBundle({schemaVersion:2,athleteProfile:{...next,records:legacy.records}},localDefaults),/cannot contain dated zone/);
});
test('prior independent schema-2 history is archived and no longer active',()=>{
  const base=[{name:'Z1',percentMin:0,percentMax:60,color:'#94a3b8'},{name:'Z2',percentMin:60,percentMax:100,color:'#22c55e'}];
  const d={...defaults,hrZoneDefinitions:base};
  const legacy={...migrateLegacyAthleteProfile({},d),schemaVersion:2,zoneVersions:[
    {id:'old',kind:'hrZoneDefinitions',number:2,version:1,revision:1,from:'2025-01-01',to:null,
      value:{name:'Z2',color:'#22c55e',percentMin:65,terminalCap:100,observedUpper:100},provenance:'configured'},
  ]};
  const raw=JSON.stringify(legacy);
  const storage=memoryStorage({[ATHLETE_PROFILE_STORAGE_KEY]:raw});
  const migrated=loadOrMigrateAthleteProfile(storage,d);
  assert.equal(storage.writes,1);
  assert.equal(migrated.schemaVersion,3);
  assert.deepEqual(migrated.retiredZoneConfiguration.source.zoneVersions,legacy.zoneVersions);
  assert.equal(migrated.fallbacks.hrZoneDefinitions.value[0].percentMax,65);
  assert.notEqual(storage.getItem(ATHLETE_PROFILE_STORAGE_KEY),raw);
  assert.deepEqual(readAthleteProfile(storage,d),migrated);
  assert.deepEqual(loadOrMigrateAthleteProfile(storage,d),migrated);
  assert.equal(storage.writes,1);
});


test('failed global migration retains original bytes and does not invent a gap repair',()=>{
  const bad=[{name:'Z1',percentMin:0,percentMax:55,color:'#94a3b8'},
    {name:'Z2',percentMin:60,percentMax:100,color:'#22c55e'}];
  const p=migrateLegacyAthleteProfile({hrZoneDefinitions:bad},defaults);
  const raw=JSON.stringify(p);
  const storage=memoryStorage({[ATHLETE_PROFILE_STORAGE_KEY]:raw});
  assert.throws(()=>loadOrMigrateAthleteProfile(storage,defaults),/preceding upper boundary/);
  assert.equal(storage.writes,0);
  assert.equal(storage.getItem(ATHLETE_PROFILE_STORAGE_KEY),raw);
});

test('explicit fallback activity timezone persists and round-trips without changing physiological or zone history', () => {
  const storage = memoryStorage({ veloanalytics_history: 'opaque-history' });
  const initial = loadOrMigrateAthleteProfile(storage, defaults);
  const dated = putProfileRecord(initial, {
    id: 'timezone-cp', revision: 1, kind: 'cp', from: '2025-07-01', to: null,
    value: 280, provenance: 'configured',
  });
  const before = writeAthleteProfile(storage, dated, storage.getItem(ATHLETE_PROFILE_STORAGE_KEY), defaults);
  const candidate = withFallbackActivityTimeZone(before, ' Australia/Perth ', null);
  assert.deepEqual(candidate, { ...before, fallbackTimeZone: 'Australia/Perth' });
  assert.equal(before.fallbackTimeZone, null);
  const saved = writeAthleteProfile(storage, candidate, storage.getItem(ATHLETE_PROFILE_STORAGE_KEY), defaults);
  assert.deepEqual(loadOrMigrateAthleteProfile(storage, defaults), saved);
  assert.deepEqual(profileFromConfigBundle({ schemaVersion: 2, athleteProfile: saved }, defaults), saved);
  assert.equal(storage.getItem('veloanalytics_history'), 'opaque-history');
  const cleared = withFallbackActivityTimeZone(saved, '  ', 'Australia/Perth');
  assert.deepEqual(cleared, before);
  assert.deepEqual(writeAthleteProfile(storage, cleared, storage.getItem(ATHLETE_PROFILE_STORAGE_KEY), defaults), before);
});

test('invalid or stale activity timezone edits cannot replace the canonical profile', () => {
  const storage = memoryStorage();
  const profile = loadOrMigrateAthleteProfile(storage, defaults);
  const original = storage.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  const writes = storage.writes;
  for (const invalid of ['Not/AZone', '+08:00']) {
    assert.throws(() => withFallbackActivityTimeZone(profile, invalid, null), /valid IANA timezone/);
  }
  assert.throws(() => withFallbackActivityTimeZone(profile, 'UTC', 'Australia/Perth'), /changed/);
  assert.equal(storage.getItem(ATHLETE_PROFILE_STORAGE_KEY), original);
  assert.equal(storage.writes, writes);
});

test('activity timezone options enumerate unique sorted runtime IANA names and UTC', () => {
  const choices = activityTimeZoneOptions(null);
  const expected = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])].filter(isProfileTimeZone).sort();
  assert.deepEqual(choices, expected);
  assert.ok(choices.includes('Australia/Perth'));
  assert.ok(choices.includes('UTC'));
  assert.ok(choices.every(isProfileTimeZone));
  assert.deepEqual(activityTimeZoneOptions('Invalid/Timezone'), choices);
  const alias = 'US/Eastern';
  assert.ok(isProfileTimeZone(alias));
  assert.deepEqual(activityTimeZoneOptions(alias), [...new Set([...choices, alias])].sort());
});

test('activity timezone picklist preserves a valid saved name on a runtime without enumeration', () => {
  const original = Object.getOwnPropertyDescriptor(Intl, 'supportedValuesOf');
  try {
    Object.defineProperty(Intl, 'supportedValuesOf', { value: undefined, configurable: true });
    assert.deepEqual(activityTimeZoneOptions(null), ['UTC']);
    assert.deepEqual(activityTimeZoneOptions('Australia/Perth'), ['Australia/Perth', 'UTC']);
    assert.deepEqual(activityTimeZoneOptions('Invalid/Timezone'), ['UTC']);
  } finally {
    if (original) Object.defineProperty(Intl, 'supportedValuesOf', original);
    else delete Intl.supportedValuesOf;
  }
});
