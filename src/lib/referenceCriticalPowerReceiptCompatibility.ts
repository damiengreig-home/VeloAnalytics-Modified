import type { ActivitySummary, CyclingDataPoint, HistoricalActivity } from '../types.ts';
import type { ActivityStartEvidence } from './activityStartEvidence.ts';
import { resolveEvidenceDate } from './activityStartEvidence.ts';
import { calculationSettings, profileReceiptIntegrity, profileSemanticKey, sameReferenceProfileInputs } from './athleteCalculationProfile.ts';
import type { ActivityProfileSnapshot } from './athleteCalculationProfile.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';
import { resolvePowerModel, validStoredPowerEstimates } from './powerModelEvidence.ts';
import type { PowerModelEvidence } from './powerModelEvidence.ts';

/** Necessary compatibility proof for a legacy calculation receipt. The
 * caller must also verify source custody, activity identity, methodology
 * and catalogue/generation guards before retaining derived data. Never
 * relabel the original stored receipt or infer equivalence from its schema.
 */
export function referenceCPReceiptCompatibility(
  stored: ActivityProfileSnapshot | undefined, current: ActivityProfileSnapshot,
  storedModel: PowerModelEvidence | undefined, defaults: LegacyProfileDefaults,
): boolean {
  if (!profileReceiptIntegrity(stored) || !profileReceiptIntegrity(current) ||
      stored.schemaVersion !== 1 || current.schemaVersion !== 2 ||
      !sameReferenceProfileInputs(stored, current) || !storedModel ||
      !['initial_processing', 'legacy_recalculation'].includes(storedModel.fallbackPath)) return false;
  if (!validStoredPowerEstimates(storedModel.estimated) || !storedModel.applied) return false;
  const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
  if (!positive(storedModel.applied.cp) || !positive(storedModel.applied.wPrime)) return false;
  const before = calculationSettings(stored, defaults);
  const after = calculationSettings(current, defaults);
  const expected = (settings: typeof before) => resolvePowerModel(
    settings.cpMode, settings.manualCP, settings.manualWPrime, storedModel.estimated, storedModel.fallbackPath);
  const previous = expected(before);
  const next = expected(after);
  // Match explicit evidence fields; object-property ordering is not identity.
  const modelKey = (model: PowerModelEvidence) => JSON.stringify([
    model.mode, model.fallbackPath, model.estimated.cp, model.estimated.wPrime,
    model.applied.cp, model.applied.wPrime, model.applied.cpSource, model.applied.wPrimeSource,
  ]);
  try {
    return modelKey(storedModel) === modelKey(previous) && modelKey(previous) === modelKey(next);
  } catch {
    return false;
  }
}

/** Historical evidence of the original calculation receipt. The target key
 * identifies that transition, not necessarily a later current receipt. */
export type ReferenceCPReceiptTransition = {
  previous: ActivityProfileSnapshot;
  targetKey: string;
  method: 'equivalent_applied_inputs' | 'recalculated';
};


function evidenceKey(evidence: ActivityStartEvidence | undefined): string {
  return JSON.stringify(evidence && [evidence.basis,
    'localDate' in evidence ? evidence.localDate : null,
    'instant' in evidence ? evidence.instant : null]);
}

/** Compare the catalogue membership and receipt binding, independently of
 * unrelated presentation changes. Missing or duplicate rows are not custody. */
export function sameProfileRefreshCatalogueEntry(expected: HistoricalActivity | undefined, actual: HistoricalActivity | undefined): boolean {
  if (!expected || !actual) return false;
  const key = (row: HistoricalActivity) => JSON.stringify([row.id, row.date, row.profileInputIdentity,
    evidenceKey(row.profileStartEvidence), row.source, row.sportCategory ?? 'cycling', row.bikeId, row.name]);
  return key(expected) === key(actual);
}

