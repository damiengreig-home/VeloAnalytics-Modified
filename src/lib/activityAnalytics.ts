import type { ActivitySummary, CyclingDataPoint } from '../types.ts';

export const CURVE_METRICS = ['power', 'speed', 'heartRate', 'cadence'] as const;
export type CurveMetric = typeof CURVE_METRICS[number];
export const CURVE_DURATIONS = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600] as const;
export const SPLIT_DURATIONS = [5, 60, 300, 1200, 3600] as const;
export const MAX_GAP_MS = 5000;
export const GRADE_WINDOW_M = 20;
export const GRADIENT_CLASSES = ['flat', 'ascent', 'descent'] as const;
export type GradientClass = typeof GRADIENT_CLASSES[number];
export type Interval = { index: number; start: number; end: number; from: CyclingDataPoint; to: CyclingDataPoint };
export type Timeline = { span: number | null; intervals: Interval[]; lastTime: number | null };
export type Statistics = { min: number | null; avg: number | null; max: number | null };
export type CurvePoint = { duration: number; value: number | null };

export function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function hasQualifiedPower(summary: ActivitySummary, points: readonly CyclingDataPoint[]): boolean {
  const origin = summary.powerProcessing?.origin;
  return origin === 'source' || origin === 'virtual' || (origin === undefined && points.some(p => (finite(p.power) ?? 0) > 0));
}

export function metricValue(point: CyclingDataPoint, key: CurveMetric, powerAvailable = true): number | null {
  const value = finite(point[key]);
  if (value === null || value < 0 || (key === 'heartRate' && value === 0) || (key === 'power' && !powerAvailable)) return null;
  return value;
}

/** Processed record clock, not FIT timer events. Left observation applies only until the next record, at most 5 s. */
export function qualifiedTimeline(points: readonly CyclingDataPoint[]): Timeline {
  const times = points.map(p => p.timestamp instanceof Date ? p.timestamp.getTime() : typeof p.timestamp === 'string' ? Date.parse(p.timestamp) : NaN);
  if (times.length < 2 || times.some((t, i) => !Number.isFinite(t) || (i > 0 && t < times[i - 1]))) return { span: null, intervals: [], lastTime: null };
  const base = times[0];
  const intervals: Interval[] = [];
  for (let i = 0; i < times.length - 1; i++) {
    const dt = times[i + 1] - times[i];
    if (dt > 0 && dt <= MAX_GAP_MS) intervals.push({ index: i, start: times[i] - base, end: times[i + 1] - base, from: points[i], to: points[i + 1] });
  }
  return { span: (times[times.length - 1] - base) / 1000, intervals, lastTime: times[times.length - 1] };
}

function lowerBound(values: readonly number[], target: number): number {
  let lo = 0, hi = values.length;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (values[mid] < target) lo = mid + 1; else hi = mid; }
  return lo;
}

function adjacent(a: Interval, b: Interval): boolean { return a.index + 1 === b.index && a.end === b.start; }

