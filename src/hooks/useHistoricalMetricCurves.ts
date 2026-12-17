import { useEffect, useMemo, useState } from 'react';
import type { HistoricalActivity, ActivitySummary, CyclingDataPoint } from '../types';
import { performancePopulation } from '../lib/performanceScope';
import { profileInputsMatch, profileSemanticKey } from '../lib/athleteCalculationProfile';
import { scanHistoricalMetrics, type HistoricalMetricScan } from '../lib/historicalMetricCurves';
import { readActivityMetricData } from '../services/storage';
import { PERSISTENT_HISTORY_ENABLED } from '../lib/historicalRuntime.ts';
import { usePersistentHistoricalMetrics, type HistoricalView } from './usePersistentHistoricalMetrics.ts';
import type { HistoricalQuery } from '../services/historicalGenerationStore.ts';

/** Session-only compact results; catalogue/profile/date changes invalidate the complete scan.
 * No writes, source parsing, or changes to the selected activity.
 */
function useLegacyHistoricalMetricCurves(history: HistoricalActivity[], timezone: string | null, stale: ReadonlySet<string>, enabled: boolean): HistoricalMetricScan {
  const population = useMemo(() => performancePopulation(history, timezone, null), [history, timezone]);
  const input = useMemo(() => ({
    eligible: population.dated.filter(row => !stale.has(row.activity.id)),
    stale: population.dated.filter(row => stale.has(row.activity.id)).length,
    unknownDates: population.unknownDates,
  }), [population, stale]);
  const [state, setState] = useState<{ input: typeof input; scan: HistoricalMetricScan } | null>(null);
  const initial: HistoricalMetricScan = { rows: [], excluded: 0, stale: input.stale, unknownDates: input.unknownDates, total: input.eligible.length, completed: 0, pending: input.eligible.length > 0 };
  const ready = state?.input === input && !state.scan.pending;
  useEffect(() => {
    if (!enabled || ready) return;
    let cancelled = false;
    setState({ input, scan: initial });
    void scanHistoricalMetrics(input.eligible, async row => {
      const data = await readActivityMetricData(row.activity.id);
      // Same receipt identity as the catalogue, with the stored receipt's integrity checked.
      const summary: ActivitySummary | undefined = data?.fullSummary;
      const snapshot = summary?.profileSnapshot;
      if (!summary || !snapshot || !profileInputsMatch(snapshot, snapshot) ||
          profileSemanticKey(snapshot) !== row.activity.profileInputIdentity ||
          snapshot.date.date !== row.date || !Array.isArray(data?.fullData)) return null;
      return { summary, points: data.fullData as CyclingDataPoint[] };
    }, () => cancelled, completed => {
      if (!cancelled) setState({ input, scan: { ...initial, completed } });
    }, () => new Promise<void>(resolve => setTimeout(resolve, 0))).then(result => {
      if (!cancelled && result) setState({ input, scan: { ...initial, ...result, completed: initial.total, pending: false } });
    });
    return () => { cancelled = true; };
  }, [enabled, input, ready]);
  return state?.input === input ? state.scan : initial;
}

/** Qualification switch keeps the original store untouched in ordinary builds.
 * Persistent work is independent of page/scope changes; only the legacy path scans telemetry. */
export function useHistoricalMetricCurves(history: HistoricalActivity[], timezone: string | null, stale: ReadonlySet<string>,
  enabled: boolean, query: HistoricalQuery | null, requireCurrentProfile: () => unknown): HistoricalView {
  const legacy = useLegacyHistoricalMetricCurves(history, timezone, stale, enabled && !PERSISTENT_HISTORY_ENABLED);
  const persistent = usePersistentHistoricalMetrics(history, timezone, stale, PERSISTENT_HISTORY_ENABLED, query, requireCurrentProfile);
  return PERSISTENT_HISTORY_ENABLED ? persistent : legacy;
}
