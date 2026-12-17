import { aggregateHistoricalBest, rebuildHistoricalChangePoints, type HistoricalBest, type HistoricalChangePoint, type IncrementalIndexResult } from '../lib/historicalCurveIndex.ts';
import { CURVE_METHOD_VERSION, type ActivityMetricCurveRecord } from '../lib/historicalCurveRecords.ts';
import { matchingCurve, type JobState } from '../lib/historicalJobState.ts';
import { isProfileDate } from '../lib/profileValidation.ts';
import { HISTORICAL_STATE_ID, HISTORICAL_STORES as stores, type HistoricalMetricRecord, type HistoricalGeneration } from './historicalCurveSchema.ts';
import type { SourceMutationState } from './historicalSourceTransactions.ts';
import type { CatalogueRevision } from './historicalJobStore.ts';

export type GenerationCoverage = { total: number; ready: number; excluded: number; reasons: Record<string, number> };
type GenerationState = SourceMutationState & { reconciledSourceEpoch?: number; coverage?: GenerationCoverage };
export type GenerationInput = { revision: CatalogueRevision; guard: string; rows: ActivityMetricCurveRecord[]; previous: HistoricalChangePoint[]; dirtyDates: string[]; fullRebuild: boolean; coverage: GenerationCoverage };
export type GenerationBuild = { input: GenerationInput; index: IncrementalIndexResult };
type Period = { start: string; end: string } | null;
export type HistoricalQuery = { kind: 'activity'; date: string; selectedId?: string } | { kind: 'performance'; period: Period; selectedIds?: readonly string[] };
export type HistoricalQueryResult = { status: 'pending' | 'failed' } | { status: 'ready'; generation: HistoricalGeneration; coverage: GenerationCoverage; allTimeBest: HistoricalBest; comparison: HistoricalBest | null; selected: ActivityMetricCurveRecord[] };

function transaction<T>(db: IDBDatabase, names: string[], mode: IDBTransactionMode, action: (tx: IDBTransaction, finish: (value: T) => void, protect: (fn: () => void) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    let result: T, complete = false, failure: unknown;
    const protect = (fn: () => void) => { try { fn(); } catch (error) { failure = error; tx.abort(); } };
    tx.oncomplete = () => complete ? resolve(result) : reject(new Error('Generation transaction produced no result'));
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Generation transaction aborted'));
    protect(() => action(tx, value => { result = value; complete = true; }, protect));
  });
}
function reconciled(global: GenerationState | undefined, rev: CatalogueRevision): global is GenerationState {
  return !!global && rev.catalogueIdentity !== null && global.sourceEpoch === rev.sourceEpoch && global.catalogueIdentity === rev.catalogueIdentity &&
    global.reconciledSourceEpoch === global.sourceEpoch && global.methodVersion === CURVE_METHOD_VERSION;
}
function generationRange(id: string, end = '\uffff'): IDBKeyRange {
  return IDBKeyRange.bound([id, ''], [id, end]);
}
function guardKey(global: GenerationState, states: readonly JobState[]): string {
  return JSON.stringify([global.sourceEpoch, global.catalogueIdentity, global.methodVersion, global.reconciledSourceEpoch, global.published?.id ?? null,
    global.status, global.fullRebuildRequired ?? false, [...(global.dirtyDates ?? [])].sort(), [...states].sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      .map(s => [s.id, s.sourceRevision, s.analyticalIdentity, s.date, s.profileIdentity, s.status, s.reason, s.lease?.token ?? null])]);
}
export function qualifiedGenerationRows(states: readonly JobState[], records: readonly ActivityMetricCurveRecord[]): { rows: ActivityMetricCurveRecord[]; coverage: GenerationCoverage } | null {
  const byId = new Map(records.map(record => [record.id, record]));
  const rows: ActivityMetricCurveRecord[] = [];
  const coverage: GenerationCoverage = { total: states.length, ready: 0, excluded: 0, reasons: {} };
  for (const state of states) {
    if (state.status === 'excluded' && state.reason) {
      coverage.excluded++; coverage.reasons[state.reason] = (coverage.reasons[state.reason] ?? 0) + 1;
    } else if (state.status === 'ready') {
      const curve = byId.get(state.id);
      if (!curve || !matchingCurve(state, curve) || !isProfileDate(state.date) || curve.date !== state.date || !state.profileIdentity) return null;
      rows.push(curve); coverage.ready++;
    } else return null;
  }
  return { rows, coverage };
}

/** Capture a consistent compact snapshot. Never read the authoritative activities store. */
export function readGenerationInput(db: IDBDatabase, revision: CatalogueRevision, isCurrent: () => boolean): Promise<GenerationInput | null> {
  return transaction(db, [stores.state, stores.analyticalState, stores.activityCurves, stores.historicalCurves], 'readonly', (tx, finish, protect) => {
    const request = tx.objectStore(stores.state).get(HISTORICAL_STATE_ID);
    request.onsuccess = () => protect(() => {
      const global = request.result as GenerationState | undefined;
      if (!reconciled(global, revision) || !isCurrent() || global.status === 'ready') { finish(null); return; }
      const states = tx.objectStore(stores.analyticalState).getAll(), curves = tx.objectStore(stores.activityCurves).getAll();
      const previous = global.published && global.published.methodVersion === CURVE_METHOD_VERSION
        ? tx.objectStore(stores.historicalCurves).getAll(generationRange(global.published.id)) : null;
      const assemble = () => protect(() => {
        const selected = qualifiedGenerationRows(states.result, curves.result);
        if (!selected || !isCurrent()) { finish(null); return; }
        finish({ revision: { ...revision }, guard: guardKey(global, states.result), ...selected,
          previous: (previous?.result ?? []).map(({ generationId, ...point }: HistoricalMetricRecord) => point),
          dirtyDates: [...(global.dirtyDates ?? [])], fullRebuild: !!global.fullRebuildRequired || !global.published || global.published.methodVersion !== CURVE_METHOD_VERSION });
      });
      if (previous) previous.onsuccess = assemble; else curves.onsuccess = assemble;
    });
  });
}
export function buildGeneration(input: GenerationInput): GenerationBuild {
  return { input, index: rebuildHistoricalChangePoints(input.rows, input.previous, input.dirtyDates, input.fullRebuild) };
}

