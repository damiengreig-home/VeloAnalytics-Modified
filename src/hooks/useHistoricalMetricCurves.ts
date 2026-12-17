import type { HistoricalActivity } from '../types';
import { usePersistentHistoricalMetrics, type HistoricalView } from './usePersistentHistoricalMetrics.ts';
import type { HistoricalQuery } from '../services/historicalGenerationStore.ts';

/** Persistent work is independent of page and query-scope changes. */
export function useHistoricalMetricCurves(history: HistoricalActivity[], timezone: string | null, stale: ReadonlySet<string>,
  query: HistoricalQuery | null, requireCurrentProfile: () => unknown): HistoricalView {
  return usePersistentHistoricalMetrics(history, timezone, stale, true, query, requireCurrentProfile);
}
