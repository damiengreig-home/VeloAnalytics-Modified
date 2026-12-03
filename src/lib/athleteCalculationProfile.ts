import { resolveProfileValue, resolveActivityProfileDate, isProfileDate } from './athleteProfile.ts';
import type { AthleteProfile, ActivityProfileDate, ProfileKind, ProfileValues, ResolvedValue } from './athleteProfile.ts';
import { resolveEvidenceDate } from './activityStartEvidence.ts';
import type { ActivityStartEvidence } from './activityStartEvidence.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';

export const PROFILE_KINDS = [
  'cp', 'manualCP', 'manualWPrime', 'bodyMassKg', 'maxHR', 'restingHR',
  'cpMode', 'powerZoneDefinitions', 'hrZoneDefinitions',
  'thresholdRunPaceSecPerKm', 'criticalSwimSpeedSecPer100m',
] as const satisfies readonly ProfileKind[];

type AppliedValue<K extends ProfileKind> = ResolvedValue<K> & {
  /** The source remains unmodified; this is the inherited scalar-loader rule. */
  compatibility?: 'legacy_cp_125_to_250';
  sourceValue?: number;
};
export type AppliedProfileInputs = { [K in ProfileKind]: AppliedValue<K> };
export interface ActivityProfileSnapshot {
  schemaVersion: 1;
  date: ActivityProfileDate;
  inputs: AppliedProfileInputs;
  key: string;
}

/**
 * With no attributable date, only undated compatibility fallbacks can be used.
 * A dated physiological record must never leak into an unresolved or earlier activity.
 * Schema 3 zone policies resolve globally, independent of activity date.
 */
function applyValue<K extends ProfileKind>(
  profile: AthleteProfile, kind: K, date: string | null, defaults: LegacyProfileDefaults,
): AppliedValue<K> {
  let resolved = resolveProfileValue(profile, kind, date);
  if (resolved.provenance === 'unknown') {
    const fallback = profile.fallbacks[kind];
    if (fallback) resolved = structuredClone(fallback) as ResolvedValue<K>;
    else if (Object.prototype.hasOwnProperty.call(defaults, kind)) {
      resolved = { value: structuredClone(defaults[kind as keyof LegacyProfileDefaults]), provenance: 'default' } as ResolvedValue<K>;
    }
  }
  if (kind === 'cp' && resolved.provenance === 'legacy' && resolved.value === 125) {
    return { ...resolved, value: 250, sourceValue: 125, compatibility: 'legacy_cp_125_to_250' } as AppliedValue<K>;
  }
  return resolved;
}

export function snapshotAtDate(
  profile: AthleteProfile, date: ActivityProfileDate, defaults: LegacyProfileDefaults,
): ActivityProfileSnapshot {
  const inputs = Object.fromEntries(PROFILE_KINDS.map(kind =>
    [kind, applyValue(profile, kind, date.date, defaults)])) as AppliedProfileInputs;
  // Include date provenance and actual input values/record revisions, not the
  // global document version. Future changes outside the interval do not affect the key.
  return { schemaVersion: 1, date, inputs, key: JSON.stringify([date, inputs]) };
}

export function snapshotForActivity(
  profile: AthleteProfile, evidence: ActivityStartEvidence | undefined, defaults: LegacyProfileDefaults,
): ActivityProfileSnapshot {
  return snapshotAtDate(profile, resolveEvidenceDate(evidence, profile.fallbackTimeZone), defaults);
}

/** Reference date for presentational "current" settings, explicitly UTC when unconfigured. */
export function profileReferenceDate(profile: AthleteProfile, now = new Date()): string {
  const result = resolveActivityProfileDate(now, { fallbackTimeZone: profile.fallbackTimeZone ?? 'UTC' });
  if (!result.date) throw new Error('Invalid profile reference clock');
  return result.date;
}

export function snapshotForReferenceDate(
  profile: AthleteProfile, date: string, defaults: LegacyProfileDefaults,
): ActivityProfileSnapshot {
  if (!isProfileDate(date)) throw new Error('Invalid profile reference date');
  return snapshotAtDate(profile, { date, provenance: 'source_date' }, defaults);
}

/** Map canonical SI values into the established processor/display contract. */
export function calculationSettings(
  snapshot: ActivityProfileSnapshot, defaults: LegacyProfileDefaults, weightUnit: 'kg' | 'lbs' = 'kg',
) {
  const v = snapshot.inputs;
  const kg = v.bodyMassKg.value;
  const multisportThresholds = {
    restingHR: v.restingHR.value ?? defaults.restingHR,
    thresholdRunPaceSecPerKm: v.thresholdRunPaceSecPerKm.value ?? defaults.thresholdRunPaceSecPerKm,
    criticalSwimSpeedSecPer100m: v.criticalSwimSpeedSecPer100m.value ?? defaults.criticalSwimSpeedSecPer100m,
  };
  return {
    cp: v.cp.value ?? defaults.cp,
    maxHR: v.maxHR.value ?? defaults.maxHR,
    manualCP: v.manualCP.value,
    manualWPrime: v.manualWPrime.value,
    cpMode: v.cpMode.value ?? defaults.cpMode,
    userWeight: kg === null ? null : weightUnit === 'lbs' ? kg / 0.45359237 : kg,
    weightUnit,
    powerZoneDefinitions: v.powerZoneDefinitions.value ?? defaults.powerZoneDefinitions,
    hrZoneDefinitions: v.hrZoneDefinitions.value ?? defaults.hrZoneDefinitions,
    multisportThresholds,
    ...multisportThresholds,
  };
}


/** Compact exact semantic identity for the lightweight catalogue. Full
 * calculation inputs and record revisions remain in the IndexedDB summary.
 */
export function profileSemanticKey(snapshot: ActivityProfileSnapshot): string {
  return JSON.stringify([
    snapshot.date.date, snapshot.date.provenance, 'timeZone' in snapshot.date ? snapshot.date.timeZone : null,
    ...PROFILE_KINDS.map(kind => {
      const input = snapshot.inputs[kind];
      const value = Array.isArray(input.value)
        ? input.value.map(zone => [zone.name, zone.percentMin, zone.percentMax, zone.color])
        : input.value;
      return [kind, value, input.provenance,
        'recordId' in input ? input.recordId : null,
        'sourceActivityId' in input ? input.sourceActivityId : null,
        input.compatibility ?? null, input.sourceValue ?? null];
    }),
  ]);
}

/** Revision-only changes, including closing an interval at a future date,
 * do not change an older activity's effective values. Retain its original receipt.
 */
export function profileInputsMatch(
  stored: ActivityProfileSnapshot | undefined, current: ActivityProfileSnapshot,
): boolean {
  if (!stored || stored.schemaVersion !== 1 || !stored.inputs || !stored.date) return false;
  try {
    return stored.key === JSON.stringify([stored.date, stored.inputs]) &&
      profileSemanticKey(stored) === profileSemanticKey(current);
  } catch {
    return false;
  }
}
