import { bestDurationCurve, CURVE_DURATIONS, CURVE_METRICS, hasQualifiedPower, qualifiedTimeline, type CurveMetric, type CurvePoint } from './activityAnalytics.ts';
import type { ActivitySummary, CyclingDataPoint } from '../types.ts';
import type { DatedActivity, PerformancePeriod } from './performanceScope.ts';

export type MetricCurves = Record<CurveMetric, CurvePoint[]>;
export type HistoricalMetricResult = { id: string; date: string; name: string; curves: MetricCurves };
export type HistoricalMetricScan = { rows: HistoricalMetricResult[]; excluded: number; stale: number; unknownDates: number; total: number; completed: number; pending: boolean };

export function recordCurves(summary: ActivitySummary, points: readonly CyclingDataPoint[]): MetricCurves {
  const observations = summary.source === 'manual' ? [] : points;
  const timeline = qualifiedTimeline(observations);
  const power = hasQualifiedPower(summary, observations);
  return Object.fromEntries(CURVE_METRICS.map(metric => [metric, bestDurationCurve(timeline, metric, power)])) as MetricCurves;
}

export function curveAvailable(curves: MetricCurves): boolean {
  return CURVE_METRICS.some(metric => curves[metric].some(point => point.value !== null));
}

export function recentPeriod(today: string): NonNullable<PerformancePeriod> {
  const start = new Date(today + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - 89);
  return { start: start.toISOString().slice(0,10), end: today };
}

export function scopedCurves(rows: readonly HistoricalMetricResult[], period: PerformancePeriod): HistoricalMetricResult[] {
  return period ? rows.filter(row => row.date >= period.start && row.date <= period.end) : [...rows];
}

/** Maximise independently for each metric and duration; never join windows across rides. */
export function bestHistoricalCurves(rows: readonly HistoricalMetricResult[]): MetricCurves {
  return Object.fromEntries(CURVE_METRICS.map(metric => [metric, CURVE_DURATIONS.map(duration => {
    let value: number | null = null;
    for (const row of rows) {
      const point = row.curves[metric].find(point => point.duration === duration);
      if (point && point.value !== null && Number.isFinite(point.value)) value = value === null ? point.value : Math.max(value, point.value);
    }
    return { duration, value };
  })])) as MetricCurves;
}

/** Read one activity at a time, release full observations after summarising, and allow cancellation between reads. */
export async function scanHistoricalMetrics(
  rows: readonly DatedActivity[],
  read: (row: DatedActivity) => Promise<{ summary: ActivitySummary; points: CyclingDataPoint[] } | null>,
  cancelled: () => boolean,
  progress: (completed: number) => void,
  yieldControl: () => Promise<void> = async () => {},
): Promise<{ rows: HistoricalMetricResult[]; excluded: number } | null> {
  const result: HistoricalMetricResult[] = [];
  let excluded = 0;
  for (let i = 0; i < rows.length; i++) {
    if (cancelled()) return null;
    const row = rows[i];
    try {
      const stored = await read(row);
      if (cancelled()) return null;
      if (stored) {
        const curves = recordCurves(stored.summary, stored.points);
        if (curveAvailable(curves)) result.push({ id: row.activity.id, date: row.date, name: row.activity.name, curves });
        else excluded++;
      } else excluded++;
    } catch { excluded++; }
    if (cancelled()) return null;
    progress(i + 1);
    await yieldControl();
  }
  return cancelled() ? null : { rows: result, excluded };
}
