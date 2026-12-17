import { CURVE_DURATIONS, CURVE_METRICS, type CurveMetric } from './activityAnalytics.ts';
import type { HistoricalMetricResult } from './historicalMetricCurves.ts';
import type { PerformancePeriod } from './performanceScope.ts';

export type CurveContribution = Pick<HistoricalMetricResult, 'id' | 'date' | 'curves'>;
export type HistoricalBestPoint = { duration: number; value: number | null; activityId: string | null; activityDate: string | null };
export type HistoricalBest = Record<CurveMetric, HistoricalBestPoint[]>;
export type HistoricalChangePoint = { date: string; allTimeBest: HistoricalBest; rolling90DayBest: HistoricalBest };

function emptyBest(): HistoricalBest {
  return Object.fromEntries(CURVE_METRICS.map(metric => [metric, CURVE_DURATIONS.map(duration => ({ duration, value: null, activityId: null, activityDate: null }))])) as HistoricalBest;
}

function addContribution(best: HistoricalBest, row: CurveContribution): void {
  for (const metric of CURVE_METRICS) {
    for (const candidate of row.curves[metric]) {
      if (candidate.value === null || !Number.isFinite(candidate.value)) continue;
      const index = CURVE_DURATIONS.findIndex(duration => duration === candidate.duration);
      if (index < 0) continue;
      const previous = best[metric][index];
      const winsTie = previous.activityDate !== null && previous.activityId !== null &&
        (row.date < previous.activityDate || (row.date === previous.activityDate && row.id < previous.activityId));
      if (previous.value === null || candidate.value > previous.value || (candidate.value === previous.value && winsTie)) {
        best[metric][index] = { duration: candidate.duration, value: candidate.value, activityId: row.id, activityDate: row.date };
      }
    }
  }
}

/** Inputs must be qualified, unique activities with canonical local calendar dates. */
export function aggregateHistoricalBest(rows: readonly CurveContribution[], period: PerformancePeriod = null): HistoricalBest {
  const best = emptyBest();
  for (const row of rows) if (!period || (row.date >= period.start && row.date <= period.end)) addContribution(best, row);
  return best;
}

function offsetDate(date: string, days: number): string {
  const value = new Date(date + 'T00:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Build an initial full index using compact curves only. No telemetry reads. */
export function buildHistoricalChangePoints(rows: readonly CurveContribution[]): HistoricalChangePoint[] {
  const sorted = [...rows].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const dates = [...new Set(sorted.flatMap(row => [row.date, offsetDate(row.date, 90)]))].sort();
  const cumulative = emptyBest();
  let end = 0, start = 0;
  return dates.map(date => {
    while (end < sorted.length && sorted[end].date <= date) addContribution(cumulative, sorted[end++]);
    const first = offsetDate(date, -89);
    while (start < end && sorted[start].date < first) start++;
    return {
      date,
      allTimeBest: Object.fromEntries(CURVE_METRICS.map(metric => [metric, [...cumulative[metric]]])) as HistoricalBest,
      rolling90DayBest: aggregateHistoricalBest(sorted.slice(start, end)),
    };
  });
}

/** The change-point sequence is ordered by date; no future point can contribute. */
export function lookupHistoricalChangePoint(points: readonly HistoricalChangePoint[], date: string): HistoricalChangePoint | null {
  let lo = 0, hi = points.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (points[mid].date <= date) lo = mid + 1;
    else hi = mid;
  }
  return lo === 0 ? null : points[lo - 1];
}
