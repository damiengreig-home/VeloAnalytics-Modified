import { isProfileDate, putProfileRecord, validateAthleteProfile } from './athleteProfile.ts';
import type { AthleteProfile, ProfileRecord } from './athleteProfile.ts';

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
  const existing = profile.records.find(record => record.id === candidate.id);
  switch (plan.operation) {
    case 'correct':
      if (!plan.id || !existing || candidate.id !== plan.id ||
          existing.revision !== plan.revision || candidate.revision !== plan.revision + 1) {
        throw new Error('The selected history record changed. Reopen it from Configuration History.');
      }
      return putProfileRecord(profile, candidate);
    case 'version':
      if (!plan.id) throw new Error('Select an existing record to create a new version.');
      return createProfileVersion(profile, plan.id, plan.revision, candidate);
    case 'add':
      if (plan.id !== null || existing || candidate.revision !== 1) {
        throw new Error('A new dated record requires a new identity. Use Configuration History for corrections.');
      }
      return putProfileRecord(profile, candidate);
  }
}
