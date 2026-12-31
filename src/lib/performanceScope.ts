import type { HistoricalActivity, PowerCurvePoint } from '../types.ts';
import { resolveEvidenceDate } from './activityStartEvidence.ts';
import { isProfileDate } from './profileValidation.ts';
import { isCyclingRecord } from './catalogueFilter.ts';

export type PerformancePreset = 'all' | '1year' | '6months' | '3months' | '6weeks' | 'custom';
export type PerformancePeriod = { start: string; end: string } | null;
export type PerformanceGrain = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type DatedActivity = { activity: HistoricalActivity; date: string };

const utc = (date: string) => new Date(date + 'T00:00:00Z');
const day = (date: Date) => date.toISOString().slice(0, 10);

export function validPeriod(start: string, end: string): boolean {
  return isProfileDate(start) && isProfileDate(end) && start <= end;
}

/** Presets use inclusive calendar dates, independent of DST. */
export function presetPeriod(preset: Exclude<PerformancePreset, 'custom'>, today: string): PerformancePeriod {
  if (!isProfileDate(today)) throw new Error('Invalid reference date');
  if (preset === 'all') return null;
  const start = utc(today);
  if (preset === '6weeks') start.setUTCDate(start.getUTCDate() - 41);
  else {
    const months = { '1year': 12, '6months': 6, '3months': 3 }[preset];
    const originalDay = start.getUTCDate();
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() - months);
    const monthEnd = new Date(start);
    monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
    start.setUTCDate(Math.min(originalDay, monthEnd.getUTCDate()));
    start.setUTCDate(start.getUTCDate() + 1);
  }
  return { start: day(start), end: today };
}

export function inPerformancePeriod(date: string, period: PerformancePeriod): boolean {
  return isProfileDate(date) && (!period || (date >= period.start && date <= period.end));
}

export function performancePopulation(history: HistoricalActivity[], timezone: string | null, period: PerformancePeriod) {
  const dated: DatedActivity[] = [];
  const seen = new Set<string>();
  let unknownDates = 0;
  let missingTimezone = 0;
  let missingStartEvidence = 0;
  for (const activity of history) {
    if (!isCyclingRecord(activity)) continue;
    if (activity.id) {
      if (seen.has(activity.id)) continue;
      seen.add(activity.id);
    }
    const { date } = resolveEvidenceDate(activity.profileStartEvidence, timezone);
    if (!date) {
      unknownDates++;
      if (resolveEvidenceDate(activity.profileStartEvidence, 'UTC').date) missingTimezone++;
      else missingStartEvidence++;
      continue;
    }
    dated.push({ activity, date });
  }
  dated.sort((a, b) => a.date.localeCompare(b.date));
  return {
    dated,
    scoped: dated.filter(row => inPerformancePeriod(row.date, period)),
    predecessors: dated.filter(row => !period || row.date <= period.end),
    unknownDates, missingTimezone, missingStartEvidence,
  };
}

export function performanceBestCurve(rows: DatedActivity[], stale: ReadonlySet<string>): PowerCurvePoint[] {
  const durations = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600];
  return durations.map(duration => {
    let power = 0;
    for (const { activity } of rows) {
      if (stale.has(activity.id)) continue;
      const point = (activity.powerCurve || activity.fullSummary?.powerCurve)?.find(p => p.duration === duration);
      if (point && Number.isFinite(point.power)) power = Math.max(power, point.power);
    }
    return { duration, power, label: duration < 60 ? duration + 's' : duration / 60 + 'm' };
  }).filter(point => point.power > 0);
}

/** Start buckets on Monday, first of month or first of year; totals include only scoped rows. */
function bucketStart(date: string, grain: PerformanceGrain): string {
  const value = utc(date);
  if (grain === 'daily') return date;
  if (grain === 'weekly') value.setUTCDate(value.getUTCDate() - (value.getUTCDay() + 6) % 7);
  else if (grain === 'monthly') value.setUTCDate(1);
  else value.setUTCMonth(0, 1);
  return day(value);
}

export const overviewMetrics = ['duration', 'distance', 'elevation', 'work', 'bikeScore'] as const;
export type OverviewMetric = typeof overviewMetrics[number];
type Values = Record<OverviewMetric, number | undefined>;

const positive = (value?: number) => value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined;

