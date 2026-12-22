import { metricValue, type Timeline } from './activityAnalytics.ts';
import type { CyclingDataPoint, Zone } from '../types.ts';

export const ELAPSED_ZONES_METHOD = 'processed-elapsed-zones-v1';

export type ZoneMetric = 'power' | 'heartRate' | 'cadence';
export type ZoneBand = Zone & { exactZero?: boolean };
export type ZoneSegment = { startMs: number; endMs: number; bucket: number };

function timestampMs(point: CyclingDataPoint): number {
  return point.timestamp instanceof Date ? point.timestamp.getTime() : Date.parse(point.timestamp);
}

/** Both output views use the same buckets. Bucket indices identify ranges independently of titles. */
export function calculateElapsedZones(
  timeline: Timeline, metric: ZoneMetric, bands: readonly ZoneBand[], points: readonly CyclingDataPoint[],
  powerAvailable = true,
) {
  if (timeline.span === null || timeline.span <= 0 || bands.length === 0) return null;
  const elapsedMs = Math.round(timeline.span * 1000);
  const unknown = bands.length;
  const buckets = [...bands.map(band => ({ name: band.name, color: band.color, elapsedMs: 0 })),
    { name: 'Unknown', color: '#64748b', elapsedMs: 0 }];
  const segments: ZoneSegment[] = [];

  function append(startMs: number, endMs: number, bucket: number) {
    if (endMs <= startMs) return;
    buckets[bucket].elapsedMs += endMs - startMs;
    const previous = segments.at(-1);
    if (previous?.bucket === bucket && previous.endMs === startMs) previous.endMs = endMs;
    else segments.push({ startMs, endMs, bucket });
  }

  let endMs = 0;
  for (const interval of timeline.intervals) {
    append(endMs, interval.start, unknown);
    let value = metricValue(interval.from, metric, powerAvailable);
    const time = timestampMs(interval.from);
    for (let i = interval.index - 1; value !== null && i >= 0 && timestampMs(points[i]) === time; i--) {
      if (metricValue(points[i], metric, powerAvailable) !== value) value = null;
    }
    const index = value === null ? -1 : bands.findIndex(band =>
      band.exactZero ? value === 0 : value >= band.min && value < band.max);
    append(interval.start, interval.end, index < 0 ? unknown : index);
    endMs = interval.end;
  }
  append(endMs, elapsedMs, unknown);
  return { method: ELAPSED_ZONES_METHOD, elapsedMs, buckets, segments, unknownMs: buckets[unknown].elapsedMs };
}

/** Allocate displayed tenths of a percent by largest remainder, with ties in zone order. */
export function zoneDisplayPercentages(durations: readonly number[], elapsedMs: number): number[] {
  const shares = durations.map(duration => duration * 1000 / elapsedMs);
  const tenths = shares.map(Math.floor);
  const left = 1000 - tenths.reduce((total, value) => total + value, 0);
  const order = shares.map((share, index) => ({ index, remainder: share - tenths[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of order.slice(0, left)) tenths[index]++;
  return tenths.map(value => value / 10);
}
