import { isProfileDate, putProfileRecord, validateAthleteProfile } from './athleteProfile.ts';
import type { AthleteProfile, ProfileKind, ProfileRecord } from './athleteProfile.ts';

/** Type 2 effective-date transition: close the selected version, retain its
 * original value, and insert its successor in one validated document.
 * The successor inherits the original interval's end (including a known
 * future boundary); no other parameter or zone set is changed.
 */
export function createProfileVersion(
  profile: AthleteProfile, previousId: string, expectedRevision: number, successor: ProfileRecord,
): AthleteProfile {
  const normalised = validateAthleteProfile(profile);
  const previous = normalised.records.find(record => record.id === previousId);
  if (!previous || previous.revision !== expectedRevision) {
    throw new Error('Athlete profile revision conflict. Reopen the selected record.');
  }
  if (successor.kind !== previous.kind || successor.revision !== 1 || successor.version !== undefined ||
      normalised.records.some(record => record.id === successor.id)) {
    throw new Error('A new effective version requires a new record ID, the same parameter and revision 1.');
  }
  if (previous.from === previous.to || !isProfileDate(successor.from) || successor.from < previous.from ||
      (previous.to !== null && successor.from >= previous.to)) {
    throw new Error('New effective date must be on or after ' + previous.from +
      (previous.to === null ? '.' : ' and earlier than ' + previous.to + '.') +
      ' Select a nonempty effective interval. To correct an existing version, use Configuration History.');
  }
  if (successor.to !== previous.to) {
    throw new Error('A new version must retain the selected interval end.');
  }
  return validateAthleteProfile({
    ...normalised,
    records: [
      ...normalised.records.map(record => record.id === previousId
        ? { ...record, to: successor.from, revision: record.revision + 1 } : record),
      successor,
    ],
  });
}


export type ProfileEditIntent = 'new' | 'correct';
export interface ProfileEditPlan {
  id: string | null;
  revision: number;
  operation: 'add' | 'correct' | 'version';
  from: string;
  to: string;
}

/** Entry point fixes the operation; the reference/inspection date only
 * supplies a suggested start, never changes a new version into a correction.
 */
export function prepareProfileEdit(
  intent: ProfileEditIntent, date: string, record?: ProfileRecord,
): ProfileEditPlan {
  if (intent === 'correct') {
    if (!record) throw new Error('Select an existing configuration history record to correct.');
    return { id: record.id, revision: record.revision, operation: 'correct',
      from: record.from, to: record.to ?? '' };
  }
  if (!record) return { id: null, revision: 0, operation: 'add', from: date, to: '' };
  const canSuggest = isProfileDate(date) && date >= record.from && (record.to === null || date < record.to);
  return { id: record.id, revision: record.revision, operation: 'version',
    from: canSuggest ? date : '', to: record.to ?? '' };
}

/** Enforce the selected operation at save, not only through the visible form. */
export function applyProfileEdit(
  profile: AthleteProfile, plan: ProfileEditPlan, candidate: ProfileRecord,
): AthleteProfile {
  const current = normaliseProfileTimeline(profile);
  const existing = current.records.find(record => record.id === candidate.id);
  if (!isProfileDate(candidate.from) || candidate.from < '1900-01-01') {
    throw new Error('Effective start must be on or after 1900-01-01.');
  }
  switch (plan.operation) {
    case 'correct': {
      if (!plan.id || !existing || candidate.id !== plan.id ||
          existing.kind !== candidate.kind || existing.revision !== plan.revision ||
          candidate.revision !== plan.revision + 1 ||
          (candidate.version !== undefined && candidate.version !== existing.version)) {
        throw new Error('The selected history record changed. Reopen it from Configuration History.');
      }
      if (!continuousKinds.includes(existing.kind)) return putProfileRecord(current, candidate);
      const ordered = current.records.filter(r => r.kind === existing.kind).sort(timelineOrder);
      const index = ordered.findIndex(r => r.id === existing.id);
      const replacement = { ...candidate, version: existing.version, to: existing.to };
      if ((index > 0 && timelineOrder(ordered[index - 1], replacement) > 0) ||
          (index + 1 < ordered.length && timelineOrder(replacement, ordered[index + 1]) > 0)) {
        throw new Error('Start date must remain between adjacent versions. Correct the relevant history record instead.');
      }
      const replaced = current.records.map(r => r.id === existing.id ? replacement : r);
      // The edited record already carries its incremented technical revision.
      const chained = chainRecords(replaced, existing.kind).map(r =>
        r.id === existing.id ? { ...r, revision: candidate.revision } : r);
      return validateAthleteProfile({ ...current,
        records: [...replaced.filter(r => r.kind !== existing.kind), ...chained] });
    }
    case 'version':
      if (!plan.id) throw new Error('Select an existing record to create a new version.');
      return createProfileVersion(current, plan.id, plan.revision, candidate);
    case 'add': {
      if (plan.id !== null || existing || candidate.revision !== 1 || candidate.version !== undefined) {
        throw new Error('A new dated record requires a new identity. Use Configuration History for corrections.');
      }
      if (!continuousKinds.includes(candidate.kind)) return putProfileRecord(current, candidate);
      const first = current.records.find(r => r.kind === candidate.kind);
      if (first && candidate.from >= first.from) {
        throw new Error('A dated version already exists on that date. Inspect that date and create a new version from its effective record.');
      }
      return putProfileRecord(current, { ...candidate, to: first?.from ?? null });
    }
  }
}


