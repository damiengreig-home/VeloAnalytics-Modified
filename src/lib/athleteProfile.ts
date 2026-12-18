import type { ZoneDefinition } from '../types';
import { isProfileDate, zoneDefinitionError } from './profileValidation.ts';
import { chainZoneVersions, qualifyZoneVersions, resolveZoneVersions } from './zoneVersionHistory.ts';
import type { ZoneVersion } from './zoneVersionHistory.ts';
export { isProfileDate, zoneDefinitionError } from './profileValidation.ts';

export interface ProfileValues {
  cp: number;
  manualCP: number;
  manualWPrime: number;
  bodyMassKg: number;
  maxHR: number;
  restingHR: number;
  cpMode: 'manual' | 'estimated';
  powerZoneDefinitions: ZoneDefinition[];
  hrZoneDefinitions: ZoneDefinition[];
  thresholdRunPaceSecPerKm: number;
  criticalSwimSpeedSecPer100m: number;
}

export type ProfileKind = keyof ProfileValues;
export type ProfileRecord<K extends ProfileKind = ProfileKind> = {
  [P in K]: {
    id: string;
    /** Technical optimistic-concurrency counter. */
    revision: number;
    /** Stable per-kind SCD version, optional on legacy documents and input candidates. */
    version?: number;
    kind: P;
    from: string;
    to: string | null;
    value: ProfileValues[P];
    provenance: 'configured' | 'estimated';
    sourceActivityId?: string;
  }
}[K];
export type ProfileFallbacks = {
  [P in ProfileKind]?: { value: ProfileValues[P]; provenance: 'legacy' | 'default' | 'configured_baseline' };
};
export type LegacyCPKind = 'cp' | 'manualCP';
export type RetiredCPImport = {
  cp?: NonNullable<ProfileFallbacks['cp']>;
  manualCP: NonNullable<ProfileFallbacks['manualCP']> | null;
};
export type RetiredCriticalPower = {
  sourceSchemaVersion: 1 | 2 | 3;
  records: ProfileRecord<LegacyCPKind>[];
  fallbacks: Pick<ProfileFallbacks, LegacyCPKind>;
  versionHighWater?: Partial<Record<LegacyCPKind, number>>;
  /** Explicit legacy bundle imports, not active settings or dated history. */
  legacyImports?: RetiredCPImport[];
};
export interface AthleteProfile {
  schemaVersion: 1 | 2 | 3 | 4;
  /** Required migration evidence in schema 4; never used for resolution. */
  retiredCriticalPower?: RetiredCriticalPower;
  records: ProfileRecord[];
  /** Schema 2: authoritative independent zone-number histories. */
  zoneVersions?: ZoneVersion[];
  /** 1 indicates complete-range version creation and completed history upgrade. */
  zoneRangeVersioning?: 1;
  /** Read-only migration evidence; never consulted by activity calculations. */
  retiredZoneConfiguration?: { referenceDate: string; source: AthleteProfile };
  fallbacks: ProfileFallbacks;
  fallbackTimeZone: string | null;
  /** Highest allocated business version for kinds with deleted history. */
  versionHighWater?: Partial<Record<ProfileKind, number>>;
}
export type ResolvedValue<K extends ProfileKind> =
  | { value: ProfileValues[K]; provenance: 'configured' | 'estimated'; recordId: string; revision: number; version?: number; sourceActivityId?: string; zoneSources?: ZoneVersion[] }
  | { value: ProfileValues[K]; provenance: 'legacy' | 'default' | 'configured_baseline' }
  | { value: null; provenance: 'unknown' };

