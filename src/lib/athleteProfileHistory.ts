import { validateAthleteProfile } from './athleteProfile.ts';
import type { AthleteProfile, ProfileKind, ProfileRecord } from './athleteProfile.ts';
import { snapshotAtDate } from './athleteCalculationProfile.ts';
import type { AppliedProfileInputs } from './athleteCalculationProfile.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';
import type { ZoneDefinition } from '../types';
import { reconcileZoneRangeMutation } from './zoneVersionHistory.ts';

export const BASELINE_START = '1900-01-01';
export const BASELINE_VERSION = 0;

/** The baseline covers dates before the earliest dated version. Its fallback
 * value is also retained for activities with unknown dates. */
export function baselineEnd(records: readonly ProfileRecord[], kind: ProfileKind): string | null {
  return records.filter(r => r.kind === kind).map(r => r.from).sort()[0] ?? null;
}
export type HistoryEditRequest = { recordId: string } | { baselineKind: ProfileKind };

export function baselineEditKey(profile: AthleteProfile, kind: ProfileKind): string {
  return JSON.stringify(profile.fallbacks[kind] ?? null);
}

/** Correct the existing fallback, not a competing effective interval.
 * Baseline dates and version are fixed display conventions.
 */
export function correctProfileBaseline(
  profile: AthleteProfile, kind: ProfileKind, value: unknown,
  expectedKey: string, defaults: LegacyProfileDefaults,
): AthleteProfile {
  if (profile.schemaVersion === 3 && (kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions')) {
    throw new Error('Edit global zones through Training Zone Configuration.');
  }
  if (baselineEditKey(profile, kind) !== expectedKey) {
    throw new Error('The baseline changed. Reopen it from Configuration History.');
  }
  const current = snapshotAtDate(profile, { date: null, provenance: 'unknown' }, defaults).inputs[kind];
  const fallbacks = { ...profile.fallbacks };
  if (value === null) {
    if (!['manualCP', 'manualWPrime', 'bodyMassKg'].includes(kind)) {
      throw new Error('This baseline requires a value.');
    }
    delete fallbacks[kind];
  } else {
    Object.assign(fallbacks, { [kind]: { value, provenance: 'configured_baseline' } });
  }
  let corrected = validateAthleteProfile({ ...profile, fallbacks });
  if(profile.schemaVersion===2&&(kind==='powerZoneDefinitions'||kind==='hrZoneDefinitions')){
    const before=profile.fallbacks[kind]?.value??defaults[kind];
    const after=corrected.fallbacks[kind]?.value??defaults[kind];
    corrected=validateAthleteProfile({...corrected,zoneVersions:reconcileZoneRangeMutation(kind,before,profile.zoneVersions??[],after,corrected.zoneVersions??[])});
  }
  // Preserve original provenance and legacy CP source value on a no-op save.
  return JSON.stringify(current.value) === JSON.stringify(value) ? validateAthleteProfile(profile) : corrected;
}

type ZoneRecord = ProfileRecord<'powerZoneDefinitions' | 'hrZoneDefinitions'>;
type ParameterRecord = Exclude<ProfileRecord, ZoneRecord>;
type Labels = Readonly<Partial<Record<ProfileKind, readonly [string, string]>>>;

interface ParameterHistoryRow {
  record: ParameterRecord | null;
  kind: ProfileKind;
  parameter: string;
  unit: string;
  value: unknown;
  provenance: string;
}

interface ZoneHistoryRow {
  record: ZoneRecord | null;
  kind: 'powerZoneDefinitions' | 'hrZoneDefinitions';
  type: 'Heart rate (% max HR)' | 'Power (% CP)';
  number: number;
  zone: ZoneDefinition;
  provenance: string;
}

function compareRecords(a: ProfileRecord | null, b: ProfileRecord | null): number {
  if (!a || !b) return a ? 1 : b ? -1 : 0;
  return a.from.localeCompare(b.from) || (a.version ?? 0) - (b.version ?? 0) || a.id.localeCompare(b.id);
}

/** Display projection. Baselines are fallback inputs with fixed display
 * dates/version, not competing dated records. */
export function configurationHistoryRows(records: readonly ProfileRecord[], labels: Labels, baseline?: AppliedProfileInputs) {
  const parameterRows: ParameterHistoryRow[] = [];
  const zoneRows: ZoneHistoryRow[] = [];
  function appendZones(kind: ZoneHistoryRow['kind'], zones: readonly ZoneDefinition[], record: ZoneRecord | null, provenance: string) {
    const type = kind === 'powerZoneDefinitions' ? 'Power (% CP)' : 'Heart rate (% max HR)';
    zones.forEach((zone, index) => zoneRows.push({ record, kind, type, number: index + 1, zone, provenance }));
  }
  if (baseline) {
    for (const kind of Object.keys(labels) as ProfileKind[]) {
      const label = labels[kind];
      if (!label) continue;
      const input = baseline[kind];
      if (kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions') {
        const zones = baseline[kind].value;
        if (zones) appendZones(kind, zones, null, input.provenance);
      } else {
        parameterRows.push({ record: null, kind, parameter: label[0], unit: label[1],
          value: input.value, provenance: input.provenance });
      }
    }
  }
  for (const record of records) {
    const label = labels[record.kind];
    if (!label) continue;
    if (record.kind === 'powerZoneDefinitions' || record.kind === 'hrZoneDefinitions') {
      appendZones(record.kind, record.value, record, record.provenance);
    } else {
      parameterRows.push({ record, kind: record.kind, parameter: label[0], unit: label[1],
        value: record.value, provenance: record.provenance });
    }
  }
  parameterRows.sort((a, b) => a.parameter.localeCompare(b.parameter, 'en') || compareRecords(a.record, b.record));
  zoneRows.sort((a, b) => a.type.localeCompare(b.type, 'en') || a.number - b.number || compareRecords(a.record, b.record));
  return { parameterRows, zoneRows };
}
