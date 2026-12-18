import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAthleteProfile, putProfileRecord, resolveProfileValue } from '../src/lib/athleteProfile.ts';
import { correctProfileBaseline, baselineEditKey } from '../src/lib/athleteProfileHistory.ts';
import { normaliseProfileTimeline } from '../src/lib/athleteProfileVersion.ts';
import { migrateSingleReferenceCPProfile } from '../src/lib/referenceCriticalPowerMigrationProjection.ts';
import { ATHLETE_PROFILE_STORAGE_KEY, loadOrMigrateAthleteProfile, readAthleteProfile, writeAthleteProfile, profileFromConfigBundle } from '../src/lib/athleteProfileStorage.ts';
import { planCanonicalConfigRestore, persistConfigRestore } from '../src/lib/configurationRestore.ts';
import { saveGlobalZoneConfiguration, zoneConfigurationKey } from '../src/lib/globalZoneConfiguration.ts';

const zones = [{ name: 'Z1', percentMin: 0, percentMax: 100, color: '#94a3b8' }];
const defaults = { cp: 250, maxHR: 190, cpMode: 'estimated', restingHR: 55,
  thresholdRunPaceSecPerKm: 270, criticalSwimSpeedSecPer100m: 110,
  powerZoneDefinitions: zones, hrZoneDefinitions: zones };
const fallback = (value, provenance = 'legacy') => ({ value, provenance });
const record = (kind, id, from, to, value, version = 1, revision = 1) =>
  ({ kind, id, from, to, value, version, revision, provenance: 'configured' });
const legacy = (schemaVersion = 1) => ({
  schemaVersion, fallbackTimeZone: 'Australia/Perth',
  records: [
    record('cp', 'c0', '2025-01-01', '2025-01-01', 170),
    record('cp', 'c1', '2025-01-01', '2025-02-01', 180, 2),
    record('manualCP', 'o1', '2025-01-01', '2025-02-01', 190, 3, 7),
  ],
  fallbacks: { cp: fallback(125), manualCP: fallback(200), manualWPrime: fallback(18000), cpMode: fallback('manual'),
    powerZoneDefinitions: fallback(zones), hrZoneDefinitions: fallback(zones) },
  versionHighWater: { manualCP: 9 },
});
function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values, writes: 0,
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { this.writes++; values.set(key, value); },
    removeItem(key) { this.writes++; values.delete(key); },
  };
}
const plan = (bundle, current) => planCanonicalConfigRestore(bundle, current, defaults, 'kg', {}, '', v => v, {}, 'single_reference_cp');

test('migration validates original evidence before normalisation and is idempotent', () => {
  const source = legacy();
  const original = structuredClone(source);
  const candidate = migrateSingleReferenceCPProfile(source, defaults, '2025-03-01');
  assert.equal(candidate.schemaVersion, 4);
  assert.deepEqual(candidate.retiredCriticalPower.records, validateAthleteProfile(source).records);
  assert.deepEqual(candidate.retiredCriticalPower.versionHighWater, { manualCP: 9 });
  assert.deepEqual(candidate.retiredCriticalPower.fallbacks.cp, fallback(125));
  assert.deepEqual(candidate.retiredCriticalPower.fallbacks.manualCP, fallback(200));
  assert.equal(candidate.records.find(r => r.id === 'c1').to, null);
  assert.equal(candidate.records.find(r => r.id === 'c0').to, '2025-01-01');
  assert.deepEqual(resolveProfileValue(candidate, 'cp', '2025-01-01').value, 180);
  assert.equal(resolveProfileValue(candidate, 'manualCP', '2025-01-01').value, null);
  assert.equal(candidate.fallbacks.manualCP, undefined);
  assert.throws(() => correctProfileBaseline(candidate, 'manualCP', null, baselineEditKey(candidate, 'manualCP'), defaults), /retired/);
  assert.equal(candidate.fallbacks.manualWPrime.value, 18000);
  assert.deepEqual(migrateSingleReferenceCPProfile(candidate, defaults, '2026-01-01'), candidate);
  assert.deepEqual(normaliseProfileTimeline(candidate), candidate);
  assert.deepEqual(source, original);
});

test('schema 4 fails closed for missing, malformed or misplaced archival evidence and active manualCP', () => {
  const candidate = migrateSingleReferenceCPProfile(legacy(), defaults);
  for (const mutate of [
    p => delete p.retiredCriticalPower,
    p => p.records.push(record('manualCP', 'new', '2025-01-01', null, 210)),
    p => p.fallbacks.manualCP = fallback(210),
    p => p.versionHighWater = { manualCP: 1 },
    p => p.retiredCriticalPower.sourceSchemaVersion = 4,
    p => p.retiredCriticalPower.records.push(structuredClone(p.retiredCriticalPower.records[0])),
    p => p.retiredCriticalPower.records[0].value = 0,
    p => p.retiredCriticalPower.records[0].kind = 'maxHR',
    p => p.retiredCriticalPower.fallbacks.manualCP.value = NaN,
    p => p.retiredCriticalPower.versionHighWater = { bodyMassKg: 1 },
    p => p.schemaVersion = 3,
    p => p.retiredCriticalPower.legacyImports = [{ manualCP: fallback(200, 'default') }],
  ]) {
    const malformed = structuredClone(candidate);
    mutate(malformed);
    assert.throws(() => validateAthleteProfile(malformed));
  }
});

