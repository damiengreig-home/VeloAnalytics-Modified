import {
  bodyMassToKg, emptyAthleteProfile, validateAthleteProfile,
} from './athleteProfile.ts';
import type { AthleteProfile, ProfileValues } from './athleteProfile.ts';
import { normaliseProfileTimeline } from './athleteProfileVersion.ts';
import { withGlobalZoneConfiguration } from './globalZoneConfiguration.ts';
import { migrateSingleReferenceCPProfile, retireCriticalPowerEvidence } from './referenceCriticalPowerMigrationProjection.ts';

export type AthleteProfilePolicy = 'legacy_global_zones' | 'single_reference_cp';

/** Keep activation explicit until all calculation and receipt consumers are
 * migrated. A legacy consumer must not silently open a schema-4 profile. */
export function prepareAthleteProfile(input: unknown, defaults: LegacyProfileDefaults,
  policy: AthleteProfilePolicy = 'legacy_global_zones'): AthleteProfile {
  if (policy === 'single_reference_cp') return migrateSingleReferenceCPProfile(input, defaults);
  const validated = normaliseProfileTimeline(input);
  if (validated.schemaVersion === 4) throw new Error('Schema 4 requires the single reference CP policy');
  return withGlobalZoneConfiguration(validated, defaults);
}

export const ATHLETE_PROFILE_STORAGE_KEY = 'veloanalytics_athlete_profile';
export type ProfileStorage = Pick<Storage, 'getItem' | 'setItem'>;
export type LegacyProfileDefaults = Pick<ProfileValues,
  'cp' | 'maxHR' | 'cpMode' | 'powerZoneDefinitions' | 'hrZoneDefinitions' |
  'restingHR' | 'thresholdRunPaceSecPerKm' | 'criticalSwimSpeedSecPer100m'>;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Translate only the existing physiological configuration. Legacy data has no
 * effective date, even when its numerical value equals an application default.
 * Do not invent intervals or modify the legacy source.
 */
export function migrateLegacyAthleteProfile(
  config: unknown, defaults: LegacyProfileDefaults,
): AthleteProfile {
  if (!object(config)) throw new Error('Invalid legacy athlete configuration');
  const thresholds = config.multisportThresholds;
  if (thresholds !== undefined && !object(thresholds)) {
    throw new Error('Invalid legacy multisport thresholds');
  }
  const fallbackValues: Record<string, unknown> = {};
  for (const kind of [
    'cp', 'maxHR', 'cpMode', 'powerZoneDefinitions', 'hrZoneDefinitions',
  ] as const) {
    const present = config[kind] !== undefined;
    fallbackValues[kind] = {
      value: present ? config[kind] : defaults[kind],
      provenance: present ? 'legacy' : 'default',
    };
  }
  for (const kind of [
    'restingHR', 'thresholdRunPaceSecPerKm', 'criticalSwimSpeedSecPer100m',
  ] as const) {
    const value = thresholds?.[kind];
    fallbackValues[kind] = {
      value: value === undefined ? defaults[kind] : value,
      provenance: value === undefined ? 'default' : 'legacy',
    };
  }
  for (const kind of ['manualCP', 'manualWPrime'] as const) {
    if (config[kind] !== undefined && config[kind] !== null) {
      fallbackValues[kind] = { value: config[kind], provenance: 'legacy' };
    }
  }
  if (config.userWeight !== undefined && config.userWeight !== null) {
    const unit = config.weightUnit === undefined ? 'kg' : config.weightUnit;
    if (typeof config.userWeight !== 'number' || (unit !== 'kg' && unit !== 'lbs')) {
      throw new Error('Invalid legacy body mass');
    }
    fallbackValues.bodyMassKg = {
      value: bodyMassToKg(config.userWeight, unit), provenance: 'legacy',
    };
  }
  return validateAthleteProfile({ ...emptyAthleteProfile(), fallbacks: fallbackValues });
}

const numericKeys = {
  cp: 'veloanalytics_cp',
  maxHR: 'veloanalytics_max_hr',
  manualCP: 'veloanalytics_manual_cp',
  manualWPrime: 'veloanalytics_manual_wprime',
  userWeight: 'veloanalytics_user_weight',
} as const;
const textKeys = {
  cpMode: 'veloanalytics_cp_mode',
  weightUnit: 'veloanalytics_weight_unit',
} as const;
const jsonKeys = {
  powerZoneDefinitions: 'veloanalytics_power_zones',
  hrZoneDefinitions: 'veloanalytics_hr_zones',
  multisportThresholds: 'veloanalytics_multisport_thresholds',
} as const;