/** Stage the complete new generation and change its pointer in one atomic transaction.
 * An interrupted or quota-failed transaction leaves the previous pointer and dirty state intact. */
export function publishGeneration(db: IDBDatabase, build: GenerationBuild, isCurrent: () => boolean): Promise<HistoricalGeneration | null> {
  const { input, index } = build;
  return transaction(db, [stores.state, stores.analyticalState, stores.historicalCurves], 'readwrite', (tx, finish, protect) => {
    const meta = tx.objectStore(stores.state), historical = tx.objectStore(stores.historicalCurves);
    const request = meta.get(HISTORICAL_STATE_ID), states = tx.objectStore(stores.analyticalState).getAll();
    states.onsuccess = () => protect(() => {
      const global = request.result as GenerationState | undefined;
      if (!reconciled(global, input.revision) || !isCurrent() || guardKey(global, states.result) !== input.guard) { finish(null); return; }
      const generation: HistoricalGeneration = { id: crypto.randomUUID(), sourceEpoch: global.sourceEpoch, catalogueIdentity: global.catalogueIdentity!, methodVersion: CURVE_METHOD_VERSION };
      for (const point of index.points) historical.add({ ...point, generationId: generation.id } satisfies HistoricalMetricRecord);
      if (global.published) historical.delete(generationRange(global.published.id));
      meta.put({ ...global, published: generation, status: 'ready', coverage: input.coverage, dirtyDates: [], fullRebuildRequired: false } satisfies GenerationState);
      finish(generation);
    });
  });
}

/** Lookup a published generation and optional bounded period/selected records, without reading source telemetry. */
export function queryHistoricalGeneration(db: IDBDatabase, revision: CatalogueRevision, query: HistoricalQuery, isCurrent: () => boolean): Promise<HistoricalQueryResult> {
  if (query.kind === 'activity' && !isProfileDate(query.date)) return Promise.reject(new Error('Invalid as-of date'));
  if (query.kind === 'performance' && query.period && (!isProfileDate(query.period.start) || !isProfileDate(query.period.end) || query.period.start > query.period.end)) return Promise.reject(new Error('Invalid historical period'));
  return transaction(db, [stores.state, stores.analyticalState, stores.activityCurves, stores.historicalCurves], 'readonly', (tx, finish, protect) => {
    const request = tx.objectStore(stores.state).get(HISTORICAL_STATE_ID);
    request.onsuccess = () => protect(() => {
      const global = request.result as GenerationState | undefined;
      if (!reconciled(global, revision) || !isCurrent() || global.status !== 'ready' || !global.coverage || !global.published || global.published.sourceEpoch !== revision.sourceEpoch || global.published.catalogueIdentity !== revision.catalogueIdentity || global.published.methodVersion !== CURVE_METHOD_VERSION) {
        finish({ status: global?.status === 'failed' ? 'failed' : 'pending' }); return;
      }
      const generation = global.published, coverage = global.coverage;
      const cursor = tx.objectStore(stores.historicalCurves).openCursor(generationRange(generation.id, query.kind === 'activity' ? query.date : undefined), 'prev');
      const curves = tx.objectStore(stores.activityCurves), states = tx.objectStore(stores.analyticalState);
      const selectedIds = query.kind === 'activity' ? (query.selectedId ? [query.selectedId] : []) : [...new Set(query.selectedIds ?? [])];
      const period = query.kind === 'performance' ? query.period : null;
      const periodRead = period ? curves.index('byDate').getAll(IDBKeyRange.bound(period.start, period.end)) : null;
      const periodStates = period ? states.getAll() : null;
      const selectedReads = selectedIds.map(id => ({ curve: curves.get(id), state: states.get(id) }));
      const assemble = () => protect(() => {
        if (!isCurrent()) { finish({ status: 'pending' }); return; }
        const point = cursor.result?.value as HistoricalMetricRecord | undefined;
        const empty = aggregateHistoricalBest([]);
        const selected = selectedReads.flatMap(read => {
          const curve = read.curve.result as ActivityMetricCurveRecord | undefined, state = read.state.result as JobState | undefined;
          return curve && state?.status === 'ready' && matchingCurve(state, curve) && state.date === curve.date &&
            (query.kind !== 'activity' || curve.date === query.date) && (!period || (curve.date >= period.start && curve.date <= period.end)) ? [curve] : [];
        });
        const byId = new Map<string, JobState>((periodStates?.result ?? []).map((s: JobState) => [s.id, s]));
        const eligible = (periodRead?.result ?? []).filter((curve: ActivityMetricCurveRecord) => {
          const state = byId.get(curve.id);
          return state?.status === 'ready' && matchingCurve(state, curve) && state.date === curve.date;
        });
        finish({ status: 'ready', generation, coverage, allTimeBest: point?.allTimeBest ?? empty,
          comparison: query.kind === 'activity' ? point?.rolling90DayBest ?? empty : period ? aggregateHistoricalBest(eligible) : null, selected });
      });
      if (selectedReads.length) selectedReads[selectedReads.length - 1].state.onsuccess = assemble;
      else if (periodStates) periodStates.onsuccess = assemble;
      else cursor.onsuccess = assemble;
    });
  });
}
