import { CURVE_METRICS, bestDurationCurve, finite, hasQualifiedPower, metricValue, qualifiedTimeline, type CurveMetric } from './activityAnalytics.ts';
import type { MetricCurves } from './historicalMetricCurves.ts';
import type { ActivitySummary, CyclingDataPoint } from '../types.ts';

export const CURVE_METHOD_VERSION = 'covered-duration-v1' as const;
export type ActivityCurveIdentity = { id: string; date: string; sourceRevision: string };
export type ActivityMetricCurveRecord = ActivityCurveIdentity & {
  methodVersion: typeof CURVE_METHOD_VERSION;
  analyticalIdentity: string;
  calculatedAt: string;
  curves: MetricCurves;
  coverage: { elapsedSeconds: number | null; coveredSeconds: Record<CurveMetric, number> };
  /** The existing duration engine does not expose the winning interval. */
  intervalOffsets: null;
};

/** At admission, mutation or backfill only. Catalogue dates and source revision are separate. */
export async function analyticalFingerprint(summary: ActivitySummary, points: readonly CyclingDataPoint[]): Promise<string> {
  const manual = summary.source === 'manual';
  const observations = manual ? [] : points;
  const inputs = observations.map(point => {
    const timestamp = point.timestamp instanceof Date ? point.timestamp.getTime() : typeof point.timestamp === 'string' ? Date.parse(point.timestamp) : NaN;
    return [finite(timestamp), ...CURVE_METRICS.map(metric => finite(point[metric]))];
  });
  const canonical = JSON.stringify([CURVE_METHOD_VERSION, manual, summary.powerProcessing?.origin ?? null, hasQualifiedPower(summary, observations), inputs]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return 'sha256:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** The caller must verify catalogue eligibility, date attribution and the exact source revision. */
export async function materialiseActivityCurve(identity: ActivityCurveIdentity, summary: ActivitySummary, points: readonly CyclingDataPoint[]): Promise<ActivityMetricCurveRecord | null> {
  if (summary.source === 'manual') return null;
  const timeline = qualifiedTimeline(points);
  const power = hasQualifiedPower(summary, points);
  const curves = Object.fromEntries(CURVE_METRICS.map(metric => [metric, bestDurationCurve(timeline, metric, power)])) as MetricCurves;
  if (!CURVE_METRICS.some(metric => curves[metric].some(point => point.value !== null))) return null;
  const coveredSeconds = Object.fromEntries(CURVE_METRICS.map(metric => [metric, timeline.intervals.reduce((sum, interval) =>
    sum + (metricValue(interval.from, metric, power) === null ? 0 : interval.end - interval.start), 0) / 1000])) as Record<CurveMetric, number>;
  return {
    ...identity, methodVersion: CURVE_METHOD_VERSION,
    analyticalIdentity: await analyticalFingerprint(summary, points), calculatedAt: new Date().toISOString(),
    curves, coverage: { elapsedSeconds: timeline.span, coveredSeconds }, intervalOffsets: null,
  };
}
