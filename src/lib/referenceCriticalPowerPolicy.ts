import type { AthleteProfile, ProfileKind, ResolvedValue } from './athleteProfile.ts';

type CPInput = Pick<ResolvedValue<'cp'>, 'value' | 'provenance'>;
type CPKind = Extract<ProfileKind, 'cp' | 'manualCP'>;
export type ReferenceCPAssessment = {
  referenceWatts: number | null;
  manualOverrideWatts: number | null;
  status: 'no_override' | 'equivalent' | 'conflict' | 'missing_reference';
  compatibility: 'legacy_cp_125_to_250' | null;
};
export type ReferenceCPInterval = ReferenceCPAssessment & { from: string | null; to: string | null };

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Explicit distinction between an athlete reference and an unqualified benchmark. */
export function referenceCPProvenance(provenance: CPInput['provenance'] | undefined): string {
  switch (provenance) {
    case 'configured': return 'Configured';
    case 'configured_baseline': return 'Configured baseline';
    case 'legacy': return 'Legacy supplied reference';
    case 'estimated': return 'Estimated benchmark (not configured)';
    case 'default': return 'Default benchmark (not configured)';
    default: return 'Unknown reference';
  }
}

/** Assess configured reference evidence separately from the retired override.
 * Legacy supplied reference values are eligible; defaults and estimates are not.
 * This is a migration assessment, not a calculation receipt or proof of equivalence. */
export function assessReferenceCP(reference?: CPInput, override?: CPInput): ReferenceCPAssessment {
  const explicit = reference && ['configured', 'configured_baseline', 'legacy'].includes(reference.provenance);
  const compatibility = explicit && reference.provenance === 'legacy' && reference.value === 125
    ? 'legacy_cp_125_to_250' : null;
  const referenceWatts = explicit ? (compatibility ? 250 : positive(reference.value)) : null;
  const manualOverrideWatts = positive(override?.value);
  const status = manualOverrideWatts === null ? 'no_override'
    : referenceWatts === null ? 'missing_reference'
    : referenceWatts === manualOverrideWatts ? 'equivalent' : 'conflict';
  return { referenceWatts, manualOverrideWatts, status, compatibility };
}

/** Diagnostic projection of an already validated, normalised legacy profile.
 * Null start represents the undated baseline and dates before the first boundary;
 * it is not a fabricated effective date. Empty same-day records remain evidence
 * but do not resolve. This function neither modifies history nor qualifies receipts. */
export function legacyCPIntervals(profile: Pick<AthleteProfile, 'records' | 'fallbacks'>): ReferenceCPInterval[] {
  const records = profile.records.filter(record =>
    (record.kind === 'cp' || record.kind === 'manualCP') && record.from !== record.to);
  const boundaries = [...new Set(records.flatMap(record => record.to === null
    ? [record.from] : [record.from, record.to]))].sort();
  const starts: (string | null)[] = [null, ...boundaries];
  const effective = (kind: CPKind, date: string | null): CPInput | undefined => {
    const record = date === null ? undefined : records.find(record =>
      record.kind === kind && record.from <= date && (record.to === null || date < record.to));
    return record ? { value: positive(record.value), provenance: record.provenance } : profile.fallbacks[kind];
  };
  return starts.map((from, index) => ({
    from, to: starts[index + 1] ?? null,
    ...assessReferenceCP(effective('cp', from), effective('manualCP', from)),
  }));
}
