import { dynamicsVisibilityKeys, isDynamicsVisibility } from './cyclingDynamicsPreferences.ts';
import { ATHLETE_PROFILE_STORAGE_KEY, migrateLegacyAthleteProfile, profileFromConfigBundle, prepareAthleteProfile } from './athleteProfileStorage.ts';
import { validateAthleteProfile } from './athleteProfile.ts';
import { globalZoneRanges } from './globalZoneConfiguration.ts';
import type { AthleteProfile, ProfileKind, RetiredCPImport } from './athleteProfile.ts';
import type { AthleteProfilePolicy, LegacyProfileDefaults } from './athleteProfileStorage.ts';
import { CADENCE_ZONES_STORAGE_KEY, validateCadenceZones } from './cadenceZones.ts';

export type RestoreStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type RestoreEntry = readonly [key: string, value: string | null];
const GARMIN_KEY = 'veloanalytics_garmin_api_key';
const GARMIN_SETTINGS = 'veloanalytics_garmin_settings';
const GARMIN_TOKEN = 'veloanalytics_garmin_cached_token';

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(field: string): never {
  // Field names only: never put imported values or credentials in diagnostics.
  throw new Error('Invalid configuration field: ' + field);
}

const scalarFields = {
  cp: 'veloanalytics_cp',
  autoUpdateCP: 'veloanalytics_autoupdate_cp',
  manualCP: 'veloanalytics_manual_cp',
  manualWPrime: 'veloanalytics_manual_wprime',
  userWeight: 'veloanalytics_user_weight',
  weightUnit: 'veloanalytics_weight_unit',
  enableVirtualPower: 'veloanalytics_virtual_power',
  activeBikeId: 'veloanalytics_active_bike_id',
  maxHR: 'veloanalytics_max_hr',
  theme: 'veloanalytics_theme',
  smoothingWindow: 'veloanalytics_smoothing',
  metricSmoothingWindow: 'veloanalytics_metric_smoothing',
  cpMode: 'veloanalytics_cp_mode',
} as const;

const arrayFields = {
  equipment: 'veloanalytics_equipment',
  powerZoneDefinitions: 'veloanalytics_power_zones',
  hrZoneDefinitions: 'veloanalytics_hr_zones',
  sleepHistory: 'veloanalytics_sleep_history',
  hrvHistory: 'veloanalytics_hrv_history',
  strengthTemplates: 'veloanalytics_strength_templates',
  history: 'veloanalytics_history',
} as const;

/**
 * Plan the existing v1 configuration restore without touching storage.
 * Profile fields are checked as a whole first. Do not activate a v2 profile
 * before the application has an authoritative temporal settings consumer.
 * Unspecified fields retain their prior persisted values.
 */