/** Exact maximum for a piecewise-constant covered run: a maximum occurs when either window edge meets an interval boundary. */
export function bestDurationCurve(timeline: Timeline, metric: CurveMetric, powerAvailable: boolean, durations: readonly number[] = CURVE_DURATIONS): CurvePoint[] {
  const best = durations.map((): number | null => null);
  let boundaries: number[] = [], integrals: number[] = [], values: number[] = [];
  function finishRun() {
    if (!values.length) return;
    const first = boundaries[0], last = boundaries[boundaries.length - 1];
    durations.forEach((seconds, i) => {
      const width = seconds * 1000;
      if (!Number.isFinite(width) || width <= 0 || last - first < width) return;
      let peak = best[i] ?? -Infinity;
      // Both scans are monotone; each integral cursor advances at most once per boundary.
      let cursor = 0;
      function integralAt(t: number): number {
        while (cursor + 1 < boundaries.length && boundaries[cursor + 1] <= t) cursor++;
        return integrals[cursor] + (t === boundaries[cursor] ? 0 : values[cursor] * (t - boundaries[cursor]));
      }
      for (let j = 0; j < boundaries.length && boundaries[j] + width <= last; j++) {
        peak = Math.max(peak, (integralAt(boundaries[j] + width) - integrals[j]) / width);
      }
      cursor = 0;
      for (let j = 0; j < boundaries.length; j++) {
        if (boundaries[j] - width < first) continue;
        peak = Math.max(peak, (integrals[j] - integralAt(boundaries[j] - width)) / width);
      }
      if (Number.isFinite(peak)) best[i] = peak;
    });
    boundaries = []; integrals = []; values = [];
  }
  let previous: Interval | undefined;
  for (const interval of timeline.intervals) {
    const value = metricValue(interval.from, metric, powerAvailable);
    if (value === null || (previous && !adjacent(previous, interval))) finishRun();
    if (value !== null) {
      if (!values.length) { boundaries.push(interval.start); integrals.push(0); }
      values.push(value); boundaries.push(interval.end);
      integrals.push(integrals[integrals.length - 1] + value * (interval.end - interval.start));
    }
    previous = interval;
  }
  finishRun();
  return durations.map((duration, i) => ({ duration, value: best[i] }));
}

/** Derive grade only from contiguous, increasing-distance intervals with finite elevation, not possibly synthetic slope zeroes. */
export function qualifiedGrades(timeline: Timeline): Map<number, number> {
  const grades = new Map<number, number>();
  let run: Interval[] = [];
  function finishRun() {
    if (!run.length) return;
    const points = [run[0].from, ...run.map(i => i.to)];
    const distances = points.map(p => p.distance!);
    const first = distances[0], last = distances[distances.length - 1];
    if (last - first >= GRADE_WINDOW_M) {
      run.forEach((interval, i) => {
        const middle = (distances[i] + distances[i + 1]) / 2;
        const target = Math.max(first, Math.min(middle - GRADE_WINDOW_M / 2, last - GRADE_WINDOW_M));
        const at = lowerBound(distances, target);
        const left = distances[at] === target ? at : at - 1;
        const right = lowerBound(distances, target + GRADE_WINDOW_M);
        if (left < 0 || right >= distances.length) return;
        const grade = 100 * (points[right].altitude! - points[left].altitude!) / (distances[right] - distances[left]);
        if (Number.isFinite(grade)) grades.set(interval.index, grade);
      });
    }
    run = [];
  }
  for (const interval of timeline.intervals) {
    const d1 = finite(interval.from.distance), d2 = finite(interval.to.distance);
    const eligible = d1 !== null && d2 !== null && d1 >= 0 && d2 > d1 && finite(interval.from.altitude) !== null && finite(interval.to.altitude) !== null;
    if (!eligible || (run.length && !adjacent(run[run.length - 1], interval))) finishRun();
    if (eligible) run.push(interval);
  }
  finishRun();
  return grades;
}

export function gradientClass(grade: number): GradientClass {
  const epsilon = 1e-10; // Floating-point tolerance only, not gradient rounding.
  return grade >= 1 - epsilon ? 'ascent' : grade <= -1 + epsilon ? 'descent' : 'flat';
}

function statistics(values: Iterable<{ value: number; weight: number }>): Statistics {
  let min = Infinity, max = -Infinity, sum = 0, weight = 0;
  for (const item of values) {
    if (!Number.isFinite(item.value) || !Number.isFinite(item.weight) || item.weight <= 0) continue;
    min = Math.min(min, item.value); max = Math.max(max, item.value); sum += item.value * item.weight; weight += item.weight;
  }
  return weight > 0 && Number.isFinite(sum) ? { min, avg: sum / weight, max } : { min: null, avg: null, max: null };
}