export function verifiedReceiptTransition(previous: ActivitySummary, current: ActivityProfileSnapshot,
  method: ReferenceCPReceiptTransition['method']): ReferenceCPReceiptTransition | undefined {
  if (current.schemaVersion !== 2 || !profileReceiptIntegrity(current) ||
      !profileReceiptIntegrity(previous.profileSnapshot) || previous.profileSnapshot.schemaVersion !== 1) return undefined;
  return { previous: structuredClone(previous.profileSnapshot), targetKey: current.key, method };
}

/** Keep the original archive, including its original target identity, on
 * later source recovery. A new transition is only created from a v1 receipt. */
export function preserveReferenceCPReceipt(previous: ActivitySummary, current: ActivityProfileSnapshot,
  method: ReferenceCPReceiptTransition['method']): ReferenceCPReceiptTransition | undefined {
  return previous.retiredReferenceCPReceipt ? structuredClone(previous.retiredReferenceCPReceipt)
    : verifiedReceiptTransition(previous, current, method);
}

/** Prepare an equivalent receipt replacement, not a persistence operation.
 * The caller must CAS the exact source payload and recheck live profile and
 * catalogue membership before writing. Non-power, unknown-date, incomplete
 * and unbound caches deliberately use recalculation/recovery instead. */
export function prepareEquivalentReferenceCPRefresh(
  previous: ActivitySummary, points: CyclingDataPoint[], current: ActivityProfileSnapshot,
  defaults: LegacyProfileDefaults, catalogue: HistoricalActivity | undefined,
): { summary: ActivitySummary; data: CyclingDataPoint[] } | null {
  const stored = previous.profileSnapshot;
  const evidence = previous.profileStartEvidence;
  if (!catalogue || !stored || !current.date.date || !evidence || evidence.basis === 'unknown' ||
      evidenceKey(evidence) !== evidenceKey(catalogue.profileStartEvidence) ||
      catalogue.date !== current.date.date ||
      JSON.stringify(resolveEvidenceDate(evidence, 'timeZone' in current.date ? current.date.timeZone ?? null : null)) !== JSON.stringify(current.date) ||
      catalogue.source !== previous.source ||
      (catalogue.sportCategory ?? 'cycling') !== (previous.sportCategory ?? 'cycling') ||
      previous.source === 'manual' || !previous.source || previous.retiredReferenceCPReceipt ||
      !referenceCPReceiptCompatibility(stored, current, previous.powerModel, defaults) ||
      catalogue.profileInputIdentity !== profileSemanticKey(stored)) return null;
  const origin = previous.powerProcessing?.origin;
  if (origin !== 'source' && origin !== 'virtual') return null;
  if (origin === 'virtual' && previous.powerProcessing?.virtualRiderMassKg !==
      (calculationSettings(current, defaults).userWeight ?? 75)) return null;
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const validZones = (zones: ActivitySummary['powerZones'], count: number) => Array.isArray(zones) &&
    zones.length === count && zones.every(zone => finite(zone.seconds) && zone.seconds >= 0 &&
      finite(zone.percentage) && zone.percentage >= 0 && zone.percentage <= 100);
  const cfg = calculationSettings(current, defaults);
  if (!finite(previous.duration) || previous.duration <= 0 || !finite(previous.xPower) ||
      !finite(previous.relativeIntensity) || !finite(previous.bikeScore) || previous.stressSource !== 'bikeScore' ||
      !validZones(previous.powerZones, cfg.powerZoneDefinitions.length) ||
      (points.some(point => finite(point.heartRate) && point.heartRate > 0) && !validZones(previous.hrZones, cfg.hrZoneDefinitions.length)) ||
      !points.length || !points.some(point => finite(point.power) && point.power > 0) ||
      !points.every(point => finite(point.wPrimeBalance) && Number.isFinite(new Date(point.timestamp).getTime()))) return null;
  const transition = verifiedReceiptTransition(previous, current, 'equivalent_applied_inputs');
  if (!transition) return null;
  return { summary: { ...previous, profileSnapshot: current, retiredReferenceCPReceipt: transition }, data: points };
}