export function planLegacyConfigRestore(
  input: unknown, defaults: LegacyProfileDefaults,
  currentGarminSettings: Record<string, unknown>,
  currentGarminKey: string,
  normaliseAi: (value: Record<string, unknown>) => unknown,
  defaultPmcSports: Record<string, boolean>,
  allowEmpty = false,
): RestoreEntry[] {
  if (!object(input) || input.schemaVersion !== 1 ||
    (input.backupType !== undefined && input.backupType !== 'config_bundle' &&
      input.backupType !== 'full_vault_archive')) {
    throw new Error('Invalid or unsupported configuration bundle');
  }
  // Reject v2 data hidden inside a v1 wrapper rather than discarding history.
  if (input.athleteProfile !== undefined) throw new Error('Unsupported athlete profile bundle');
  migrateLegacyAthleteProfile(input, defaults);
  const entries = new Map<string, string | null>();
  for (const [field, key] of Object.entries(scalarFields)) {
    const value = input[field];
    if (value === undefined) continue;
    if (field === 'autoUpdateCP' || field === 'enableVirtualPower') {
      if (typeof value !== 'boolean') invalid(field);
    } else if (field === 'theme') {
      if (value !== 'light' && value !== 'dark') invalid(field);
    } else if (field === 'cpMode') {
      if (value !== 'manual' && value !== 'estimated') invalid(field);
    } else if (field === 'weightUnit') {
      if (value !== 'kg' && value !== 'lbs') invalid(field);
    } else if (field === 'activeBikeId') {
      if (typeof value !== 'string' || !value.trim()) invalid(field);
    } else if (value === null && ['manualCP', 'manualWPrime', 'userWeight'].includes(field)) {
      entries.set(key, null);
      continue;
    } else if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      invalid(field);
    }
    if (field === 'smoothingWindow' && (!Number.isInteger(value) || Number(value) > 60)) invalid(field);
    if (field === 'metricSmoothingWindow' && ![1, 3, 10, 30, 60].includes(Number(value))) invalid(field);
    entries.set(key, String(value));
  }
  for (const [field, key] of Object.entries(dynamicsVisibilityKeys)) {
    const value = input[field];
    if (value === undefined) continue;
    if (!isDynamicsVisibility(value)) invalid(field);
    entries.set(key, value);
  }
  for (const [field, key] of Object.entries(arrayFields)) {
    const value = input[field];
    if (value === undefined) continue;
    if (!Array.isArray(value)) invalid(field);
    if (field === 'equipment') {
      const ids = new Set<string>();
      for (const bike of value) {
        if (!object(bike) || typeof bike.id !== 'string' || !bike.id ||
          ids.has(bike.id) || typeof bike.name !== 'string' ||
          typeof bike.bikeWeight !== 'number' || !Number.isFinite(bike.bikeWeight) ||
          bike.bikeWeight <= 0 || typeof bike.startingMileage !== 'number' ||
          !Number.isFinite(bike.startingMileage) || bike.startingMileage < 0) invalid(field);
        ids.add(bike.id);
      }
      if (ids.size === 0 || (input.activeBikeId !== undefined && !ids.has(String(input.activeBikeId)))) invalid(field);
    }
    entries.set(key, JSON.stringify(value));
  }
  // Older full archives may carry metrics snapshots as an array or keyed object.
  if (input.metrics !== undefined) {
    if (!Array.isArray(input.metrics) && !object(input.metrics)) invalid('metrics');
    entries.set('veloanalytics_metrics_snapshots', JSON.stringify(input.metrics));
  }
  if (input.multisportThresholds !== undefined) {
    if (!object(input.multisportThresholds)) invalid('multisportThresholds');
    entries.set('veloanalytics_multisport_thresholds', JSON.stringify({
      restingHR: defaults.restingHR,
      thresholdRunPaceSecPerKm: defaults.thresholdRunPaceSecPerKm,
      criticalSwimSpeedSecPer100m: defaults.criticalSwimSpeedSecPer100m,
      ...input.multisportThresholds,
    }));
  }
  if (input.pmcIncludedSports !== undefined) {
    if (!object(input.pmcIncludedSports) ||
      Object.values(input.pmcIncludedSports).some(v => typeof v !== 'boolean')) invalid('pmcIncludedSports');
    entries.set('veloanalytics_pmc_included_sports', JSON.stringify({
      ...defaultPmcSports, ...input.pmcIncludedSports,
    }));
  }
  if (input.aiSettings !== undefined) {
    if (!object(input.aiSettings)) invalid('aiSettings');
    entries.set('veloanalytics_ai_settings', JSON.stringify(normaliseAi(structuredClone(input.aiSettings))));
  }
  // Match the original restore ordering: nested Garmin key overrides top-level key.
  if (input.garminApiKey !== undefined && typeof input.garminApiKey !== 'string') invalid('garminApiKey');
  const garminInput = input.garminSettings;
  const garmin: Record<string, unknown> | undefined = garminInput === undefined
    ? undefined
    : object(garminInput) ? garminInput : invalid('garminSettings');
  const nestedKey = garmin?.apiKey;
  if (nestedKey !== undefined && typeof nestedKey !== 'string') invalid('garminSettings.apiKey');
  const key = nestedKey ?? input.garminApiKey;
  if (typeof key === 'string') {
    const trimmed = key.trim();
    entries.set(GARMIN_KEY, trimmed || null);
    // A cached token issued to a different key must not survive restore.
    if (!trimmed || trimmed !== currentGarminKey) entries.set(GARMIN_TOKEN, null);
  }
  if (garmin !== undefined) {
    for (const field of ['syncActivities', 'syncSleep', 'syncHrv', 'syncHealth', 'autoSyncOnLaunch']) {
      if (garmin[field] !== undefined && typeof garmin[field] !== 'boolean') invalid('garminSettings.' + field);
    }
    for (const field of ['activityLimit', 'healthDaysBack', 'lastSyncTimestamp']) {
      const value = garmin[field];
      if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) {
        invalid('garminSettings.' + field);
      }
    }
    if (garmin.syncedSports !== undefined &&
      (!object(garmin.syncedSports) || Object.values(garmin.syncedSports).some(v => typeof v !== 'boolean'))) {
      invalid('garminSettings.syncedSports');
    }
    entries.set(GARMIN_SETTINGS, JSON.stringify({
      ...currentGarminSettings, ...garmin,
      apiKey: typeof key === 'string' ? key.trim() : currentGarminKey,
    }));
  }
  if (entries.size === 0 && !allowEmpty) throw new Error('Configuration contains no recognised settings');
  return [...entries];
}

