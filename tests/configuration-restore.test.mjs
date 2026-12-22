import test from 'node:test';
import assert from 'node:assert/strict';
import { planLegacyConfigRestore, planCanonicalConfigRestore, persistConfigRestore } from '../src/lib/configurationRestore.ts';

import { emptyAthleteProfile, putProfileRecord } from '../src/lib/athleteProfile.ts';
import { ATHLETE_PROFILE_STORAGE_KEY } from '../src/lib/athleteProfileStorage.ts';
import { withGlobalZoneConfiguration } from '../src/lib/globalZoneConfiguration.ts';
import { CADENCE_ZONES_STORAGE_KEY } from '../src/lib/cadenceZones.ts';

const zones = [{ name: 'Z1', percentMin: 0, percentMax: 100, color: '#94a3b8' }];
const defaults = {
  cp: 250, maxHR: 190, cpMode: 'estimated', restingHR: 55,
  thresholdRunPaceSecPerKm: 270, criticalSwimSpeedSecPer100m: 110,
  powerZoneDefinitions: zones, hrZoneDefinitions: zones,
};
const plan = (input) => planLegacyConfigRestore(input, defaults,
  { syncActivities: true, apiKey: 'synthetic-old' }, 'synthetic-old', value => value, { cycling: true });
function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values, getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
  };
}

test('restore plans before mutation and preserves absent keys, null overrides and unrelated data', () => {
  const s = storage({ veloanalytics_manual_cp: '222', unrelated: 'preserved', veloanalytics_cp: '200' });
  const entries = plan({ schemaVersion: 1, cp: 245, manualCP: null, theme: 'dark' });
  assert.equal(s.getItem('veloanalytics_cp'), '200');
  persistConfigRestore(s, entries);
  assert.equal(s.getItem('veloanalytics_cp'), '245');
  assert.equal(s.getItem('veloanalytics_manual_cp'), null);
  assert.equal(s.getItem('veloanalytics_theme'), 'dark');
  assert.equal(s.getItem('unrelated'), 'preserved');
});

test('malformed and unsupported profile bundles fail before any storage action', () => {
  for (const input of [
    { schemaVersion: 1, cp: 0, theme: 'dark' },
    { schemaVersion: 1, maxHR: '190' },
    { schemaVersion: 1, cp: 240, garminApiKey: {} },
    { schemaVersion: 1, cp: 240, equipment: [] },
    { schemaVersion: 1, cp: 240, athleteProfile: {} },
    { schemaVersion: 2, athleteProfile: {} },
    { schemaVersion: 99, cp: 240 },
    { schemaVersion: 1 },
  ]) assert.throws(() => plan(input));
});

test('full archive restores catalogue and legacy settings without touching original data keys', () => {
  const s = storage({ original: 'opaque', veloanalytics_history: '[]' });
  const history = [{ id: 'synthetic', date: '2025-01-01' }];
  persistConfigRestore(s, plan({ schemaVersion: 1, backupType: 'full_vault_archive', history, cp: 240 }));
  assert.deepEqual(JSON.parse(s.getItem('veloanalytics_history')), history);
  assert.equal(s.getItem('original'), 'opaque');
  assert.equal(s.getItem('veloanalytics_cp'), '240');
});

test('Garmin precedence and token invalidation are preserved without network access', () => {
  const s = storage({ veloanalytics_garmin_api_key: 'synthetic-old', veloanalytics_garmin_cached_token: 'opaque' });
  persistConfigRestore(s, plan({ schemaVersion: 1, garminApiKey: 'synthetic-top', garminSettings: { apiKey: ' synthetic-new ', syncHrv: false } }));
  assert.equal(s.getItem('veloanalytics_garmin_api_key'), 'synthetic-new');
  assert.equal(s.getItem('veloanalytics_garmin_cached_token'), null);
  assert.deepEqual(JSON.parse(s.getItem('veloanalytics_garmin_settings')), {
    syncActivities: true, apiKey: 'synthetic-new', syncHrv: false,
  });
});

