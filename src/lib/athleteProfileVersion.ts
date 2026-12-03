import { isProfileDate, validateAthleteProfile } from './athleteProfile.ts';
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
  if (!isProfileDate(successor.from) || successor.from <= previous.from ||
      (previous.to !== null && successor.from >= previous.to)) {
    throw new Error('New effective date must be later than ' + previous.from +
      (previous.to === null ? '.' : ' and earlier than ' + previous.to + '.') +
      ' For a correction to the existing start date, use Correct / close.');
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
