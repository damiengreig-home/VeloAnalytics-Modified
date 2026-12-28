import { calculateElapsedZones, thresholdBands } from './activityZones.ts';
import { qualifiedTimeline } from './activityAnalytics.ts';
import type { ActivitySummary, CyclingDataPoint, PowerCurvePoint } from '../types.ts';
import type { ActivityProfileSnapshot } from './athleteCalculationProfile.ts';
import type { usePerformanceScope } from '../hooks/usePerformanceScope.ts';

export const COACH_CONTEXT_CATEGORIES = [
  { id: 'athlete', label: 'Athlete configuration' },
  { id: 'activity', label: 'Selected activity' },
  { id: 'performance', label: 'Performance period' },
  { id: 'pmc', label: 'Performance management' },
  { id: 'powerCurve', label: 'Power curves' },
  { id: 'dynamics', label: 'Cycling dynamics (balance only)' },
] as const;
export type CoachContextCategory = typeof COACH_CONTEXT_CATEGORIES[number]['id'];
export type CoachContext = Partial<Record<CoachContextCategory, object>>;

type Scope = ReturnType<typeof usePerformanceScope>;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const metric = (value: unknown, unit: string, provenance: string) => finite(value) ? { value, unit, provenance } : undefined;
const positive = (value: unknown, unit: string, provenance: string) => finite(value) && value > 0 ? metric(value, unit, provenance) : undefined;
const curveDurations = new Set([1,2,5,10,20,30,60,120,300,600,1200,1800,3600]);
function curve(points: PowerCurvePoint[] | undefined) {
  return (points ?? []).filter(point => curveDurations.has(point.duration) && finite(point.power) && point.power > 0)
    .slice(0, 13).map(point => ({ duration: point.duration, durationUnit: 's', power: point.power, powerUnit: 'W' }));
}
function profileValue(snapshot: ActivityProfileSnapshot, kind: 'cp' | 'manualCP' | 'manualWPrime' | 'maxHR', unit: string) {
  const input = snapshot.inputs[kind];
  if (!input || !['configured','estimated','configured_baseline'].includes(input.provenance)) return undefined;
  return positive(input.value, unit, input.provenance);
}
function zoneDistribution(activity: ActivitySummary, points: readonly CyclingDataPoint[],
  timeline: ReturnType<typeof qualifiedTimeline>, metric: 'power' | 'heartRate') {
  const { bands } = thresholdBands(activity, metric);
  if (bands.length > 20) return undefined;
  const result = calculateElapsedZones(timeline, metric, bands, points);
  // The existing numbered Coach fields cannot represent an unknown bucket.
  if (!result || result.unknownMs > 0) return undefined;
  return result.buckets.slice(0, -1).map((zone, index) => ({
    zone: index + 1, duration: zone.elapsedMs / 1000, durationUnit: 's',
    proportion: zone.elapsedMs / result.elapsedMs * 100, proportionUnit: '%',
  }));
}

function qualifiedAthleteMetrics(reference: ActivityProfileSnapshot) {
  return {
    criticalPower: profileValue(reference, 'cp', 'W'),
    ...(reference.schemaVersion === 2 ? {} : { manualCriticalPower: profileValue(reference, 'manualCP', 'W') }),
    manualWPrime: profileValue(reference, 'manualWPrime', 'J'),
    maximumHeartRate: profileValue(reference, 'maxHR', 'BPM'),
  };
}
export function hasQualifiedCoachAthleteContext(reference: ActivityProfileSnapshot): boolean {
  return Boolean(reference.date.date && Object.values(qualifiedAthleteMetrics(reference)).some(Boolean));
}