/**
 * Write and verify synchronously before the caller reloads. Roll back only
 * touched keys after a failure, verifying the rollback. localStorage provides
 * atomic individual writes, not a multi-key or cross-tab transaction.
 */
export function persistConfigRestore(storage: RestoreStorage, entries: readonly RestoreEntry[]): void {
  const previous = new Map<string, string | null>();
  for (const [key] of entries) {
    if (previous.has(key)) throw new Error('Duplicate configuration restore key');
    previous.set(key, storage.getItem(key));
  }
  const touched: string[] = [];
  const write = (key: string, value: string | null) => {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
    if (storage.getItem(key) !== value) throw new Error('Configuration storage verification failed');
  };
  try {
    for (const [key, value] of entries) {
      if (storage.getItem(key) !== previous.get(key)) throw new Error('Configuration changed during restore');
      if (value === previous.get(key)) continue;
      touched.push(key);
      write(key, value);
    }
    for (const [key, value] of entries) {
      if (storage.getItem(key) !== value) throw new Error('Configuration storage verification failed');
    }
  } catch {
    let rollbackFailed = false;
    for (const key of touched.reverse()) {
      try {
        const attempted = entries.find(entry => entry[0] === key)![1];
        const current = storage.getItem(key);
        const before = previous.get(key)!;
        if (current === before) continue;
        // Do not overwrite an independently changed value.
        if (current !== attempted) { rollbackFailed = true; continue; }
        write(key, before);
      } catch {
        rollbackFailed = true;
      }
    }
    if (rollbackFailed) throw new Error('Configuration restore failed; rollback could not be verified');
    throw new Error('Configuration restore failed; prior values retained');
  }
}


/** Plan canonical configuration restoration in the same verified storage operation.
 * V1 imports merge supplied undated fallbacks only; they cannot erase dated records.
 * V2 explicitly restores a complete validated profile. Legacy profile storage keys
 * are preserved as migration evidence and never become a second authority.
 */
