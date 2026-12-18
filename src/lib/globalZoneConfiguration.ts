import { resolveActivityProfileDate, resolveProfileValue, validateAthleteProfile, zoneDefinitionError, isProfileDate, withFallbackActivityTimeZone } from './athleteProfile.ts';
import type { AthleteProfile } from './athleteProfile.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';
import type { ZoneDefinition } from '../types';

export type GlobalZoneKind = 'powerZoneDefinitions' | 'hrZoneDefinitions';
const kinds = ['powerZoneDefinitions', 'hrZoneDefinitions'] as const;

/** Retain the serialisable open-range sentinel already used by the app.
 * All other boundaries must be contiguous and valid. */
export function globalZoneRanges(kind: GlobalZoneKind, zones: readonly ZoneDefinition[]): ZoneDefinition[] {
  if (!zones.length) throw new Error('At least one zone is required.');
  const result = zones.map((zone, index) => ({ ...zone,
    percentMax: index === zones.length - 1 ? 999 : zone.percentMax }));
  const problem = zoneDefinitionError(kind, result);
  if (problem) throw new Error(problem);
  return result;
}

export function zoneConfigurationKey(profile: AthleteProfile, kind: GlobalZoneKind): string {
  return JSON.stringify(profile.fallbacks[kind] ?? null);
}

/** Convert historical zone models to a single policy. Retain the validated
 * old zone document as inactive exportable evidence. Never consult it in
 * the active resolver. The caller's verified storage write is the only
 * persistence path. Future-dated zones do not become the current policy. */
export function withGlobalZoneConfiguration(input: AthleteProfile, defaults: LegacyProfileDefaults, date?: string): AthleteProfile {
  const profile = validateAthleteProfile(input);
  if (profile.schemaVersion === 3 || profile.schemaVersion === 4) return profile;
  const referenceDate = date ?? resolveActivityProfileDate(new Date(), {
    fallbackTimeZone: profile.fallbackTimeZone ?? 'UTC',
  }).date;
  if (!isProfileDate(referenceDate)) throw new Error('Invalid zone migration reference date.');
  const fallbacks = { ...profile.fallbacks };
  for (const kind of kinds) {
    const input = resolveProfileValue(profile, kind, referenceDate);
    const value = globalZoneRanges(kind, input.value ?? defaults[kind]);
    Object.assign(fallbacks, { [kind]: { value, provenance: 'configured_baseline' } });
  }
  const zoneRecords = profile.records.filter(r => kinds.some(kind => kind === r.kind));
  const hasHistory = zoneRecords.length > 0 || (profile.zoneVersions?.length ?? 0) > 0;
  const { zoneVersions, zoneRangeVersioning, versionHighWater, ...rest } = profile;
  const retainedHighWater = Object.fromEntries(Object.entries(versionHighWater ?? {}).filter(([kind]) => !kinds.some(k => k === kind)));
  return validateAthleteProfile({
    ...rest, schemaVersion: 3, fallbacks,
    records: profile.records.filter(r => !kinds.some(kind => kind === r.kind)),
    versionHighWater: retainedHighWater,
    ...(hasHistory ? { retiredZoneConfiguration: { referenceDate, source: {
      ...profile, records: zoneRecords,
      fallbacks: Object.fromEntries(kinds.flatMap(kind => profile.fallbacks[kind] ? [[kind, profile.fallbacks[kind]]] : [])),
      versionHighWater: Object.fromEntries(Object.entries(versionHighWater ?? {}).filter(([kind]) => kinds.some(k => k === kind))),
    } } } : {}),
  });
}

/** Replace one complete global zone policy atomically, with stale-edit protection. */
export function saveGlobalZoneConfiguration(profile: AthleteProfile, kind: GlobalZoneKind,
  zones: readonly ZoneDefinition[], expectedKey: string): AthleteProfile {
  if (profile.schemaVersion !== 3 && profile.schemaVersion !== 4) throw new Error('Global zone configuration migration is required.');
  if (zoneConfigurationKey(profile, kind) !== expectedKey) throw new Error('Zone configuration changed. Reopen the editor.');
  const value = globalZoneRanges(kind, zones);
  if (JSON.stringify(value) === JSON.stringify(profile.fallbacks[kind]?.value)) return profile;
  return validateAthleteProfile({ ...profile, fallbacks: {
    ...profile.fallbacks, [kind]: { value, provenance: 'configured_baseline' },
  } });
}

/** Build a single candidate for the changed Settings fields. Validation of
 * both zone groups and timezone precedes any caller-owned storage write. */
export function applyProfileSettingsDraft(current: AthleteProfile, opened: AthleteProfile,
  power: readonly ZoneDefinition[], hr: readonly ZoneDefinition[], timezone: string): AthleteProfile {
  let candidate = current;
  for (const [kind, zones] of [['powerZoneDefinitions', power], ['hrZoneDefinitions', hr]] as const) {
    if (JSON.stringify(zones) !== JSON.stringify(opened.fallbacks[kind]?.value)) {
      try {
        candidate = saveGlobalZoneConfiguration(candidate, kind, zones, zoneConfigurationKey(opened, kind));
      } catch (error) {
        throw new Error((kind === 'powerZoneDefinitions' ? 'Power zones: ' : 'Heart rate zones: ') +
          (error instanceof Error ? error.message : 'Invalid configuration'));
      }
    }
  }
  if ((timezone || null) !== opened.fallbackTimeZone) {
    candidate = withFallbackActivityTimeZone(candidate, timezone, opened.fallbackTimeZone);
  }
  return candidate;
}
