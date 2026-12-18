export type PowerModelFallbackPath = 'initial_processing' | 'legacy_recalculation';
export const POWER_MODEL_FALLBACKS = {
  initial_processing: { cp: 250, wPrime: 15000 },
  legacy_recalculation: { cp: 250, wPrime: 20000 },
} as const;

type PowerInputSource = 'manual' | 'activity_estimate' | 'default';
export interface PowerModelEvidence {
  mode: 'manual' | 'estimated';
  fallbackPath: PowerModelFallbackPath;
  estimated: { cp: number | null; wPrime: number | null };
  applied: { cp: number; wPrime: number; cpSource: PowerInputSource; wPrimeSource: PowerInputSource };
}
export type ActivityPowerOrigin = 'source' | 'virtual' | 'none';
export interface PowerProcessingEvidence {
  origin: ActivityPowerOrigin;
  virtualRiderMassKg?: number;
  virtualRiderMassSource?: 'profile' | 'default';
}

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Stored evidence must explicitly record both estimates, including null
 * for an unavailable estimate. Do not normalise malformed stored evidence. */
export function validStoredPowerEstimates(value: unknown): value is PowerModelEvidence['estimated'] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const estimate = value as Record<string, unknown>;
  return ['cp', 'wPrime'].every(key => Object.prototype.hasOwnProperty.call(estimate, key) &&
    (estimate[key] === null || positive(estimate[key]) !== null));
}

/** Preserve the established per-path defaults without calling them estimates. */
export function resolvePowerModel(
  mode: 'manual' | 'estimated', manualCP: number | null, manualWPrime: number | null,
  estimate: { cp?: unknown; wPrime?: unknown } | null | undefined,
  fallbackPath: PowerModelFallbackPath,
): PowerModelEvidence {
  const estimated = { cp: positive(estimate?.cp), wPrime: positive(estimate?.wPrime) };
  const cpOverride = mode === 'manual' ? positive(manualCP) : null;
  const wOverride = mode === 'manual' ? positive(manualWPrime) : null;
  const fallback = POWER_MODEL_FALLBACKS[fallbackPath];
  return {
    mode, fallbackPath, estimated,
    applied: {
      cp: cpOverride ?? estimated.cp ?? fallback.cp,
      wPrime: wOverride ?? estimated.wPrime ?? fallback.wPrime,
      cpSource: cpOverride !== null ? 'manual' : estimated.cp !== null ? 'activity_estimate' : 'default',
      wPrimeSource: wOverride !== null ? 'manual' : estimated.wPrime !== null ? 'activity_estimate' : 'default',
    },
  };
}