export function sampleStatistics(points: readonly CyclingDataPoint[], select: (p: CyclingDataPoint) => number | null): Statistics {
  return statistics(points.flatMap(p => { const value = select(p); return value === null ? [] : [{ value, weight: 1 }]; }));
}

export function crankTorque(point: CyclingDataPoint, powerAvailable: boolean): number | null {
  const power = metricValue(point, 'power', powerAvailable), cadence = metricValue(point, 'cadence');
  return power === null || cadence === null || cadence <= 0 ? null : finite(60 * power / (2 * Math.PI * cadence));
}

export function activityTelemetry(summary: ActivitySummary, points: readonly CyclingDataPoint[]) {
  // Manual summaries do not establish record telemetry, even if a compatibility view supplies points.
  const observations = summary.source === 'manual' ? [] : points;
  const timeline = qualifiedTimeline(observations);
  const elapsed = timeline.span !== null && timeline.span > 0 ? timeline.span : finite(summary.duration);
  const powerAvailable = hasQualifiedPower(summary, observations);
  const grades = qualifiedGrades(timeline);
  let active = 0, cadenceCoverage = 0, descent = 0, elevationPairs = 0;
  for (const i of timeline.intervals) {
    const cadence = metricValue(i.from, 'cadence');
    if (cadence !== null) { cadenceCoverage += (i.end - i.start) / 1000; if (cadence > 0) active += (i.end - i.start) / 1000; }
  }
  // Match the existing ascent method: consecutive finite elevation changes, including gaps. No interpolation or session-total fallback for descent.
  for (let i = 1; i < observations.length; i++) {
    const a = finite(observations[i - 1].altitude), b = finite(observations[i].altitude);
    if (a !== null && b !== null) { elevationPairs++; descent += Math.max(0, a - b); }
  }
  const grade = statistics(timeline.intervals.flatMap(i => grades.has(i.index) ? [{ value: grades.get(i.index)!, weight: i.end - i.start }] : []));
  const byGradient = GRADIENT_CLASSES.map(kind => {
    const intervals = timeline.intervals.filter(i => grades.has(i.index) && gradientClass(grades.get(i.index)!) === kind);
    const duration = intervals.reduce((sum, i) => sum + (i.end - i.start) / 1000, 0);
    const distance = intervals.reduce((sum, i) => sum + i.to.distance! - i.from.distance!, 0);
    const averages = Object.fromEntries(CURVE_METRICS.map(metric => [metric, statistics(intervals.flatMap(i => {
      const value = metricValue(i.from, metric, powerAvailable);
      return value === null ? [] : [{ value, weight: i.end - i.start }];
    })).avg])) as Record<CurveMetric, number | null>;
    const stats = statistics(intervals.map(i => ({ value: grades.get(i.index)!, weight: i.end - i.start })));
    return { kind, duration, distance, averages, grade: kind === 'flat' ? stats.avg : kind === 'ascent' ? stats.max : stats.min };
  });
  const classified = byGradient.reduce((sum, g) => sum + g.duration, 0);
  return { timeline, elapsed: elapsed !== null && elapsed >= 0 ? elapsed : null, powerAvailable, active: cadenceCoverage > 0 ? active : null, cadenceCoverage,
    descent: elevationPairs > 0 ? descent : null, elevationPairs, grade, byGradient, classified };
}

/** Absolute display requires attributable start evidence; last processed record is not a verified FIT session end. */
export function activityEndTime(summary: ActivitySummary, timeline: Timeline): string | null {
  const evidence = summary.profileStartEvidence;
  if (!evidence || evidence.basis === 'unknown' || evidence.basis === 'manual' || !evidence.instant || timeline.lastTime === null || timeline.span === null || timeline.span <= 0) return null;
  const start = Date.parse(evidence.instant);
  if (!Number.isFinite(start) || timeline.lastTime < start || timeline.lastTime - timeline.span * 1000 < start - MAX_GAP_MS) return null;
  return new Date(timeline.lastTime).toISOString();
}