test('a failed write rolls back touched keys and does not expose imported values', () => {
  const s = storage({ veloanalytics_cp: '200', veloanalytics_theme: 'light' });
  const originalWrite = s.setItem;
  s.setItem = (key, value) => {
    if (key === 'veloanalytics_theme' && value === 'dark') throw new Error('synthetic-private-value');
    originalWrite(key, value);
  };
  assert.throws(() => persistConfigRestore(s, plan({ schemaVersion: 1, cp: 245, theme: 'dark' })), /prior values retained/);
  assert.equal(s.getItem('veloanalytics_cp'), '200');
  assert.equal(s.getItem('veloanalytics_theme'), 'light');
});

test('verification failures roll back and failed rollback is distinguished', () => {
  const s = storage({ veloanalytics_cp: '200' });
  const originalWrite = s.setItem;
  s.setItem = (key, value) => {
    if (key === 'veloanalytics_theme') return;
    originalWrite(key, value);
  };
  assert.throws(() => persistConfigRestore(s, plan({ schemaVersion: 1, cp: 245, theme: 'dark' })), /prior values retained/);
  assert.equal(s.getItem('veloanalytics_cp'), '200');
  s.setItem = (key, value) => {
    if (key === 'veloanalytics_theme' || (key === 'veloanalytics_cp' && value === '200')) return;
    originalWrite(key, value);
  };
  assert.throws(() => persistConfigRestore(s, plan({ schemaVersion: 1, cp: 245, theme: 'dark' })), /rollback could not be verified/);
});


test('legacy keyed metric snapshots retain their original shape', () => {
  const s = storage();
  const metrics = { synthetic: { cp: 240 } };
  persistConfigRestore(s, plan({ schemaVersion: 1, metrics }));
  assert.deepEqual(JSON.parse(s.getItem('veloanalytics_metrics_snapshots')), metrics);
});

const canonicalPlan = (input, current) => planCanonicalConfigRestore(input, current, defaults, 'kg',
  { syncActivities: true, apiKey: '' }, '', value => value, { cycling: true });
test('optional cadence ranges round-trip, preserve old bundles and roll back failed combined writes', () => {
  const profile = withGlobalZoneConfiguration(emptyAthleteProfile(), defaults, '2025-01-01');
  const cadenceZones = [{ name: 'Steady', minimumRpm: 0, color: '#44aaff' }];
  const s = storage({ [CADENCE_ZONES_STORAGE_KEY]: JSON.stringify(cadenceZones) });
  const oldBundle = { schemaVersion: 2, athleteProfile: profile };
  assert.equal(canonicalPlan(oldBundle, profile).some(([key]) => key === CADENCE_ZONES_STORAGE_KEY), false);
  persistConfigRestore(s, canonicalPlan({ ...oldBundle, cadenceZones: [] }, profile));
  assert.equal(s.getItem(CADENCE_ZONES_STORAGE_KEY), '[]');
  persistConfigRestore(s, canonicalPlan({ ...oldBundle, cadenceZones }, profile));
  assert.deepEqual(JSON.parse(s.getItem(CADENCE_ZONES_STORAGE_KEY)), cadenceZones);
  assert.throws(() => canonicalPlan({ ...oldBundle, cadenceZones: [{ ...cadenceZones[0], minimumRpm: 1 }] }, profile), /Cadence zones/);

  const priorProfile = s.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  const normalWrite = s.setItem;
  s.setItem = (key, value) => {
    if (key === CADENCE_ZONES_STORAGE_KEY) throw new Error('Synthetic failed write');
    normalWrite(key, value);
  };
  const updatedProfile = putProfileRecord(profile, {
    id: 'cadence-test-cp', kind: 'cp', from: '2025-01-01', to: null, value: 225, revision: 1, provenance: 'configured',
  });
  assert.throws(() => persistConfigRestore(s, canonicalPlan({
    ...oldBundle, athleteProfile: updatedProfile, cadenceZones: [],
  }, profile)), /prior values retained/);
  assert.equal(s.getItem(ATHLETE_PROFILE_STORAGE_KEY), priorProfile);
  assert.deepEqual(JSON.parse(s.getItem(CADENCE_ZONES_STORAGE_KEY)), cadenceZones);
});

