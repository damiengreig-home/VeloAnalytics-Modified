import { catalogueIdentity, reconcileActivity, canClaim, ownsJob, matchingCurve, JOB_LEASE_MS, type CatalogueEntry, type JobState, type JobTicket } from '../lib/historicalJobState.ts';
import { CURVE_METHOD_VERSION, type ActivityMetricCurveRecord } from '../lib/historicalCurveRecords.ts';
import { HISTORICAL_STORES as stores, HISTORICAL_STATE_ID } from './historicalCurveSchema.ts';
import type { SourceMutationState, StoredActivityRow } from './historicalSourceTransactions.ts';

type JobGlobal = SourceMutationState & { reconciledSourceEpoch?: number };
export type CatalogueRevision = { sourceEpoch: number; catalogueIdentity: string | null };
export type JobOutcome = { kind: 'ready'; record: ActivityMetricCurveRecord } | { kind: 'excluded'; reason: 'manual' | 'stale' | 'missingSource' | 'unusableTelemetry'; analyticalIdentity?: string } | { kind: 'failed' } | { kind: 'cancelled' };
export type JobSource = { state: JobState; source: StoredActivityRow | undefined; curve: ActivityMetricCurveRecord | undefined };

function transact<T>(db: IDBDatabase, names: string[], mode: IDBTransactionMode, action: (tx: IDBTransaction, finish: (value: T) => void, protect: (fn: () => void) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    let result: T, hasResult = false, failure: unknown;
    const protect = (fn: () => void) => { try { fn(); } catch (error) { failure = error; tx.abort(); } };
    tx.oncomplete = () => hasResult ? resolve(result) : reject(new Error('Historical transaction produced no result'));
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Historical transaction aborted'));
    protect(() => action(tx, value => { result = value; hasResult = true; }, protect));
  });
}
function sameRevision(global: JobGlobal | undefined, revision: CatalogueRevision): global is JobGlobal {
  return !!global && global.sourceEpoch === revision.sourceEpoch && global.catalogueIdentity === revision.catalogueIdentity;
}
function currentJobs(global: JobGlobal | undefined, revision: CatalogueRevision): boolean {
  return sameRevision(global, revision) && global.methodVersion === CURVE_METHOD_VERSION && global.reconciledSourceEpoch === global.sourceEpoch;
}

/** Compare and swap against the observed source/catalogue state. Caller must also verify current localStorage catalogue. */
export function reconcileHistoricalCatalogue(db: IDBDatabase, entries: readonly CatalogueEntry[], expected: CatalogueRevision, isCurrent: () => boolean): Promise<boolean> {
  const identity = catalogueIdentity(entries);
  return transact(db, [stores.activities, stores.analyticalState, stores.activityCurves, stores.state], 'readwrite', (tx, finish, protect) => {
    const meta = tx.objectStore(stores.state), states = tx.objectStore(stores.analyticalState), curves = tx.objectStore(stores.activityCurves);
    const read = meta.get(HISTORICAL_STATE_ID);
    read.onsuccess = () => protect(() => {
      const global = read.result as JobGlobal | undefined;
      if (!sameRevision(global, expected) || !isCurrent()) { finish(false); return; }
      if (global.catalogueIdentity === identity && currentJobs(global, expected)) { finish(true); return; }
      const sourceKeys = tx.objectStore(stores.activities).getAllKeys(), priorStates = states.getAll(), priorCurves = curves.getAll();
      priorCurves.onsuccess = () => protect(() => {
        if (!isCurrent()) { finish(false); return; }
        const sources = new Set(sourceKeys.result), previous = new Map((priorStates.result as JobState[]).map(s => [s.id, s]));
        const compact = new Map((priorCurves.result as ActivityMetricCurveRecord[]).map(c => [c.id, c]));
        const retained = new Set(entries.map(e => e.id)), dirty = new Set(global.dirtyDates ?? []);
        const methodChanged = global.methodVersion !== CURVE_METHOD_VERSION;
        for (const id of new Set([...previous.keys(), ...compact.keys()])) {
          if (retained.has(id)) continue;
          const date = previous.get(id)?.date ?? compact.get(id)?.date;
          if (date) dirty.add(date);
          states.delete(id); curves.delete(id); // derivative rows only, never source records
        }
        for (const entry of entries) {
          const old = previous.get(entry.id), curve = compact.get(entry.id);
          const prior = methodChanged && old ? { ...old, analyticalIdentity: null, status: 'pending' as const, reason: null } : old;
          const next = reconcileActivity(entry, sources.has(entry.id), prior, methodChanged ? undefined : curve, () => crypto.randomUUID());
          if (!old || old.date !== next.date || old.status !== next.status || next.status === 'pending' || methodChanged) {
            if (old?.date) dirty.add(old.date);
            if (curve?.date) dirty.add(curve.date);
            if (next.date) dirty.add(next.date);
          }
          if (!sources.has(entry.id) || methodChanged || !matchingCurve(next, curve)) curves.delete(entry.id);
          states.put(next);
        }
        meta.put({ ...global, methodVersion: CURVE_METHOD_VERSION, catalogueIdentity: identity, reconciledSourceEpoch: global.sourceEpoch,
          status: 'pending', dirtyDates: [...dirty].sort(), fullRebuildRequired: !!global.fullRebuildRequired || !global.published || methodChanged } satisfies JobGlobal);
        finish(true);
      });
    });
  });
}