// Catalogue persistence can substitute zero for absent volume and dose.
// A zero work value needs corroborating power and duration evidence.
function contribution(activity: HistoricalActivity, stale: boolean, loadBlocked: boolean) {
  const duration = positive(activity.duration);
  const positivePower = positive(activity.avgPower);
  const zeroWork = activity.avgPower === 0 && duration !== undefined && activity.work === 0;
  const fallback = activity.work === undefined && duration && positivePower
    ? positive(positivePower * duration / 1000) : undefined;
  const work = stale ? undefined : zeroWork ? 0 : positive(activity.work) ?? fallback;
  const values: Values = {
    duration,
    distance: positive(activity.distance),
    elevation: positive(activity.totalAscent),
    work,
    bikeScore: loadBlocked ? undefined : positive(activity.bikeScore),
  };
  return {
    values, stale, estimatedWork: work !== undefined && fallback !== undefined,
    estimatedLoad: values.bikeScore !== undefined && activity.stressSource === 'srpe',
  };
}

function aggregate(rows: { values: Values }[]) {
  const totals: Values = { duration: undefined, distance: undefined, elevation: undefined, work: undefined, bikeScore: undefined };
  const counts = { duration: 0, distance: 0, elevation: 0, work: 0, bikeScore: 0 };
  for (const { values } of rows) {
    for (const metric of overviewMetrics) {
      const value = values[metric];
      if (value === undefined) continue;
      totals[metric] = (totals[metric] ?? 0) + value;
      counts[metric]++;
    }
  }
  return { totals, counts };
}

export type PerformanceOverviewData = ReturnType<typeof performanceOverview>;
export type PerformanceBucket = ReturnType<typeof performanceBuckets>[number];

export function performanceOverview(scoped: DatedActivity[], stale: ReadonlySet<string>, loadBlocked: boolean) {
  const rows = scoped.map(({ activity, date }) => ({
    id: activity.id, name: activity.name, date,
    ...contribution(activity, stale.has(activity.id), loadBlocked),
  })).reverse();
  return {
    rows, ...aggregate(rows),
    estimatedWork: rows.filter(row => row.estimatedWork).length,
    estimatedLoad: rows.filter(row => row.estimatedLoad).length,
  };
}

export function performanceBuckets(rows: DatedActivity[], period: PerformancePeriod, grain: PerformanceGrain, today: string,
  stale: ReadonlySet<string> = new Set(), loadBlocked = false) {
  if (!rows.length) return [];
  const first = period?.start ?? rows[0].date;
  const last = period?.end ?? (rows[rows.length - 1].date > today ? rows[rows.length - 1].date : today);
  const grouped = new Map<string, HistoricalActivity[]>();
  for (const { activity, date } of rows) {
    const key = bucketStart(date, grain);
    const group = grouped.get(key) ?? [];
    group.push(activity);
    grouped.set(key, group);
  }
  const end = bucketStart(last, grain);
  const cursor = utc(bucketStart(first, grain));
  const keys: string[] = [];
  const maxBuckets = 3660;
  while (day(cursor) <= end && keys.length <= maxBuckets) {
    keys.push(day(cursor));
    if (grain === 'daily') cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (grain === 'weekly') cursor.setUTCDate(cursor.getUTCDate() + 7);
    else if (grain === 'monthly') cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
    if (cursor.getUTCFullYear() > 9999) break;
  }
  const sparse = keys.length > maxBuckets;
  return (sparse ? [...grouped.keys()] : keys).map(key => {
    const group = grouped.get(key) ?? [];
    const { totals, counts } = aggregate(group.map(a => contribution(a, stale.has(a.id), loadBlocked)));
    const score = group.length ? totals.bikeScore : 0;
    let weightedRI = 0, totalWeight = 0;
    for (const a of group) {
      const ri = Number.isFinite(a.relativeIntensity) ? a.relativeIntensity : (a.xPower && a.cp && a.cp > 0 ? Number((a.xPower/a.cp).toFixed(2)) : undefined);
      if (typeof ri !== 'number' || !Number.isFinite(ri) || ri <= 0) continue;
      const weight = Number.isFinite(a.bikeScore) && a.bikeScore > 0 ? a.bikeScore : 1;
      weightedRI += ri * weight; totalWeight += weight;
    }
    return {
      relativeIntensity: totalWeight > 0 ? Number((weightedRI / totalWeight).toFixed(2)) : undefined,
      label: grain === 'daily' || grain === 'weekly' ? key : grain === 'monthly' ? key.slice(0, 7) : key.slice(0, 4),
      counts, activityCount: group.length, sparse,
      bikeScore: score, cyclingStress: score,
      duration: group.length ? totals.duration : 0,
      distance: group.length ? totals.distance : 0,
      elevation: group.length ? totals.elevation : 0,
      work: group.length ? totals.work : 0,
    };
  });
}
