import { calculationSettings, profileReceiptIntegrity, sameReferenceProfileInputs } from './athleteCalculationProfile.ts';
import type { ActivityProfileSnapshot } from './athleteCalculationProfile.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';
import { resolvePowerModel } from './powerModelEvidence.ts';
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
  if (!storedModel.estimated || !storedModel.applied) return false;
  const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
  if (![storedModel.estimated.cp, storedModel.estimated.wPrime].every(value => value === null || positive(value)) ||
      !positive(storedModel.applied.cp) || !positive(storedModel.applied.wPrime)) return false;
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