test('opt-in startup writes once, retains raw keys, and preserves archive on ordinary edits', () => {
  const raw = JSON.stringify(legacy());
  const s = storage({ [ATHLETE_PROFILE_STORAGE_KEY]: raw, veloanalytics_manual_cp: '240', unrelated: 'opaque' });
  const profile = loadOrMigrateAthleteProfile(s, defaults, 'single_reference_cp');
  assert.equal(profile.schemaVersion, 4);
  assert.equal(s.writes, 1);
  assert.deepEqual(loadOrMigrateAthleteProfile(s, defaults, 'single_reference_cp'), profile);
  assert.equal(s.writes, 1);
  assert.equal(s.getItem('veloanalytics_manual_cp'), '240');
  assert.equal(s.getItem('unrelated'), 'opaque');
  assert.deepEqual(readAthleteProfile(s, defaults), profile);
  const persisted = s.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  const edited = putProfileRecord(profile, { ...profile.records.find(r => r.id === 'c1'), revision: 3, value: 185 });
  const saved = writeAthleteProfile(s, edited, persisted, defaults);
  assert.deepEqual(saved.retiredCriticalPower, profile.retiredCriticalPower);
  const before = s.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  const corrupted = structuredClone(saved);
  corrupted.retiredCriticalPower.records[0].value = 999;
  assert.throws(() => writeAthleteProfile(s, corrupted, before, defaults), /archive/i);
  assert.throws(() => writeAthleteProfile(s, legacy(), before, defaults), /schema|archive/i);
  assert.equal(s.getItem(ATHLETE_PROFILE_STORAGE_KEY), before);
});

test('legacy startup remains gated and schema 4 cannot silently start a legacy consumer', () => {
  const s = storage({ veloanalytics_manual_cp: '220' });
  const p = loadOrMigrateAthleteProfile(s, defaults);
  assert.equal(p.schemaVersion, 3);
  const upgraded = loadOrMigrateAthleteProfile(s, defaults, 'single_reference_cp');
  assert.equal(upgraded.fallbacks.cp.provenance, 'default');
  assert.equal(upgraded.retiredCriticalPower.fallbacks.manualCP.value, 220);
  assert.throws(() => loadOrMigrateAthleteProfile(s, defaults), /single reference|schema 4/i);
});

test('schema 4 migration persistence failure or stale expected bytes preserves the prior profile', () => {
  const raw = JSON.stringify(legacy());
  const s = storage({ [ATHLETE_PROFILE_STORAGE_KEY]: raw });
  s.setItem = () => { throw new Error('synthetic quota failure'); };
  assert.throws(() => loadOrMigrateAthleteProfile(s, defaults, 'single_reference_cp'), /quota/);
  assert.equal(s.getItem(ATHLETE_PROFILE_STORAGE_KEY), raw);
  s.setItem = () => {};
  assert.throws(() => loadOrMigrateAthleteProfile(s, defaults, 'single_reference_cp'), /verified/);
  assert.equal(s.getItem(ATHLETE_PROFILE_STORAGE_KEY), raw);
  assert.throws(() => writeAthleteProfile(s, migrateSingleReferenceCPProfile(legacy(), defaults), null, defaults), /changed/);
});

test('version-2 bundle round-trip retains both archives and schema 4 global zone edits', () => {
  const source = legacy();
  source.records.push(record('hrZoneDefinitions', 'zones', '2025-01-01', null, zones));
  const candidate = migrateSingleReferenceCPProfile(source, defaults, '2025-03-01');
  assert.ok(candidate.retiredZoneConfiguration);
  const revised = saveGlobalZoneConfiguration(candidate, 'hrZoneDefinitions',
    [{ ...zones[0], color: '#000000' }], zoneConfigurationKey(candidate, 'hrZoneDefinitions'));
  const bundle = { schemaVersion: 2, athleteProfile: JSON.parse(JSON.stringify(revised)), manualCP: 999 };
  assert.deepEqual(profileFromConfigBundle(bundle, defaults, 'single_reference_cp'), revised);
  assert.throws(() => profileFromConfigBundle(bundle, defaults), /single reference|schema 4/i);
  const s = storage();
  persistConfigRestore(s, plan(bundle, candidate));
  assert.deepEqual(readAthleteProfile(s), revised);
  assert.equal(s.getItem('veloanalytics_manual_cp'), null);
});