/** Claim a single persisted job. An expired lease can be reclaimed after interruption. */
export function claimHistoricalJob(db: IDBDatabase, id: string, revision: CatalogueRevision, owner: string, retryFailed = false): Promise<JobTicket | null> {
  return transact(db, [stores.state, stores.analyticalState], 'readwrite', (tx, finish, protect) => {
    const stateStore = tx.objectStore(stores.analyticalState);
    const global = tx.objectStore(stores.state).get(HISTORICAL_STATE_ID), read = stateStore.get(id);
    read.onsuccess = () => protect(() => {
      const state = read.result as JobState | undefined;
      const now = Date.now();
      if (!currentJobs(global.result, revision) || !revision.catalogueIdentity || !state || !canClaim(state, now, retryFailed)) { finish(null); return; }
      const token = crypto.randomUUID();
      stateStore.put({ ...state, status: 'pending', reason: null, lease: { token, owner, expiresAt: now + JOB_LEASE_MS } } satisfies JobState);
      finish({ id, date: state.date!, profileIdentity: state.profileIdentity!, sourceRevision: state.sourceRevision, sourceEpoch: revision.sourceEpoch, catalogueIdentity: revision.catalogueIdentity, token, owner });
    });
  });
}

/** Read one source only for a claimed job; normal compact queries never call this. */
export function readHistoricalJobSource(db: IDBDatabase, ticket: JobTicket, onSourceRead?: () => void): Promise<JobSource | null> {
  return transact(db, [stores.state, stores.analyticalState, stores.activities, stores.activityCurves], 'readonly', (tx, finish, protect) => {
    const global = tx.objectStore(stores.state).get(HISTORICAL_STATE_ID), read = tx.objectStore(stores.analyticalState).get(ticket.id);
    read.onsuccess = () => protect(() => {
      const state = read.result as JobState | undefined;
      if (!currentJobs(global.result, ticket) || !ownsJob(state, ticket, Date.now())) { finish(null); return; }
      const source = tx.objectStore(stores.activities).get(ticket.id), curve = tx.objectStore(stores.activityCurves).get(ticket.id);
      onSourceRead?.();
      curve.onsuccess = () => protect(() => finish({ state: state!, source: source.result, curve: curve.result }));
    });
  });
}

/** Only the still-current lease can commit a result; failures and cancellation never publish. */
export function finishHistoricalJob(db: IDBDatabase, ticket: JobTicket, outcome: JobOutcome): Promise<boolean> {
  return transact(db, [stores.state, stores.analyticalState, stores.activityCurves, stores.activities], 'readwrite', (tx, finish, protect) => {
    const states = tx.objectStore(stores.analyticalState), curves = tx.objectStore(stores.activityCurves), meta = tx.objectStore(stores.state);
    const global = meta.get(HISTORICAL_STATE_ID), read = states.get(ticket.id), key = tx.objectStore(stores.activities).getKey(ticket.id);
    key.onsuccess = () => protect(() => {
      const state = read.result as JobState | undefined, metadata = global.result as JobGlobal | undefined;
      if (!metadata || !currentJobs(metadata, ticket) || !state || !ownsJob(state, ticket, Date.now())) { finish(false); return; }
      const next: JobState = { ...state, lease: undefined };
      if (outcome.kind === 'ready') {
        const record = outcome.record;
        if (key.result === undefined || record.id !== ticket.id || record.date !== ticket.date || record.sourceRevision !== ticket.sourceRevision ||
          record.methodVersion !== CURVE_METHOD_VERSION || (state.analyticalIdentity !== null && state.analyticalIdentity !== record.analyticalIdentity)) { finish(false); return; }
        curves.put(record);
        next.status = 'ready'; next.reason = null; next.analyticalIdentity = record.analyticalIdentity;
      } else if (outcome.kind === 'excluded') {
        if (outcome.analyticalIdentity && state.analyticalIdentity && state.analyticalIdentity !== outcome.analyticalIdentity) { finish(false); return; }
        curves.delete(ticket.id); next.status = 'excluded'; next.reason = outcome.reason;
        next.analyticalIdentity = outcome.analyticalIdentity ?? state.analyticalIdentity;
      } else if (outcome.kind === 'failed') {
        next.status = 'failed'; next.reason = 'calculationFailed';
      } else { next.status = 'pending'; next.reason = null; }
      states.put(next);
      const dirty = new Set(metadata.dirtyDates ?? []); dirty.add(ticket.date);
      meta.put({ ...metadata, status: 'pending', dirtyDates: [...dirty].sort() } satisfies JobGlobal);
      finish(true);
    });
  });
}
