import type { ActivitySummary, HistoricalActivity } from '../types.ts';
import { profileSemanticKey } from './athleteCalculationProfile.ts';
import { sameProfileRefreshCatalogueEntry } from './referenceCriticalPowerReceiptCompatibility.ts';

const HISTORY_KEY = 'veloanalytics_history';

export function stripProfileCatalogueRow(row: HistoricalActivity) {
  const { fullSummary, fullData, originalFile, profileSnapshot, powerModel, powerProcessing, ...rest } = row;
  return rest;
}

/** Reconcile the complete derived catalogue projection, including a date
 * recovered from original source, without changing unrelated row fields. */
export function reconciledProfileCatalogueRow(row: HistoricalActivity, summary: ActivitySummary): HistoricalActivity {
  return {
    ...row, profileStartEvidence: summary.profileStartEvidence,
    profileInputIdentity: summary.profileSnapshot ? profileSemanticKey(summary.profileSnapshot) : undefined,
    date: summary.profileSnapshot?.date.date ?? row.date,
    startTime: summary.startTime.toISOString(),
    cp: summary.profileSnapshot?.inputs.cp.value ?? undefined,
    bikeScore: summary.bikeScore ?? 0, relativeIntensity: summary.relativeIntensity,
    stressSource: summary.stressSource, xPower: summary.xPower,
    duration: summary.duration, distance: summary.distance, work: summary.work,
    avgPower: summary.avgPower, maxPower: summary.maxPower, powerCurve: summary.powerCurve,
    avgHeartRate: summary.avgHeartRate, maxHeartRate: summary.maxHeartRate,
    avgCadence: summary.avgCadence, maxCadence: summary.maxCadence,
    avgSpeed: summary.avgSpeed, avgPaceSecPerKm: summary.avgPaceSecPerKm,
    totalAscent: summary.totalAscent, aerobicDecoupling: summary.aerobicDecoupling,
    fullSummary: { ...summary, name: row.name },
  };
}

/** Reconcile one already-committed source receipt into the lightweight
 * catalogue. Only report success after exact readback. This is not a
 * transaction across IndexedDB and localStorage or a multi-tab lock. */
export function persistProfileCatalogueRow(storage: Pick<Storage, 'getItem' | 'setItem'>,
  expected: HistoricalActivity, replacement: HistoricalActivity): boolean {
  try {
    if (expected.id !== replacement.id) return false;
    const rows: HistoricalActivity[] = JSON.parse(storage.getItem(HISTORY_KEY) ?? '[]');
    if (!Array.isArray(rows)) return false;
    const matches = rows.filter(row => row.id === expected.id);
    if (matches.length !== 1) return false;
    const next = stripProfileCatalogueRow(replacement);
    if (JSON.stringify(matches[0]) === JSON.stringify(next)) return true;
    if (!sameProfileRefreshCatalogueEntry(expected, matches[0])) return false;
    const bytes = JSON.stringify(rows.map(row => row.id === expected.id ? next : row));
    storage.setItem(HISTORY_KEY, bytes);
    return storage.getItem(HISTORY_KEY) === bytes;
  } catch {
    return false;
  }
}