const kinds: readonly ProfileKind[] = [
  'cp', 'manualCP', 'manualWPrime', 'bodyMassKg', 'maxHR', 'restingHR',
  'cpMode', 'powerZoneDefinitions', 'hrZoneDefinitions',
  'thresholdRunPaceSecPerKm', 'criticalSwimSpeedSecPer100m',
];

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isProfileTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim() || /^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function validValue(kind: ProfileKind, value: unknown, legacy = false): boolean {
  if (kind === 'cpMode') return value === 'manual' || value === 'estimated';
  if (kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions') {
    return zoneDefinitionError(kind, value, legacy) === null;
  }
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function emptyAthleteProfile(): AthleteProfile {
  return { schemaVersion: 1, records: [], fallbacks: {}, fallbackTimeZone: null };
}

/** Runtime IANA identifiers, with UTC and a valid saved alias retained for
 * compatibility. Never infer a timezone or silently rewrite a stored name. */
export function activityTimeZoneOptions(saved: string | null): string[] {
  const supported = typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('timeZone') : [];
  return [...new Set(['UTC', ...supported, ...(isProfileTimeZone(saved) ? [saved] : [])])]
    .filter(isProfileTimeZone).sort();
}

/** Explicit activity-date fallback, independent of today's Athlete reference date. */
export function withFallbackActivityTimeZone(
  profile: AthleteProfile, input: string, expected: string | null,
): AthleteProfile {
  if (profile.fallbackTimeZone !== expected) {
    throw new Error('Activity timezone changed. Reopen Settings before saving.');
  }
  const fallbackTimeZone = input.trim() || null;
  if (fallbackTimeZone !== null && !isProfileTimeZone(fallbackTimeZone)) {
    throw new Error('Enter a valid IANA timezone, or leave blank to clear the fallback.');
  }
  return validateAthleteProfile({ ...profile, fallbackTimeZone });
}

/** Validate the whole document before accepting it; do not silently repair corrupt history. */
export function validateAthleteProfile(input: unknown): AthleteProfile {
  if (!object(input) || (input.schemaVersion !== 1 && input.schemaVersion !== 2 && input.schemaVersion !== 3 && input.schemaVersion !== 4) || !Array.isArray(input.records) ||
    !object(input.fallbacks) ||
    (input.fallbackTimeZone !== null && !isProfileTimeZone(input.fallbackTimeZone))) {
    throw new Error('Invalid or unsupported athlete profile schema');
  }
  const singleReference = input.schemaVersion === 4;
  if (!singleReference && input.retiredCriticalPower !== undefined) {
    throw new Error('Retired critical power requires profile schema 4');
  }
  if (singleReference && (input.records.some(r => object(r) && r.kind === 'manualCP') ||
      Object.prototype.hasOwnProperty.call(input.fallbacks, 'manualCP') ||
      (object(input.versionHighWater) && Object.prototype.hasOwnProperty.call(input.versionHighWater, 'manualCP')))) {
    throw new Error('Schema 4 cannot contain active manual CP settings');
  }
  const ids = new Set<string>();
  const records: ProfileRecord[] = [];
  for (const record of input.records) {
    if (!object(record) || typeof record.id !== 'string' || !record.id.trim() ||
      ids.has(record.id) || typeof record.revision !== 'number' ||
      !Number.isSafeInteger(record.revision) || record.revision < 1 ||
      (record.version !== undefined && (typeof record.version !== 'number' || !Number.isSafeInteger(record.version) || record.version < 1)) ||
      !kinds.includes(record.kind as ProfileKind) || !isProfileDate(record.from) ||
      (record.to !== null && (!isProfileDate(record.to) || record.to < record.from)) ||
      (record.provenance !== 'configured' && record.provenance !== 'estimated') ||
      (record.provenance === 'estimated' &&
        (typeof record.sourceActivityId !== 'string' || !record.sourceActivityId.trim())) ||
      (record.sourceActivityId !== undefined &&
        (typeof record.sourceActivityId !== 'string' || !record.sourceActivityId.trim())) ||
      !validValue(record.kind as ProfileKind, record.value)) {
      throw new Error('Invalid athlete profile record');
    }
    ids.add(record.id);
    records.push(structuredClone(record) as ProfileRecord);
  }
  records.sort((a, b) => a.kind.localeCompare(b.kind) || a.from.localeCompare(b.from));
  // Empty intervals retain superseded same-day versions but do not cover
  // any activity date. Validate overlap across all nonempty intervals.
  const activeIntervals = records.filter(record => record.from !== record.to);
  for (let i = 1; i < activeIntervals.length; i++) {
    const previous = activeIntervals[i - 1];
    const next = activeIntervals[i];
    if (previous.kind === next.kind && (previous.to === null || previous.to > next.from)) {
      throw new Error('Overlapping athlete profile intervals: ' + previous.from + ' to ' + (previous.to ?? 'open') + ' conflicts with ' + next.from + ' to ' + (next.to ?? 'open') + '. Close or correct the existing interval first.');
    }
  }
  // Allocate missing legacy versions in effective-date order, not edit order.
  // Explicit versions are immutable and unique within each parameter kind.
  const usedVersions = new Map<ProfileKind, Set<number>>();
  const nextVersions = new Map<ProfileKind, number>();
  const versionHighWater: Partial<Record<ProfileKind, number>> = {};
  if (input.versionHighWater !== undefined) {
    if (!object(input.versionHighWater)) throw new Error('Invalid profile version allocation metadata');
    for (const [kind, value] of Object.entries(input.versionHighWater)) {
      if (!kinds.includes(kind as ProfileKind) || typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
        throw new Error('Invalid profile version allocation metadata');
      }
      versionHighWater[kind as ProfileKind] = value;
      nextVersions.set(kind as ProfileKind, value + 1);
    }
  }
  for (const record of records) {
    if (record.version === undefined) continue;
    const used = usedVersions.get(record.kind) ?? new Set<number>();
    if (used.has(record.version)) throw new Error('Duplicate athlete profile version');
    used.add(record.version);
    usedVersions.set(record.kind, used);
    nextVersions.set(record.kind, Math.max(nextVersions.get(record.kind) ?? 1, record.version + 1));
  }
  for (const record of records) {
    if (record.version !== undefined) continue;
    const version = nextVersions.get(record.kind) ?? 1;
    if (!Number.isSafeInteger(version)) throw new Error('Athlete profile version limit exceeded');
    record.version = version;
    nextVersions.set(record.kind, version + 1);
  }
  // Stable order when several versions share the same effective start.
  records.sort((a, b) => a.kind.localeCompare(b.kind) || a.from.localeCompare(b.from) ||
    (a.version ?? 0) - (b.version ?? 0));
  for (const [kind, fallback] of Object.entries(input.fallbacks)) {
    if (!kinds.includes(kind as ProfileKind) || !object(fallback) ||
      (fallback.provenance !== 'legacy' && fallback.provenance !== 'default' && fallback.provenance !== 'configured_baseline') ||
      !validValue(kind as ProfileKind, fallback.value, fallback.provenance === 'legacy')) {
      throw new Error('Invalid athlete profile fallback');
    }
  }
  const fallbacks = structuredClone(input.fallbacks) as ProfileFallbacks;
  let zoneVersions: ZoneVersion[] | undefined;
  if (input.zoneRangeVersioning !== undefined && (input.schemaVersion !== 2 || input.zoneRangeVersioning !== 1)) {
    throw new Error('Unsupported zone range versioning policy');
  }
  if (input.schemaVersion === 2) {
    if (!Array.isArray(input.zoneVersions) || records.some(r => r.kind === 'powerZoneDefinitions' || r.kind === 'hrZoneDefinitions')) {
      throw new Error('Independent zone history must not coexist with dated zone-set records.');
    }
    zoneVersions = chainZoneVersions(input.zoneVersions as ZoneVersion[]);
    if (zoneVersions.some(r => ids.has(r.id))) throw new Error('Duplicate athlete/zone record ID.');
    for (const kind of ['powerZoneDefinitions','hrZoneDefinitions'] as const) {
      const baseline = fallbacks[kind]?.value;
      if (!baseline) throw new Error('Independent zone history requires its preserved baseline.');
      zoneVersions = qualifyZoneVersions(kind,baseline,zoneVersions);
    }
  } else if (input.zoneVersions !== undefined) {
    throw new Error('Independent zone history requires profile schema 2.');
  }
  let retiredZoneConfiguration: AthleteProfile['retiredZoneConfiguration'];
  if (input.schemaVersion === 3 || singleReference) {
    if (records.some(r => r.kind === 'powerZoneDefinitions' || r.kind === 'hrZoneDefinitions')) throw new Error('Global zone configuration cannot contain dated zone records.');
    for (const kind of ['powerZoneDefinitions', 'hrZoneDefinitions'] as const) {
      const zones = fallbacks[kind]?.value;
      if (!zones || zones.at(-1)?.percentMax !== 999 || zoneDefinitionError(kind, zones)) throw new Error('Invalid global zone configuration: ' + kind);
    }
    if (input.retiredZoneConfiguration !== undefined) {
      const archive = input.retiredZoneConfiguration;
      if (!object(archive) || !isProfileDate(archive.referenceDate) || !object(archive.source) ||
        (archive.source.schemaVersion !== 1 && archive.source.schemaVersion !== 2) || archive.source.retiredZoneConfiguration !== undefined) throw new Error('Invalid retired zone configuration archive');
      retiredZoneConfiguration = { referenceDate: archive.referenceDate, source: validateAthleteProfile(archive.source) };
    }
  } else if (input.retiredZoneConfiguration !== undefined) throw new Error('Retired zone configuration requires profile schema 3 or 4.');
  const retiredCriticalPower = singleReference ? validateRetiredCriticalPower(input.retiredCriticalPower) : undefined;
  return {
    schemaVersion: input.schemaVersion,
    ...(retiredCriticalPower ? { retiredCriticalPower } : {}),
    ...(retiredZoneConfiguration ? { retiredZoneConfiguration } : {}),
    records,
    ...(zoneVersions ? { zoneVersions } : {}),
    ...(input.zoneRangeVersioning === 1 ? { zoneRangeVersioning: 1 as const } : {}),
    fallbacks,
    fallbackTimeZone: input.fallbackTimeZone as string | null,
    ...(Object.keys(versionHighWater).length ? { versionHighWater } : {}),
  };
}

/** Validate the archived CP subset using the existing legacy record and interval
 * rules without applying timeline chaining, resequencing or global-zone migration.
 * Validated migration records already have allocated business versions. */
function validateRetiredCriticalPower(input: unknown): RetiredCriticalPower {
  const isCP = (kind: unknown): kind is LegacyCPKind => kind === 'cp' || kind === 'manualCP';
  if (!object(input) || ![1, 2, 3].includes(input.sourceSchemaVersion as number) ||
      Object.keys(input).some(key => !['sourceSchemaVersion', 'records', 'fallbacks', 'versionHighWater', 'legacyImports'].includes(key)) ||
      !Array.isArray(input.records) || input.records.some(r => !object(r) || !isCP(r.kind) || r.version === undefined) ||
      !object(input.fallbacks) || Object.keys(input.fallbacks).some(kind => !isCP(kind)) ||
      (input.versionHighWater !== undefined && (!object(input.versionHighWater) ||
        Object.keys(input.versionHighWater).some(kind => !isCP(kind))))) {
    throw new Error('Invalid retired critical power archive');
  }
  const validated = validateAthleteProfile({
    schemaVersion: 1, records: input.records, fallbacks: input.fallbacks,
    fallbackTimeZone: null, versionHighWater: input.versionHighWater,
  });
  let legacyImports: RetiredCPImport[] | undefined;
  if (input.legacyImports !== undefined) {
    if (!Array.isArray(input.legacyImports)) throw new Error('Invalid retired critical power imports');
    const seen = new Set<string>();
    legacyImports = input.legacyImports.map(entry => {
      const importedFallback = (value: unknown) => object(value) &&
        Object.keys(value).every(key => key === 'value' || key === 'provenance') &&
        value.provenance === 'legacy' && validValue('cp', value.value);
      if (!object(entry) || Object.keys(entry).some(key => !isCP(key)) ||
          (entry.manualCP !== null && !importedFallback(entry.manualCP)) ||
          (entry.cp !== undefined && !importedFallback(entry.cp))) {
        throw new Error('Invalid retired critical power import');
      }
      const canonical = { ...(entry.cp !== undefined ? { cp: entry.cp } : {}), manualCP: entry.manualCP } as RetiredCPImport;
      const key = JSON.stringify(canonical);
      if (seen.has(key)) throw new Error('Duplicate retired critical power import');
      seen.add(key);
      return structuredClone(canonical);
    });
  }
  return {
    sourceSchemaVersion: input.sourceSchemaVersion as RetiredCriticalPower['sourceSchemaVersion'],
    records: validated.records.filter((record): record is ProfileRecord<LegacyCPKind> => isCP(record.kind)),
    fallbacks: validated.fallbacks,
    ...(input.versionHighWater !== undefined ? { versionHighWater: validated.versionHighWater ?? {} } : {}),
    ...(legacyImports !== undefined ? { legacyImports } : {}),
  };
}

export type ActivityProfileDate =
  | { date: string; provenance: 'source_date' | 'source_timezone' | 'fallback_timezone'; timeZone?: string }
  | { date: null; provenance: 'unknown' };

/** Source local date wins; never infer a date from the browser's current timezone. */
export function resolveActivityProfileDate(
  start: Date | string,
  context: { localDate?: string; timeZone?: string; fallbackTimeZone?: string | null },
): ActivityProfileDate {
  if (context.localDate !== undefined) {
    return isProfileDate(context.localDate)
      ? { date: context.localDate, provenance: 'source_date' }
      : { date: null, provenance: 'unknown' };
  }
  // A date-time without an explicit UTC designator or offset is not an attributable instant.
  if (typeof start === 'string' && !/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(start)) {
    return { date: null, provenance: 'unknown' };
  }
  const instant = start instanceof Date ? start : new Date(start);
  const timeZone = context.timeZone ?? context.fallbackTimeZone;
  if (!Number.isFinite(instant.getTime()) || !isProfileTimeZone(timeZone)) {
    return { date: null, provenance: 'unknown' };
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, calendar: 'gregory', numberingSystem: 'latn',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant);
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  const date = [part('year')?.padStart(4, '0'), part('month'), part('day')].join('-');
  return isProfileDate(date)
    ? { date, provenance: context.timeZone !== undefined ? 'source_timezone' : 'fallback_timezone', timeZone }
    : { date: null, provenance: 'unknown' };
}

/** Resolve only a validated profile. A gap remains unknown unless an explicit fallback exists. */
export function resolveProfileValue<K extends ProfileKind>(
  profile: AthleteProfile, kind: K, date: string | null,
): ResolvedValue<K> {
  if (profile.schemaVersion === 4 && kind === 'manualCP') return { value: null, provenance: 'unknown' };
  if ((profile.schemaVersion === 3 || profile.schemaVersion === 4) && (kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions')) {
    const fallback = profile.fallbacks[kind];
    return fallback ? structuredClone(fallback) as ResolvedValue<K> : { value: null, provenance: 'unknown' };
  }
  if (!isProfileDate(date)) return { value: null, provenance: 'unknown' };
  if (profile.schemaVersion === 2 && (kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions')) {
    const baseline = kind === 'powerZoneDefinitions' ? profile.fallbacks.powerZoneDefinitions?.value : profile.fallbacks.hrZoneDefinitions?.value;
    if (!baseline) throw new Error('Missing independent zone baseline');
    const {zones,sources}=resolveZoneVersions(kind,baseline,profile.zoneVersions ?? [],date);
    if (sources.length) {
      return {value:zones,provenance:sources.every(r=>r.provenance==='estimated')?'estimated':'configured',
        recordId:JSON.stringify(sources.map(r=>r.id)),
        revision:sources.reduce((max,r)=>Math.max(max,r.revision),1),
        zoneSources:structuredClone(sources)} as ResolvedValue<K>;
    }
  }
  const record = profile.records.find(r =>
    r.kind === kind && r.from <= date && (r.to === null || date < r.to),
  ) as ProfileRecord<K> | undefined;
  if (record) {
    return {
      value: structuredClone(record.value) as ProfileValues[K],
      provenance: record.provenance,
      recordId: record.id,
      revision: record.revision,
      ...(record.version !== undefined ? { version: record.version } : {}),
      ...(record.sourceActivityId ? { sourceActivityId: record.sourceActivityId } : {}),
    };
  }
  const fallback = profile.fallbacks[kind];
  return fallback ? structuredClone(fallback) as ResolvedValue<K> : { value: null, provenance: 'unknown' };
}

/** Apply a validated edit as one replacement document, retaining the existing record identity. */
export function putProfileRecord(profile: AthleteProfile, candidate: ProfileRecord): AthleteProfile {
  const normalised = validateAthleteProfile(profile);
  const previous = normalised.records.find(r => r.id === candidate.id);
  if (previous && (previous.kind !== candidate.kind || candidate.revision !== previous.revision + 1)) {
    throw new Error('Athlete profile revision conflict');
  }
  if (!previous && candidate.revision !== 1) throw new Error('New profile records start at revision 1');
  if (candidate.version !== undefined && (!previous || candidate.version !== previous.version)) {
    throw new Error('Business versions are allocated automatically and cannot be changed');
  }
  return validateAthleteProfile({
    ...normalised,
    records: [...normalised.records.filter(r => r.id !== candidate.id),
      { ...candidate, version: previous?.version }],
  });
}

/** Compare effective inputs, not the global profile revision, for targeted invalidation. */
export function profileInputKey(profile: AthleteProfile, date: string | null, inputs: readonly ProfileKind[]): string {
  return JSON.stringify([...new Set(inputs)].sort().map(kind => [kind, resolveProfileValue(profile, kind, date)]));
}

export function bodyMassToKg(value: number, unit: 'kg' | 'lbs'): number {
  if (!Number.isFinite(value) || value <= 0 || (unit !== 'kg' && unit !== 'lbs')) {
    throw new Error('Invalid body mass');
  }
  return unit === 'lbs' ? value * 0.45359237 : value;
}
