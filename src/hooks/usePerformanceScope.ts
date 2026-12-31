import { useEffect, useMemo, useState } from 'react';
import type { HistoricalActivity, PMCDataPoint } from '../types';
import { formatLocalDate } from '../lib/utils';
import { inPerformancePeriod, performancePopulation, performanceBestCurve, performanceBuckets, performanceOverview, presetPeriod } from '../lib/performanceScope';
import type { PerformancePeriod, PerformancePreset, PerformanceGrain } from '../lib/performanceScope';

/** Separate history presentation from the Activity page's current-state analytics. */
export function usePerformanceScope(
  history: HistoricalActivity[], timezone: string | null, stale: ReadonlySet<string>,
  loadGrain: PerformanceGrain, volumeGrain: PerformanceGrain,
  calculatePMC: (history: { date: string; bikeScore: number; relativeIntensity?: number }[]) => Promise<PMCDataPoint[]>,
) {
  const [preset, setPreset] = useState<PerformancePreset>('all');
  const [custom, setCustom] = useState<NonNullable<PerformancePeriod> | null>(null);
  const today = formatLocalDate(new Date());
  const period = useMemo(() => preset === 'custom' ? custom : presetPeriod(preset, today), [preset, custom, today]);
  const population = useMemo(() => performancePopulation(history, timezone, period), [history, timezone, period]);
  const blocked = population.unknownDates > 0 || population.predecessors.some(({ activity }) => stale.has(activity.id));
  const loadBlocked = population.unknownDates > 0 || population.scoped.some(({ activity }) => stale.has(activity.id));
  const bestCurve = useMemo(() => performanceBestCurve(population.scoped, stale), [population, stale]);
  const overview = useMemo(() => performanceOverview(population.scoped, stale, loadBlocked), [population, stale, loadBlocked]);
  const load = useMemo(() => loadBlocked ? [] : performanceBuckets(population.scoped, period, loadGrain, today, stale),
    [population, period, loadGrain, today, stale, loadBlocked]);
  const volume = useMemo(() => performanceBuckets(population.scoped, period, volumeGrain, today, stale, loadBlocked),
    [population, period, volumeGrain, today, stale, loadBlocked]);
  const inputs = useMemo(() => blocked ? [] : population.predecessors.map(({ date, activity: h }) => ({
    date,
    bikeScore: Number.isFinite(h.bikeScore) ? h.bikeScore : 0,
    relativeIntensity: Number.isFinite(h.relativeIntensity) ? h.relativeIntensity
      : (h.xPower && h.cp && h.cp > 0 ? Number((h.xPower / h.cp).toFixed(2)) : undefined),
  })), [population, blocked]);
  const key = JSON.stringify([today, inputs]);
  const [result, setResult] = useState<{ key: string; points: PMCDataPoint[]; failed: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!inputs.length) { setResult(null); return; }
    calculatePMC(inputs).then(points => {
      if (!cancelled) setResult({ key, points, failed: false });
    }).catch(() => {
      if (!cancelled) setResult({ key, points: [], failed: true });
    });
    return () => { cancelled = true; };
  }, [key, calculatePMC]);
  const pmc = !blocked && result?.key === key ? result.points.filter(point => inPerformancePeriod(point.date, period)) : [];
  const summary = pmc.filter(point => !point.isPredictive).at(-1) ?? null;
  return { preset, setPreset, custom, setCustom, period, today, population, overview, blocked, loadBlocked, bestCurve, load, volume, pmc, summary,
    pmcPending: inputs.length > 0 && result?.key !== key,
    pmcFailed: result?.key === key && result.failed };
}