/** Read the verified legacy keys without deleting, correcting or writing them. */
export function readLegacyAthleteConfig(storage: ProfileStorage): Record<string, unknown> {
  const config: Record<string, unknown> = {};
  for (const [kind, key] of Object.entries(numericKeys)) {
    const raw = storage.getItem(key);
    if (raw !== null) {
      if (!raw.trim() || !Number.isFinite(Number(raw))) {
        throw new Error('Invalid legacy numeric setting: ' + kind);
      }
      config[kind] = Number(raw);
    }
  }
  for (const [kind, key] of Object.entries(textKeys)) {
    const raw = storage.getItem(key);
    if (raw !== null) config[kind] = raw;
  }
  for (const [kind, key] of Object.entries(jsonKeys)) {
    const raw = storage.getItem(key);
    if (raw !== null) {
      try {
        config[kind] = JSON.parse(raw);
      } catch {
        throw new Error('Invalid legacy structured setting: ' + kind);
      }
    }
  }
  return config;
}

/** Existing malformed or unsupported canonical storage is never silently replaced. */
export function readAthleteProfile(storage: ProfileStorage, defaults?: LegacyProfileDefaults): AthleteProfile | null {
  const raw = storage.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  if (raw === null) return null;
  const profile = normaliseProfileTimeline(JSON.parse(raw));
  return defaults ? withGlobalZoneConfiguration(profile, defaults) : profile;
}

/**
 * Synchronous single-key persistence. Expected bytes detect changes already
 * visible at the point of writing; this is not an atomic cross-tab lock.
 * Browser localStorage setItem itself is atomic on failure.
 */
export function prepareAthleteProfileWrite(
  input: unknown, expectedRaw: string | null, defaults?: LegacyProfileDefaults,
): AthleteProfile {
  const validated = normaliseProfileTimeline(input);
  const profile = defaults ? withGlobalZoneConfiguration(validated, defaults) : validated;
  if (expectedRaw !== null) {
    const prior = validateAthleteProfile(JSON.parse(expectedRaw));
    if (prior.schemaVersion === 4) {
      if (profile.schemaVersion !== 4 ||
          JSON.stringify(prior.retiredCriticalPower) !== JSON.stringify(profile.retiredCriticalPower)) {
        throw new Error('Ordinary profile persistence cannot replace the retired critical power archive or downgrade schema 4');
      }
    } else if (profile.schemaVersion === 4 &&
        JSON.stringify(retireCriticalPowerEvidence(prior)) !== JSON.stringify(profile.retiredCriticalPower)) {
      throw new Error('Migration archive does not match the original critical power evidence');
    }
  }
  return profile;
}

export function writeAthleteProfile(
  storage: ProfileStorage, input: unknown, expectedRaw: string | null, defaults?: LegacyProfileDefaults,
): AthleteProfile {
  if (storage.getItem(ATHLETE_PROFILE_STORAGE_KEY) !== expectedRaw) {
    throw new Error('Athlete profile changed before persistence');
  }
  const profile = prepareAthleteProfileWrite(input, expectedRaw, defaults);
  const raw = JSON.stringify(profile);
  if (raw !== expectedRaw) storage.setItem(ATHLETE_PROFILE_STORAGE_KEY, raw);
  if (storage.getItem(ATHLETE_PROFILE_STORAGE_KEY) !== raw) {
    throw new Error('Athlete profile persistence could not be verified');
  }
  return profile;
}

export function loadOrMigrateAthleteProfile(
  storage: ProfileStorage, defaults: LegacyProfileDefaults,
  policy: AthleteProfilePolicy = 'legacy_global_zones',
): AthleteProfile {
  const originalRaw = storage.getItem(ATHLETE_PROFILE_STORAGE_KEY);
  if (originalRaw !== null) {
    const original = validateAthleteProfile(JSON.parse(originalRaw));
    if (policy === 'single_reference_cp' && original.schemaVersion === 4) return normaliseProfileTimeline(original);
    const migrated = prepareAthleteProfile(original, defaults, policy);
    if (original.schemaVersion === migrated.schemaVersion) return migrated;
    // Persist profile and archive as one verified storage write.
    return writeAthleteProfile(storage, migrated, originalRaw, defaults);
  }
  const candidate = migrateLegacyAthleteProfile(readLegacyAthleteConfig(storage), defaults);
  return writeAthleteProfile(storage, prepareAthleteProfile(candidate, defaults, policy), null, defaults);
}

/**
 * Parse the profile portion of a config bundle or vault archive before any
 * restore action. The caller still owns validation/persistence of unrelated
 * application settings and coordinated restore.
 */
export function profileFromConfigBundle(
  input: unknown, defaults: LegacyProfileDefaults,
  policy: AthleteProfilePolicy = 'legacy_global_zones',
): AthleteProfile {
  if (!object(input)) throw new Error('Invalid configuration bundle');
  if (input.schemaVersion === 1) return prepareAthleteProfile(migrateLegacyAthleteProfile(input, defaults), defaults, policy);
  if (input.schemaVersion === 2) return prepareAthleteProfile(input.athleteProfile, defaults, policy);
  throw new Error('Unsupported configuration bundle schema');
}
