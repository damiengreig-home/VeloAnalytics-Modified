import { resolveProfileValue, isProfileDate, isProfileTimeZone, zoneDefinitionError } from './athleteProfile.ts';
import type { AthleteProfile, ActivityProfileDate, ProfileKind, ProfileValues, ResolvedValue } from './athleteProfile.ts';
import { resolveEvidenceDate } from './activityStartEvidence.ts';
import type { ActivityStartEvidence } from './activityStartEvidence.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';
import { assessReferenceCP } from './referenceCriticalPowerPolicy.ts';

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
  schemaVersion: 1 | 2;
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
  const schemaVersion = profile.schemaVersion === 4 ? 2 : 1;
  // The legacy field remains a null/unknown compatibility slot in v2, not
  // an applied input or a second configured value.
  return { schemaVersion, date, inputs, key: receiptKey(schemaVersion, date, inputs) };
}

export function snapshotForActivity(
  profile: AthleteProfile, evidence: ActivityStartEvidence | undefined, defaults: LegacyProfileDefaults,
): ActivityProfileSnapshot {
  return snapshotAtDate(profile, resolveEvidenceDate(evidence, profile.fallbackTimeZone), defaults);
}

/** Today's device-local calendar date; separate from historical activity attribution. */
export function profileReferenceDate(now = new Date()): string {
  const date = [String(now.getFullYear()).padStart(4, '0'),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-');
  if (!isProfileDate(date)) throw new Error('Invalid profile reference clock');
  return date;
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
    // The existing processor adapter still calls this manualCP. In v2 it is
    // derived exclusively from qualified Reference CP, never the archive.
    manualCP: snapshot.schemaVersion === 2 ? assessReferenceCP(v.cp).referenceWatts : v.manualCP.value,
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


function receiptKey(schemaVersion: ActivityProfileSnapshot['schemaVersion'], date: ActivityProfileDate, inputs: AppliedProfileInputs): string {
  return JSON.stringify(schemaVersion === 1 ? [date, inputs] : [2, date, inputs]);
}

function semanticInputs(snapshot: ActivityProfileSnapshot, kinds: readonly ProfileKind[]) {
  return [
    snapshot.date.date, snapshot.date.provenance, 'timeZone' in snapshot.date ? snapshot.date.timeZone : null,
    ...kinds.map(kind => {
      const input = snapshot.inputs[kind];
      const value = Array.isArray(input.value)
        ? input.value.map(zone => [zone.name, zone.percentMin, zone.percentMax, zone.color])
        : input.value;
      return [kind, value, input.provenance,
        'recordId' in input ? input.recordId : null,
        'sourceActivityId' in input ? input.sourceActivityId : null,
        input.compatibility ?? null, input.sourceValue ?? null];
    }),
  ];
}

const referenceInputKinds = PROFILE_KINDS.filter(kind => kind !== 'manualCP');

/** Compact exact semantic identity for the lightweight catalogue. Preserve
 * the original v1 encoding; qualify v2 separately until guarded receipt
 * and catalogue reconciliation can prove cross-version equivalence. */
export function profileSemanticKey(snapshot: ActivityProfileSnapshot): string {
  return JSON.stringify(snapshot.schemaVersion === 2
    ? [2, ...semanticInputs(snapshot, referenceInputKinds)]
    : semanticInputs(snapshot, PROFILE_KINDS));
}

/** Compare the unchanged inputs other than the retired override. This does
 * not establish applied power-model equivalence by itself. */
export function sameReferenceProfileInputs(a: ActivityProfileSnapshot, b: ActivityProfileSnapshot): boolean {
  return JSON.stringify(semanticInputs(a, referenceInputKinds)) === JSON.stringify(semanticInputs(b, referenceInputKinds));
}

function validAppliedValue(kind: ProfileKind, input: AppliedValue<ProfileKind>): boolean {
  if (!input || typeof input !== 'object') return false;
  const {value, provenance} = input;
  if (provenance === 'unknown') return value === null && Object.keys(input).length === 2;
  if (!['legacy', 'configured_baseline', 'default', 'configured', 'estimated'].includes(provenance)) return false;
  if ((provenance === 'configured' || provenance === 'estimated') &&
      (!('recordId' in input) || typeof input.recordId !== 'string' || !input.recordId.trim() ||
       !Number.isSafeInteger(input.revision) || input.revision < 1)) return false;
  if (input.compatibility !== undefined || input.sourceValue !== undefined) {
    if (kind !== 'cp' || provenance !== 'legacy' || input.compatibility !== 'legacy_cp_125_to_250' ||
        input.sourceValue !== 125 || value !== 250) return false;
  }
  if (kind === 'cpMode') return value === 'manual' || value === 'estimated';
  if (kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions') {
    return zoneDefinitionError(kind, value, provenance === 'legacy' || provenance === 'default') === null;
  }
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Verify the version-specific self-consistency key and minimum input shape.
 * The key detects mismatched receipt contents, not cryptographic authenticity. */
export function profileReceiptIntegrity(snapshot: ActivityProfileSnapshot | undefined): snapshot is ActivityProfileSnapshot {
  if (!snapshot || (snapshot.schemaVersion !== 1 && snapshot.schemaVersion !== 2) || !snapshot.inputs || !snapshot.date) return false;
  try {
    const date = snapshot.date;
    if (date.provenance === 'unknown' ? date.date !== null
      : !isProfileDate(date.date) || !['source_date', 'source_timezone', 'fallback_timezone'].includes(date.provenance) ||
        (date.provenance !== 'source_date' && !isProfileTimeZone(date.timeZone))) return false;
    if (Object.keys(snapshot.inputs).length !== PROFILE_KINDS.length ||
        !PROFILE_KINDS.every(kind => validAppliedValue(kind, snapshot.inputs[kind]))) return false;
    if (snapshot.schemaVersion === 2 && (snapshot.inputs.manualCP.value !== null ||
        snapshot.inputs.manualCP.provenance !== 'unknown' || Object.keys(snapshot.inputs.manualCP).length !== 2)) return false;
    return snapshot.key === receiptKey(snapshot.schemaVersion, date, snapshot.inputs);
  } catch {
    return false;
  }
}

/** Same-version qualification. Cross-version matching additionally requires
 * the stored model evidence and a guarded catalogue/derivative transition. */
export function profileInputsMatch(
  stored: ActivityProfileSnapshot | undefined, current: ActivityProfileSnapshot,
): boolean {
  return profileReceiptIntegrity(stored) && profileReceiptIntegrity(current) &&
    stored.schemaVersion === current.schemaVersion &&
    profileSemanticKey(stored) === profileSemanticKey(current);
}

/** An unresolved cycling date must not qualify schema-4 calculations, even
 * when the receipt is internally consistent and matches the fallback inputs. */
export function canQualifyActivityProfileDate(current: ActivityProfileSnapshot, sport: string | undefined): boolean {
  return current.schemaVersion !== 2 || (sport ?? 'cycling') !== 'cycling' || Boolean(current.date.date);
}

export function catalogueProfileCurrent(identity: string | undefined, current: ActivityProfileSnapshot,
  sport: string | undefined): boolean {
  return canQualifyActivityProfileDate(current, sport) && identity === profileSemanticKey(current);
}
