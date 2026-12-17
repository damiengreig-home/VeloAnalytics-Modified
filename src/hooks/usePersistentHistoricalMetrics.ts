import { useEffect, useMemo, useRef, useState } from 'react';
import type { HistoricalActivity } from '../types';
import { isCyclingRecord } from '../lib/catalogueFilter.ts';
import { resolveEvidenceDate } from '../lib/activityStartEvidence.ts';
import { catalogueIdentity, type CatalogueEntry } from '../lib/historicalJobState.ts';
import { subscribeHistoricalChanges } from '../lib/historicalRuntime.ts';
import { coordinateHistoricalHistory, readHistoricalMetadata, type CoordinatorProgress } from '../services/historicalCoordinator.ts';
import { openHistoricalDatabase } from '../services/historicalCurveSchema.ts';
import { queryHistoricalGeneration, type HistoricalQuery, type HistoricalQueryResult } from '../services/historicalGenerationStore.ts';
import type { HistoricalMetricScan } from '../lib/historicalMetricCurves.ts';

export function catalogueEntries(history: readonly HistoricalActivity[], timezone: string | null, stale: ReadonlySet<string>): CatalogueEntry[] {
  return history.filter(isCyclingRecord).map(activity => {
    const date = resolveEvidenceDate(activity.profileStartEvidence, timezone).date ?? null;
    return { id: activity.id, date, profileIdentity: activity.profileInputIdentity ?? null,
      exclusion: activity.source === 'manual' ? 'manual' : !date ? 'unresolvedDate' : stale.has(activity.id) ? 'stale' : null };
  });
}

type Ready = Extract<HistoricalQueryResult, { status: 'ready' }>;
export type PersistentHistoryView = {
  status: 'pending' | 'ready' | 'failed' | 'paused' | 'blocked' | 'unresolved';
  result: Ready | null;
  pause: () => void;
  resume: () => void;
  retry: () => void;
};
export type HistoricalView = HistoricalMetricScan & { persistent?: PersistentHistoryView };