test('v1 import on schema 4 archives supplied overrides, never activates them, and is repeatable', () => {
  const current = migrateSingleReferenceCPProfile(legacy(), defaults);
  const s = storage({ [ATHLETE_PROFILE_STORAGE_KEY]: JSON.stringify(current), veloanalytics_manual_cp: '999' });
  const bundle = { schemaVersion: 1, cp: 215, manualCP: 230, manualWPrime: 17000 };
  persistConfigRestore(s, plan(bundle, current));
  const next = readAthleteProfile(s);
  assert.equal(next.fallbacks.cp.value, 215);
  assert.equal(next.fallbacks.manualCP, undefined);
  assert.equal(next.fallbacks.manualWPrime.value, 17000);
  assert.deepEqual(next.retiredCriticalPower.records, current.retiredCriticalPower.records);
  assert.deepEqual(next.retiredCriticalPower.fallbacks, current.retiredCriticalPower.fallbacks);
  assert.deepEqual(next.retiredCriticalPower.legacyImports, [{ cp: fallback(215), manualCP: fallback(230) }]);
  persistConfigRestore(s, plan(bundle, next));
  assert.deepEqual(readAthleteProfile(s), next);
  assert.equal(s.getItem('veloanalytics_manual_cp'), '999');
  assert.throws(() => planCanonicalConfigRestore({ schemaVersion: 2, athleteProfile: legacy() }, next, defaults, 'kg', {}, '', v => v, {}), /schema 4/i);
  assert.throws(() => plan({ schemaVersion: 1, manualCP: -1 }, next));
});

test('schema 2 and schema 3 documents preserve their legacy source schema and retired zones', () => {
  const source = { ...legacy(2), zoneVersions: [] };
  const schema2 = migrateSingleReferenceCPProfile(source, defaults, '2025-03-01');
  assert.equal(schema2.retiredCriticalPower.sourceSchemaVersion, 2);
  assert.equal(schema2.zoneVersions, undefined);
  const schema3 = loadOrMigrateAthleteProfile(storage({ [ATHLETE_PROFILE_STORAGE_KEY]: JSON.stringify(source) }), defaults);
  const migrated = migrateSingleReferenceCPProfile(schema3, defaults);
  assert.equal(migrated.retiredCriticalPower.sourceSchemaVersion, 3);
  assert.deepEqual(migrated.retiredCriticalPower.records, schema3.records.filter(r => r.kind === 'cp' || r.kind === 'manualCP'));
  assert.deepEqual(migrateSingleReferenceCPProfile(migrated, defaults), migrated);
});

test('explicit legacy null and malformed nested archive restore do not reactivate or lose evidence', () => {
  const current = migrateSingleReferenceCPProfile(legacy(), defaults);
  const s = storage({ [ATHLETE_PROFILE_STORAGE_KEY]: JSON.stringify(current) });
  persistConfigRestore(s, plan({ schemaVersion: 1, manualCP: null }, current));
  const restored = readAthleteProfile(s);
  assert.deepEqual(restored.retiredCriticalPower.legacyImports, [{ manualCP: null }]);
  assert.equal(restored.fallbacks.manualCP, undefined);
  const corrupted = structuredClone(restored);
  corrupted.retiredCriticalPower.records[0].to = '1900-01-01';
  assert.throws(() => plan({ schemaVersion: 2, athleteProfile: corrupted }, restored));
  assert.deepEqual(readAthleteProfile(s), restored);
});

test('schema 4 coordinated restore rolls back the canonical archive on failure', () => {
  const current = migrateSingleReferenceCPProfile(legacy(), defaults);
  const raw = JSON.stringify(current);
  const s = storage({ [ATHLETE_PROFILE_STORAGE_KEY]: raw, veloanalytics_theme: 'light' });
  const entries = plan({ schemaVersion: 1, cp: 220, manualCP: 230, theme: 'dark' }, current);
  const originalSet = s.setItem;
  s.setItem = function (key, value) {
    if (key === ATHLETE_PROFILE_STORAGE_KEY && value !== raw) throw new Error('synthetic quota failure');
    originalSet.call(this, key, value);
  };
  assert.throws(() => persistConfigRestore(s, entries), /prior values retained/);
  assert.equal(s.getItem(ATHLETE_PROFILE_STORAGE_KEY), raw);
  assert.equal(s.getItem('veloanalytics_theme'), 'light');
});

test('ordinary application startup and restore explicitly select the same schema-4 policy without an origin gate', async () => {
  const {readFileSync}=await import('node:fs');
  const startup=readFileSync(new URL('../src/hooks/useCanonicalAthleteSettings.ts',import.meta.url),'utf8');
  const shared=readFileSync(new URL('../src/hooks/useSharedSettings.ts',import.meta.url),'utf8');
  assert.match(startup,/const profilePolicy: AthleteProfilePolicy = 'single_reference_cp';/);
  assert.match(startup,/loadOrMigrateAthleteProfile\(localStorage, defaults, profilePolicy\)/);
  assert.doesNotMatch(startup,/VITE_SINGLE_REFERENCE_CP_PROFILE|va-ath-027-synthetic-desktop|location\.(?:hostname|protocol)/);
  assert.match(shared,/normalizeAiSettings, DEFAULT_PMC_INCLUDED_SPORTS, canonical\.profilePolicy/);
});
