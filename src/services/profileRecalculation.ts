import type { ActivitySummary, CyclingDataPoint, HistoricalActivity, StressSource } from '../types.ts';
import { calculateXPower, calculateRI, calculateBikeScore, calculateZones, getZonesFromDefinitions } from './metrics.ts';
import { calculateHRSS, calculateImpliedRI, calculatePaceLoad, calculatePaceZones, calculateSRPE } from './sportUtils.ts';
import { calculationSettings, profileInputsMatch, canQualifyActivityProfileDate } from '../lib/athleteCalculationProfile.ts';
import type { ActivityProfileSnapshot } from '../lib/athleteCalculationProfile.ts';
import type { LegacyProfileDefaults } from '../lib/athleteProfileStorage.ts';
import { prepareEquivalentReferenceCPRefresh, preserveReferenceCPReceipt } from '../lib/referenceCriticalPowerReceiptCompatibility.ts';
import { resolvePowerModel, validStoredPowerEstimates } from '../lib/powerModelEvidence.ts';

export type ProfileRefreshResult =
  | { status: 'refreshed'; summary: ActivitySummary; data: CyclingDataPoint[] }
  | { status: 'blocked'; reason: string };

/**
 * Recompute only profile-dependent derivatives. Do not rerun ingestion, invent
 * original telemetry, replace activity identifiers, or change equipment.
 * Legacy caches without provenance and virtual-power mass changes cannot be
 * safely reconstructed from the processed cache alone.
 */