const datedProfile = () => putProfileRecord(emptyAthleteProfile(), {
  id: 'cp-a', kind: 'cp', from: '2025-01-01', to: null, value: 220, revision: 1, provenance: 'configured',
});
test('v1 restore updates only supplied fallbacks and preserves dated history and legacy source keys', () => {
  const profile = datedProfile();
  const s = storage({ [ATHLETE_PROFILE_STORAGE_KEY]: JSON.stringify(profile), veloanalytics_cp: '180', unrelated: 'preserved' });
  persistConfigRestore(s, canonicalPlan({ schemaVersion: 1, cp: 240 }, profile));
  const restored = JSON.parse(s.getItem(ATHLETE_PROFILE_STORAGE_KEY));
  assert.deepEqual(restored.records, profile.records);
  assert.deepEqual(restored.fallbacks.cp, { value: 240, provenance: 'legacy' });
  assert.equal(s.getItem('veloanalytics_cp'), '180');
  assert.equal(s.getItem('unrelated'), 'preserved');
});
test('v2 profile-only export round-trips and invalid input does not mutate storage', () => {
  const profile = withGlobalZoneConfiguration(datedProfile(),defaults,'2025-07-01');
  const s = storage({ unrelated: 'preserved' });
  persistConfigRestore(s, canonicalPlan({ schemaVersion: 2, athleteProfile: profile }, emptyAthleteProfile()));
  assert.deepEqual(JSON.parse(s.getItem(ATHLETE_PROFILE_STORAGE_KEY)), withGlobalZoneConfiguration(profile,defaults));
  assert.throws(() => canonicalPlan({ schemaVersion: 2, athleteProfile: { schemaVersion: 99 } }, profile));
  assert.deepEqual(JSON.parse(s.getItem(ATHLETE_PROFILE_STORAGE_KEY)), withGlobalZoneConfiguration(profile,defaults));
  assert.equal(s.getItem('unrelated'), 'preserved');
});

test('general and Metric Analysis smoothing restore independently with bounded supported values', () => {
  const profile = withGlobalZoneConfiguration(datedProfile(), defaults, '2025-07-01');
  const s = storage({ veloanalytics_smoothing: '3', veloanalytics_metric_smoothing: '10' });
  const restore = input => canonicalPlan({ schemaVersion: 2, athleteProfile: profile, ...input }, profile);
  persistConfigRestore(s, restore({ smoothingWindow: 60, metricSmoothingWindow: 30 }));
  assert.equal(s.getItem('veloanalytics_smoothing'), '60');
  assert.equal(s.getItem('veloanalytics_metric_smoothing'), '30');
  persistConfigRestore(s, restore({ smoothingWindow: 17 }));
  assert.equal(s.getItem('veloanalytics_smoothing'), '17');
  assert.equal(s.getItem('veloanalytics_metric_smoothing'), '30');
  persistConfigRestore(s, restore({ metricSmoothingWindow: 1 }));
  assert.equal(s.getItem('veloanalytics_smoothing'), '17');
  assert.equal(s.getItem('veloanalytics_metric_smoothing'), '1');
  for (const value of [0, 61, 1.5, '60', null]) assert.throws(() => restore({ smoothingWindow: value }), /smoothingWindow/);
  for (const value of [0, 61, 2, '30', null]) assert.throws(() => restore({ metricSmoothingWindow: value }), /metricSmoothingWindow/);
});
