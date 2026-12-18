import { validateAthleteProfile } from './athleteProfile.ts';
import type { AthleteProfile, LegacyCPKind, ProfileFallbacks, ProfileKind, ProfileRecord, RetiredCriticalPower } from './athleteProfile.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';
import { normaliseProfileTimeline } from './athleteProfileVersion.ts';
import { withGlobalZoneConfiguration } from './globalZoneConfiguration.ts';
import { legacyCPIntervals, type ReferenceCPInterval } from './referenceCriticalPowerPolicy.ts';

type ActiveKind = Exclude<ProfileKind, 'manualCP'>;
export type { RetiredCriticalPower } from './athleteProfile.ts';
export type SingleReferenceCPProfile = Omit<AthleteProfile, 'schemaVersion' | 'records' | 'fallbacks' | 'versionHighWater'> & {
  schemaVersion: 4;
  records: ProfileRecord<ActiveKind>[];
  fallbacks: Omit<ProfileFallbacks, 'manualCP'>;
  versionHighWater?: Partial<Record<ActiveKind, number>>;
  retiredCriticalPower: RetiredCriticalPower;
};

/** Snapshot only validated original CP evidence, before timeline normalisation. */
export function retireCriticalPowerEvidence(original: AthleteProfile): RetiredCriticalPower {
  if (original.schemaVersion === 4) throw new Error('Expected a legacy athlete profile');
  return {
    sourceSchemaVersion: original.schemaVersion,
    records: original.records.filter((record): record is ProfileRecord<LegacyCPKind> => record.kind === 'cp' || record.kind === 'manualCP'),
    fallbacks: {
      ...(original.fallbacks.cp ? { cp: original.fallbacks.cp } : {}),
      ...(original.fallbacks.manualCP ? { manualCP: original.fallbacks.manualCP } : {}),
    },
    ...(original.versionHighWater ? { versionHighWater: {
      ...(original.versionHighWater.cp !== undefined ? { cp: original.versionHighWater.cp } : {}),
      ...(original.versionHighWater.manualCP !== undefined ? { manualCP: original.versionHighWater.manualCP } : {}),
    } } : {}),
  };
}

/** Internal pure projection, not a storage or restore entry point.
 * Both inputs must originate from the same validated legacy document: original
 * before timeline normalisation, global after existing schema-3 migration.
 * Retain original CP evidence, including empty versions and their identities.
 * No conflict is resolved by promoting a retired override or a default. */
export function projectSingleReferenceCP(global: AthleteProfile, original: AthleteProfile): {
  profile: SingleReferenceCPProfile; intervals: ReferenceCPInterval[];
} {
  if (global.schemaVersion !== 3) throw new Error('Reference CP projection requires global zone schema 3');
  if (original.schemaVersion === 4) throw new Error('Expected a legacy athlete profile');
  const { manualCP: retiredFallback, ...fallbacks } = global.fallbacks;
  const { manualCP: retiredVersion, ...versionHighWater } = global.versionHighWater ?? {};
  const archive = retireCriticalPowerEvidence(original);
  const profile: SingleReferenceCPProfile = {
    ...global, schemaVersion: 4,
    records: global.records.filter((record): record is ProfileRecord<ActiveKind> => record.kind !== 'manualCP'),
    fallbacks, versionHighWater, retiredCriticalPower: archive,
  };
  return { profile: structuredClone(profile), intervals: legacyCPIntervals(global) };
}

/** Prepare and validate a complete canonical document. Capture the original CP
 * evidence prior to legacy timeline normalisation. Already migrated documents
 * are validated, not projected again, so their archives cannot be replaced by
 * an empty archive on subsequent loads. No storage is accessed here. */
export function migrateSingleReferenceCPProfile(
  input: unknown, defaults: LegacyProfileDefaults, zoneReferenceDate?: string,
): AthleteProfile {
  const original = validateAthleteProfile(input);
  if (original.schemaVersion === 4) return normaliseProfileTimeline(original);
  const global = withGlobalZoneConfiguration(normaliseProfileTimeline(original), defaults, zoneReferenceDate);
  return normaliseProfileTimeline(projectSingleReferenceCP(global, original).profile);
}
