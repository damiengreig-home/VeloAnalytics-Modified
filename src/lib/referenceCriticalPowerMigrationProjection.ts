import type { AthleteProfile, ProfileFallbacks, ProfileKind, ProfileRecord } from './athleteProfile.ts';
import { legacyCPIntervals, type ReferenceCPInterval } from './referenceCriticalPowerPolicy.ts';

type ActiveKind = Exclude<ProfileKind, 'manualCP'>;
type LegacyCPKind = 'cp' | 'manualCP';
export type RetiredCriticalPower = {
  sourceSchemaVersion: AthleteProfile['schemaVersion'];
  records: ProfileRecord<LegacyCPKind>[];
  fallbacks: Pick<ProfileFallbacks, LegacyCPKind>;
  versionHighWater?: Partial<Record<LegacyCPKind, number>>;
};
export type SingleReferenceCPProfile = Omit<AthleteProfile, 'schemaVersion' | 'records' | 'fallbacks' | 'versionHighWater'> & {
  schemaVersion: 4;
  records: ProfileRecord<ActiveKind>[];
  fallbacks: Omit<ProfileFallbacks, 'manualCP'>;
  versionHighWater?: Partial<Record<ActiveKind, number>>;
  retiredCriticalPower: RetiredCriticalPower;
};

/** Internal pure projection, not a storage or restore entry point.
 * Both inputs must originate from the same validated legacy document: original
 * before timeline normalisation, global after existing schema-3 migration.
 * Retain original CP evidence, including empty versions and their identities.
 * No conflict is resolved by promoting a retired override or a default. */
export function projectSingleReferenceCP(global: AthleteProfile, original: AthleteProfile): {
  profile: SingleReferenceCPProfile; intervals: ReferenceCPInterval[];
} {
  if (global.schemaVersion !== 3) throw new Error('Reference CP projection requires global zone schema 3');
  if (![1, 2, 3].includes(original.schemaVersion)) throw new Error('Expected a legacy athlete profile');
  const { manualCP: retiredFallback, ...fallbacks } = global.fallbacks;
  const { manualCP: retiredVersion, ...versionHighWater } = global.versionHighWater ?? {};
  const archive: RetiredCriticalPower = {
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
  const profile: SingleReferenceCPProfile = {
    ...global, schemaVersion: 4,
    records: global.records.filter((record): record is ProfileRecord<ActiveKind> => record.kind !== 'manualCP'),
    fallbacks, versionHighWater, retiredCriticalPower: archive,
  };
  return { profile: structuredClone(profile), intervals: legacyCPIntervals(global) };
}