/** Visible athlete configuration types use a continuous SCD timeline.
 * Hidden multisport thresholds retain their existing interval contract.
 */
const continuousKinds: readonly ProfileKind[] = [
  'cp', 'manualCP', 'manualWPrime', 'bodyMassKg', 'maxHR', 'restingHR',
  'cpMode', 'powerZoneDefinitions', 'hrZoneDefinitions',
];

function timelineOrder(a: ProfileRecord, b: ProfileRecord): number {
  return a.from.localeCompare(b.from) || (a.version ?? Number.MAX_SAFE_INTEGER) -
    (b.version ?? Number.MAX_SAFE_INTEGER);
}

function chainRecords(records: readonly ProfileRecord[], kind: ProfileKind): ProfileRecord[] {
  const ordered = records.filter(r => r.kind === kind).sort(timelineOrder);
  return ordered.map((record, index) => {
    const to = ordered[index + 1]?.from ?? null;
    return record.to === to ? record : { ...record, to, revision: record.revision + 1 };
  });
}

/** Validate legacy intervals first, then extend each valid visible interval
 * to its successor (or open end). Never silently repair corrupt overlaps.
 */
export function normaliseProfileTimeline(input: unknown): AthleteProfile {
  const profile = validateAthleteProfile(input);
  if (profile.records.some(r => continuousKinds.includes(r.kind) && r.from < '1900-01-01')) {
    throw new Error('Dated athlete configurations must start on or after the baseline date 1900-01-01.');
  }
  const records = [
    ...profile.records.filter(r => !continuousKinds.includes(r.kind)),
    ...continuousKinds.flatMap(kind => sequenceRecords(chainRecords(profile.records, kind))),
  ];
  // Earlier candidates reserved deleted version numbers. Visible configuration
  // versions are now sequential; retain legacy metadata only for hidden kinds.
  const versionHighWater = Object.fromEntries(Object.entries(profile.versionHighWater ?? {})
    .filter(([kind]) => !continuousKinds.includes(kind as ProfileKind)));
  return validateAthleteProfile({ ...profile, records, versionHighWater });
}

/** Compact business version numbers in allocation order, preserving identity,
 * technical write revision and same-day ordering. Numeric labels are not keys.
 */
function sequenceRecords(records: readonly ProfileRecord[]): ProfileRecord[] {
  return [...records].sort((a,b) => (a.version ?? 0) - (b.version ?? 0))
    .map((record,index) => record.version === index + 1 ? record
      : { ...record, version: index + 1 });
}

/** Delete one dated parameter version, reconnect dates, and compact numbering.
 * Zone-set deletion is disabled until independent zone histories are integrated.
 */
export function deleteProfileVersion(profile: AthleteProfile, id: string, expectedRevision: number): AthleteProfile {
  const current = normaliseProfileTimeline(profile);
  const target = current.records.find(r => r.id === id);
  if (!target || target.revision !== expectedRevision || !continuousKinds.includes(target.kind)) {
    throw new Error('The selected dated version changed or is unavailable. Reopen Configuration History.');
  }
  if (target.kind === 'powerZoneDefinitions' || target.kind === 'hrZoneDefinitions') {
    throw new Error('Zone versions must be deleted by zone number, not as a complete set.');
  }
  const remaining = current.records.filter(r => r.id !== id);
  return validateAthleteProfile({
    ...current,
    records: [...remaining.filter(r => r.kind !== target.kind), ...sequenceRecords(chainRecords(remaining, target.kind))],
  });
}