export function planCanonicalConfigRestore(
  input: unknown, current: AthleteProfile, defaults: LegacyProfileDefaults,
  currentWeightUnit: 'kg' | 'lbs',
  currentGarminSettings: Record<string, unknown>, currentGarminKey: string,
  normaliseAi: (value: Record<string, unknown>) => unknown,
  defaultPmcSports: Record<string, boolean>,
  policy: AthleteProfilePolicy = 'legacy_global_zones',
): RestoreEntry[] {
  if (!object(input) || (input.schemaVersion !== 1 && input.schemaVersion !== 2)) {
    throw new Error('Invalid or unsupported configuration bundle');
  }
  if (current.schemaVersion === 4 && policy !== 'single_reference_cp') {
    throw new Error('Schema 4 requires the single reference CP policy');
  }
  let profile: AthleteProfile;
  if (input.schemaVersion === 2) {
    profile = profileFromConfigBundle(input, defaults, policy);
  } else {
    if (input.athleteProfile !== undefined) throw new Error('Unsupported athlete profile bundle');
    const legacy = migrateLegacyAthleteProfile({
      ...input, weightUnit: input.weightUnit ?? currentWeightUnit,
    }, defaults);
    const global = prepareAthleteProfile(current, defaults, policy);
    const fallbacks = { ...global.fallbacks };
    const update = (kind: ProfileKind, supplied: boolean) => {
      if (!supplied) return;
      const value = legacy.fallbacks[kind];
      if (value === undefined) delete fallbacks[kind];
      else if (kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions') {
        const zones = legacy.fallbacks[kind]?.value ?? defaults[kind];
        Object.assign(fallbacks, { [kind]: { value: globalZoneRanges(kind, zones), provenance: 'configured_baseline' } });
      } else Object.assign(fallbacks, { [kind]: value });
    };
    for (const kind of ['cp', 'maxHR', 'cpMode', 'manualCP', 'manualWPrime', 'powerZoneDefinitions', 'hrZoneDefinitions'] as const) {
      if (global.schemaVersion !== 4 || kind !== 'manualCP') update(kind, input[kind] !== undefined);
    }
    update('bodyMassKg', input.userWeight !== undefined);
    const thresholds = input.multisportThresholds;
    if (object(thresholds)) {
      for (const kind of ['restingHR', 'thresholdRunPaceSecPerKm', 'criticalSwimSpeedSecPer100m'] as const) {
        update(kind, thresholds[kind] !== undefined);
      }
    }
    let retiredCriticalPower = global.retiredCriticalPower;
    // A legacy import may contain an override. In schema 4 it is evidence
    // only (including an explicit null); retain distinct imported values
    // without inventing dates or changing the original migration archive.
    if (global.schemaVersion === 4 && retiredCriticalPower && input.manualCP !== undefined) {
      const entry: RetiredCPImport = {
        ...(input.cp !== undefined ? { cp: legacy.fallbacks.cp } : {}),
        manualCP: legacy.fallbacks.manualCP ?? null,
      };
      const imports = retiredCriticalPower.legacyImports ?? [];
      if (!imports.some(item => JSON.stringify(item) === JSON.stringify(entry))) {
        retiredCriticalPower = { ...retiredCriticalPower, legacyImports: [...imports, entry] };
      }
    }
    profile = validateAthleteProfile({ ...global, fallbacks, ...(retiredCriticalPower ? { retiredCriticalPower } : {}) });
  }
  const legacyInput: Record<string, unknown> = { ...input, schemaVersion: 1 };
  delete legacyInput.athleteProfile;
  // Ignore redundant compatibility projections in a v2 archive.
  const profileFields = ['cp', 'maxHR', 'cpMode', 'manualCP', 'manualWPrime', 'userWeight',
    'powerZoneDefinitions', 'hrZoneDefinitions', 'multisportThresholds'];
  if (input.schemaVersion === 2) for (const field of profileFields) delete legacyInput[field];
  const excludedKeys = new Set([
    'veloanalytics_cp', 'veloanalytics_max_hr', 'veloanalytics_cp_mode',
    'veloanalytics_manual_cp', 'veloanalytics_manual_wprime', 'veloanalytics_user_weight',
    'veloanalytics_power_zones', 'veloanalytics_hr_zones', 'veloanalytics_multisport_thresholds',
  ]);
  const legacyEntries = planLegacyConfigRestore(legacyInput, defaults, currentGarminSettings,
    currentGarminKey, normaliseAi, defaultPmcSports, input.schemaVersion === 2);
  const entries: RestoreEntry[] = [...legacyEntries.filter(([key]) => !excludedKeys.has(key)),
    [ATHLETE_PROFILE_STORAGE_KEY, JSON.stringify(profile)]];
  if (input.schemaVersion === 2 && Object.hasOwn(input, 'cadenceZones')) {
    entries.push([CADENCE_ZONES_STORAGE_KEY, JSON.stringify(validateCadenceZones(input.cadenceZones))]);
  }
  return entries;
}