/** Separate source scheduling from query scope. Period, activity and metric selection do not restart jobs. */
export function usePersistentHistoricalMetrics(history: HistoricalActivity[], timezone: string | null, stale: ReadonlySet<string>,
  enabled: boolean, query: HistoricalQuery | null, requireCurrentProfile: () => unknown): HistoricalView {
  const entries = useMemo(() => catalogueEntries(history, timezone, stale), [history, timezone, stale]);
  const identity = useMemo(() => { try { return catalogueIdentity(entries); } catch { return null; } }, [entries]);
  const queryKey = JSON.stringify(query);
  const [signal, setSignal] = useState(0);
  const [paused, setPaused] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const retryUsed = useRef(0);
  const key = JSON.stringify([identity, signal, paused, retryCount]);
  const [progress, setProgress] = useState<{ key: string; value: CoordinatorProgress } | null>(null);
  const [result, setResult] = useState<{ key: string; queryKey: string; value: HistoricalQueryResult } | null>(null);
  const latest = useRef({ key, identity, entries, timezone, stale, requireCurrentProfile, query, queryKey });
  latest.current = { key, identity, entries, timezone, stale, requireCurrentProfile, query, queryKey };
  const storedIdentityCache = useRef<{ raw: string; identity: string; matches: boolean } | null>(null);
  const guard = (expected: string) => {
    if (latest.current.key !== expected || latest.current.identity === null) return false;
    try {
      latest.current.requireCurrentProfile();
      const raw = localStorage.getItem('veloanalytics_history') ?? '[]';
      const cached = storedIdentityCache.current;
      if (cached?.raw === raw && cached.identity === latest.current.identity) return cached.matches;
      const stored: HistoricalActivity[] = JSON.parse(raw);
      const matches = Array.isArray(stored) && catalogueIdentity(catalogueEntries(stored, latest.current.timezone, latest.current.stale)) === latest.current.identity;
      storedIdentityCache.current = { raw, identity: latest.current.identity, matches };
      return matches;
    } catch { return false; }
  };
  useEffect(() => {
    if (!enabled) return;
    const changed = () => setSignal(value => value + 1);
    const unsubscribe = subscribeHistoricalChanges(changed);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === 'veloanalytics_history' || event.key === 'veloanalytics_athlete_profile') {
        // Ignore presentation-only catalogue edits when the canonical input remains unchanged.
        if (!guard(latest.current.key)) changed();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => { unsubscribe(); window.removeEventListener('storage', onStorage); };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || paused || identity === null) return;
    const abort = new AbortController();
    const retry = retryCount > retryUsed.current;
    retryUsed.current = retryCount;
    void coordinateHistoricalHistory(latest.current.entries, () => guard(key), abort.signal,
      value => { if (!abort.signal.aborted) setProgress({ key, value }); }, retry);
    return () => abort.abort();
  }, [enabled, key, paused, retryCount]);

  const current = progress?.key === key ? progress.value : null;
  const currentRef = useRef(current);
  currentRef.current = current;
  useEffect(() => {
    if (!enabled || paused) return;
    let disposed = false, checking = false;
    const timer = setInterval(async () => {
      if (checking || disposed) return;
      checking = true;
      try {
        if (!guard(latest.current.key)) {
          if (currentRef.current?.status === 'ready') setSignal(n => n + 1);
          return;
        }
        const observed = currentRef.current;
        if (observed?.status === 'superseded') { setSignal(n => n + 1); return; }
        if (observed?.status !== 'ready') return;
        const metadata = await readHistoricalMetadata();
        if (!disposed && (metadata.status !== 'ready' || metadata.sourceEpoch !== observed.revision?.sourceEpoch ||
          metadata.catalogueIdentity !== observed.revision?.catalogueIdentity || metadata.published?.id !== observed.generationId)) setSignal(n => n + 1);
      } catch { if (!disposed) setSignal(n => n + 1); }
      finally { checking = false; }
    }, 2000);
    return () => { disposed = true; clearInterval(timer); };
  }, [enabled, paused]);

  const revision = current?.status === 'ready' ? current.revision : undefined;
  const generationId = current?.generationId;
  useEffect(() => {
    if (!enabled || !revision || !latest.current.query || !guard(key)) return;
    let disposed = false;
    const scope = latest.current.query;
    const currentQuery = () => !disposed && guard(key) && latest.current.queryKey === queryKey;
    void (async () => {
      let db: IDBDatabase | undefined;
      try {
        db = await openHistoricalDatabase();
        const value = await queryHistoricalGeneration(db, revision, scope, currentQuery);
        if (currentQuery()) {
          setResult({ key, queryKey, value });
          if (value.status === 'pending') setSignal(n => n + 1);
        }
      } catch {
        if (currentQuery()) setResult({ key, queryKey, value: { status: 'failed' } });
      } finally { db?.close(); }
    })();
    return () => { disposed = true; };
  }, [enabled, key, queryKey, generationId, revision?.sourceEpoch, revision?.catalogueIdentity]);

  const value = result?.key === key && result.queryKey === queryKey && current?.status === 'ready' && guard(key) ? result.value : null;
  const ready = value?.status === 'ready' ? value : null;
  const status: PersistentHistoryView['status'] = paused ? 'paused' : identity === null ? 'blocked' : ready ? 'ready' : !query && current?.status === 'ready' ? 'unresolved' :
    current?.status === 'failed' || value?.status === 'failed' ? 'failed' : current?.status === 'superseded' && !guard(key) ? 'blocked' : 'pending';
  const coverage = ready?.coverage;
  const names = new Map(history.map(activity => [activity.id, activity.name]));
  const rows = ready?.selected.map(record => ({ id: record.id, date: record.date, name: names.get(record.id) ?? record.id, curves: record.curves })) ?? [];
  return { rows, total: coverage?.total ?? current?.total ?? entries.length, completed: current?.completed ?? 0,
    excluded: coverage ? coverage.excluded - (coverage.reasons.stale ?? 0) - (coverage.reasons.unresolvedDate ?? 0) : 0,
    stale: coverage?.reasons.stale ?? entries.filter(e => e.exclusion === 'stale').length,
    unknownDates: coverage?.reasons.unresolvedDate ?? entries.filter(e => e.exclusion === 'unresolvedDate').length,
    pending: status !== 'ready', persistent: { status, result: ready, pause: () => setPaused(true), resume: () => setPaused(false), retry: () => { setPaused(false); setRetryCount(n => n + 1); } } };
}