export async function refreshProfileMetrics(
  previous: ActivitySummary, points: CyclingDataPoint[], current: ActivityProfileSnapshot,
  defaults: LegacyProfileDefaults,
  calculateWPrimeBalance: (points: CyclingDataPoint[], cp: number, wPrime: number) => Promise<number[]>,
  equivalentCatalogue?: HistoricalActivity,
): Promise<ProfileRefreshResult> {
  if (!previous.profileSnapshot || !profileInputsMatch(previous.profileSnapshot, previous.profileSnapshot) || !previous.powerProcessing) {
    return { status: 'blocked', reason: 'Legacy calculation inputs or power origin are not attributable. Re-import the original source to qualify these results.' };
  }
  if (points.length === 0) return { status: 'blocked', reason: 'Stored telemetry is unavailable.' };
  const cfg = calculationSettings(current, defaults);
  const isManual = previous.source === 'manual';
  const sport = previous.sportCategory || 'cycling';
  if (!canQualifyActivityProfileDate(current, sport)) {
    return { status: 'blocked', reason: 'Activity local date unresolved. Recover the original source or configure Local Timezone.' };
  }
  const origin = previous.powerProcessing.origin;
  if (!['source', 'virtual', 'none'].includes(origin)) {
    return { status: 'blocked', reason: 'Stored power origin is unsupported.' };
  }
  if (origin === 'virtual') {
    const mass = cfg.userWeight ?? 75;
    if (previous.powerProcessing.virtualRiderMassKg !== mass) {
      return { status: 'blocked', reason: 'Body mass changed for virtual power. Original-source reprocessing is required; cached virtual power has been retained.' };
    }
  }
  const duration = previous.duration;
  if (!Number.isFinite(duration) || duration <= 0) return { status: 'blocked', reason: 'Stored duration is not usable.' };

  const equivalent = prepareEquivalentReferenceCPRefresh(previous, points, current, defaults, equivalentCatalogue);
  if (equivalent) return { status: 'refreshed', ...equivalent };
  const transition = preserveReferenceCPReceipt(previous, current, 'recalculated');

  // Copy before calculation. The source points remain untouched.
  const data = points.map(p => ({ ...p, timestamp: new Date(p.timestamp) }));
  const powers = data.map(p => p.power || 0);
  const heartRates = data.map(p => p.heartRate || 0).filter(hr => hr > 0);
  const hasPower = !isManual && powers.some(p => p > 0);
  const xPower = hasPower ? calculateXPower(data) : undefined;
  let ri = xPower !== undefined ? calculateRI(xPower, cfg.cp) : undefined;
  let load = xPower !== undefined && ri !== undefined
    ? calculateBikeScore(duration, xPower, ri, cfg.cp) : undefined;
  let stressSource: StressSource = 'bikeScore';
  const paceSport = sport === 'running' || sport === 'swimming';
  if (load === undefined && paceSport) {
    const paceLoad = calculatePaceLoad({
      sportCategory: sport, points: isManual ? undefined : data,
      durationSec: duration, avgSpeedKmh: previous.avgSpeed, swimSummary: previous.swimSummary,
      thresholds: cfg.multisportThresholds,
    });
    if (paceLoad !== undefined && paceLoad > 0) {
      load = paceLoad;
      stressSource = 'paceLoad';
    }
  }
  if (load === undefined) {
    const hr = previous.avgHeartRate;
    const canUseHR = !isManual || (hr !== undefined && hr > cfg.restingHR && hr <= 230);
    const hrss = canUseHR ? calculateHRSS({
      points: !isManual && heartRates.length >= 10 ? data : undefined,
      durationSec: duration, avgHR: hr, maxHR: cfg.maxHR, restingHR: cfg.restingHR,
    }) : undefined;
    if (hrss !== undefined && hrss > 0) {
      load = hrss;
      stressSource = 'hrss';
    } else {
      load = calculateSRPE(duration, previous.rpe ?? (sport === 'strength' ? 6 : 5));
      stressSource = 'srpe';
    }
  }
  if (ri === undefined && load > 0) ri = calculateImpliedRI(load, duration);

  let powerModel = previous.powerModel;
  if (hasPower) {
    if (!powerModel || !['initial_processing', 'legacy_recalculation'].includes(powerModel.fallbackPath) ||
        !validStoredPowerEstimates(powerModel.estimated)) {
      return { status: 'blocked', reason: 'Stored W’ estimation evidence is unavailable.' };
    }
    powerModel = resolvePowerModel(cfg.cpMode, cfg.manualCP, cfg.manualWPrime, powerModel.estimated, powerModel.fallbackPath);
    const balance = await calculateWPrimeBalance(data, powerModel.applied.cp, powerModel.applied.wPrime);
    if (!Array.isArray(balance) || balance.length !== data.length || balance.some(v => !Number.isFinite(v))) {
      return { status: 'blocked', reason: 'W’ balance recalculation did not return a complete valid result.' };
    }
    data.forEach((p, i) => { p.wPrimeBalance = balance[i]; });
  }

  return {
    status: 'refreshed', data,
    summary: {
      ...previous, profileSnapshot: current, powerModel,
      ...(transition ? { retiredReferenceCPReceipt: transition } : {}),
      xPower, relativeIntensity: ri, bikeScore: load, stressSource,
      powerZones: hasPower ? calculateZones(powers, getZonesFromDefinitions(cfg.powerZoneDefinitions, cfg.cp)) : undefined,
      hrZones: !isManual && heartRates.length > 0 ? calculateZones(heartRates, getZonesFromDefinitions(cfg.hrZoneDefinitions, cfg.maxHR)) : undefined,
      paceZones: !isManual && paceSport ? calculatePaceZones(data, sport, cfg.multisportThresholds) : undefined,
      ...(isManual ? {
        maxHeartRate: previous.avgHeartRate === undefined ? undefined : Math.min(cfg.maxHR, Math.round(previous.avgHeartRate * 1.12)),
      } : {}),
    },
  };
}

export interface ProfileRefreshProgress {
  total: number;
  completed: number;
  refreshed: number;
  blocked: { id: string; reason: string }[];
}

/** Bounded, sequential refresh of a fixed set of affected activity IDs. A
 * blocked or failed activity remains unqualified; other items can proceed. */
export async function refreshProfileBatch(ids: readonly string[],
  refresh: (id: string) => Promise<string | null>,
  report: (progress: ProfileRefreshProgress) => void,
): Promise<ProfileRefreshProgress> {
  const unique = [...new Set(ids)];
  let progress: ProfileRefreshProgress = { total: unique.length, completed: 0, refreshed: 0, blocked: [] };
  report(progress);
  for (const id of unique) {
    let reason: string | null;
    try { reason = await refresh(id); }
    catch { reason = 'Recalculation or persistence failed; existing activity data retained.'; }
    progress = {
      total: unique.length, completed: progress.completed + 1,
      refreshed: progress.refreshed + (reason === null ? 1 : 0),
      blocked: reason === null ? progress.blocked : [...progress.blocked, { id, reason }],
    };
    report(progress);
  }
  return progress;
}
