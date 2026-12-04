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
  let unknownDates = 0;
  let missingTimezone = 0;
  let missingStartEvidence = 0;
  for (const activity of history) {
    if (!isCyclingRecord(activity)) continue;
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

export function performanceBuckets(rows: DatedActivity[], period: PerformancePeriod, grain: PerformanceGrain, today: string) {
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
  const result = [];
  const end = bucketStart(last, grain);
  const cursor = utc(bucketStart(first, grain));
  const finite = (value: number | undefined) => Number.isFinite(value) ? value! : 0;
  while (day(cursor) <= end) {
    const key = day(cursor);
    const group = grouped.get(key) ?? [];
    const score = Math.round(group.reduce((sum, a) => sum + finite(a.bikeScore), 0) * 10) / 10;
    let weightedRI = 0, totalWeight = 0;
    for (const a of group) {
      const ri = Number.isFinite(a.relativeIntensity) ? a.relativeIntensity : (a.xPower && a.cp && a.cp > 0 ? Number((a.xPower/a.cp).toFixed(2)) : undefined);
      if (typeof ri !== 'number' || !Number.isFinite(ri) || ri <= 0) continue;
      const weight = Number.isFinite(a.bikeScore) && a.bikeScore > 0 ? a.bikeScore : 1;
      weightedRI += ri * weight; totalWeight += weight;
    }
    result.push({
      relativeIntensity: totalWeight > 0 ? Number((weightedRI / totalWeight).toFixed(2)) : undefined,
      label: grain === 'daily' || grain === 'weekly' ? key : grain === 'monthly' ? key.slice(0, 7) : key.slice(0, 4),
      bikeScore: score, cyclingStress: score,
      duration: group.reduce((sum, a) => sum + finite(a.duration), 0),
      work: group.reduce((sum, a) => sum + (Number.isFinite(a.work) ? a.work! : finite(a.avgPower) * finite(a.duration) / 1000), 0),
      distance: group.reduce((sum, a) => sum + finite(a.distance), 0),
      elevation: group.reduce((sum, a) => sum + finite(a.totalAscent), 0),
    });
    if (grain === 'daily') cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (grain === 'weekly') cursor.setUTCDate(cursor.getUTCDate() + 7);
    else if (grain === 'monthly') cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
    if (cursor.getUTCFullYear() > 9999) break;
  }
  return result;
}