/** Strict field projection: never serialise a summary, profile, history row, name or identifier. */
export function buildCoachContext(
  reference: ActivityProfileSnapshot,
  selected: ActivitySummary | null,
  scope: Scope,
  stale: ReadonlySet<string>,
  points: readonly CyclingDataPoint[] = [],
): CoachContext {
  const result: CoachContext = {};
  const athlete = {
    date: reference.date.date,
    qualification: 'effective reference profile; default and unknown values withheld',
    ...qualifiedAthleteMetrics(reference),
  };
  if (hasQualifiedCoachAthleteContext(reference)) result.athlete = athlete;
  const activity = selected && (selected.sportCategory ?? 'cycling') === 'cycling' && selected.profileSnapshot?.date.date ? selected : null;
  if (activity) {
    const snapshot = activity.profileSnapshot!;
    const timeline = qualifiedTimeline(activity.source === 'manual' ? [] : points);
    const origin = activity.powerProcessing?.origin;
    const powerQualified = origin === 'source' || origin === 'virtual';
    const applied = activity.powerModel?.applied;
    const cpQualified = applied?.cpSource === 'manual' || applied?.cpSource === 'activity_estimate';
    const wPrimeQualified = applied?.wPrimeSource === 'manual' || applied?.wPrimeSource === 'activity_estimate';
    const loadQualified = powerQualified && cpQualified && activity.stressSource === 'bikeScore';
    const raw = 'activity summary; sample coverage not established';
    result.activity = {
      date: snapshot.date.date,
      dateProvenance: snapshot.date.provenance,
      qualification: 'current effective profile; zone durations use complete processed elapsed coverage',
      duration: positive(activity.duration, 's', raw),
      distance: metric(activity.distance, 'm', raw),
      ascent: metric(activity.totalAscent, 'm', raw),
      averageHeartRate: positive(activity.avgHeartRate, 'BPM', raw),
      averageCadence: positive(activity.avgCadence, 'RPM', raw),
      powerOrigin: powerQualified ? origin : undefined,
      averagePower: powerQualified ? positive(activity.avgPower, 'W', origin) : undefined,
      maximumPower: powerQualified ? positive(activity.maxPower, 'W', origin) : undefined,
      xPower: powerQualified ? positive(activity.xPower, 'W', origin) : undefined,
      appliedCriticalPower: applied && cpQualified ? positive(applied.cp, 'W', snapshot.schemaVersion === 2 && applied.cpSource === 'manual' ? 'effective_reference_cp' : applied.cpSource) : undefined,
      appliedWPrime: applied && wPrimeQualified ? positive(applied.wPrime, 'J', applied.wPrimeSource) : undefined,
      relativeIntensity: loadQualified ? positive(activity.relativeIntensity, 'ratio', 'application-derived') : undefined,
      bikeScore: loadQualified ? metric(activity.bikeScore, 'score', 'application-derived') : undefined,
      powerZones: powerQualified ? zoneDistribution(activity, points, timeline, 'power') : undefined,
      heartRateZones: activity.avgHeartRate && activity.avgHeartRate > 0 ? zoneDistribution(activity, points, timeline, 'heartRate') : undefined,
    };
    const dynamics = activity.cyclingDynamics;
    if (origin === 'source' && dynamics?.hasDynamics && finite(dynamics.avgLeftBalance) && finite(dynamics.avgRightBalance) &&
        dynamics.avgLeftBalance > 0 && dynamics.avgLeftBalance <= 100 && dynamics.avgRightBalance > 0 && dynamics.avgRightBalance <= 100 && Math.abs(dynamics.avgLeftBalance + dynamics.avgRightBalance - 100) <= 2) {
      result.dynamics = { date: snapshot.date.date, qualification: 'source-power summary with valid paired balance; sensor coverage not established',
        left: metric(dynamics.avgLeftBalance, '%', 'activity summary'), right: metric(dynamics.avgRightBalance, '%', 'activity summary') };
    }
  }
  const rows = scope.population.scoped;
  const period = scope.period ?? (rows.length ? { start: rows[0].date, end: rows[rows.length-1].date } : null);
  if (rows.length && period) {
    const aggregate = (field: 'duration' | 'distance' | 'elevation') => scope.volume.reduce((sum, bucket) => sum + bucket[field], 0);
    const loadQualified = !scope.loadBlocked && rows.every(row => finite(row.activity.bikeScore));
    result.performance = {
      period, includedCyclingActivities: rows.length,
      unattributableCyclingActivities: scope.population.unknownDates,
      qualification: 'existing Performance period; raw volume excludes unattributable dates and may contain missing-as-zero values',
      duration: metric(aggregate('duration'), 's', 'raw application volume'),
      distance: metric(aggregate('distance'), 'm', 'raw application volume'),
      ascent: metric(aggregate('elevation'), 'm', 'raw application volume'),
      cyclingLoad: loadQualified ? metric(scope.load.reduce((sum, bucket) => sum + bucket.bikeScore, 0), 'score', 'application-qualified cycling load') : undefined,
      loadStatus: loadQualified ? 'qualified' : 'withheld',
    };
  }
  if (!scope.blocked && !scope.pmcPending && !scope.pmcFailed && scope.summary && !scope.summary.isPredictive) {
    const point = scope.summary;
    result.pmc = { date: point.date, period, qualification: 'qualified cycling PMC with application carry-in',
      fitness: metric(point.lts, 'score', 'application-derived'),
      fatigue: metric(point.sts, 'score', 'application-derived'),
      form: metric(point.sb, 'score', 'application-derived') };
  }
  const activityOrigin = activity?.powerProcessing?.origin;
  const activityCurve = activityOrigin === 'source' || activityOrigin === 'virtual' ? curve(activity?.powerCurve) : [];
  const historicalEligible = !scope.population.unknownDates && !rows.some(row => stale.has(row.activity.id));
  const historicalCurve = historicalEligible ? curve(scope.bestCurve) : [];
  if (activityCurve.length || historicalCurve.length) result.powerCurve = {
    selectedActivity: activityCurve.length ? { date: activity?.profileSnapshot?.date.date, powerOrigin: activityOrigin, values: activityCurve } : undefined,
    performance: historicalCurve.length ? { period, qualification: 'application period bests; source and virtual power may be mixed', values: historicalCurve } : undefined,
  };
  return result;
}

export function selectedCoachContext(available: CoachContext, selected: readonly CoachContextCategory[]): string {
  const result: CoachContext = {};
  for (const { id } of COACH_CONTEXT_CATEGORIES) if (selected.includes(id) && available[id]) result[id] = available[id];
  return Object.keys(result).length ? JSON.stringify(result) : '';
}
