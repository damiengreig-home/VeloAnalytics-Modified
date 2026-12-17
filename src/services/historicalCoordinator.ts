import { HISTORICAL_STATE_ID, HISTORICAL_STORES as stores, openHistoricalDatabase, type HistoricalMetricState } from './historicalCurveSchema.ts';
import { reconcileHistoricalCatalogue, type CatalogueRevision } from './historicalJobStore.ts';
import { readGenerationInput, buildGeneration, publishGeneration } from './historicalGenerationStore.ts';
import { catalogueIdentity, JOB_LEASE_MS, type CatalogueEntry, type JobState } from '../lib/historicalJobState.ts';
import { planHistoricalQueue } from '../lib/historicalQueue.ts';
import type { HistoricalWorkerRequest, HistoricalWorkerResponse } from '../workers/historicalCurves.worker.ts';

export type CoordinatorDiagnostic =
  | { kind: 'job'; status: HistoricalWorkerResponse['status']; sourceReadRequests: number; curveCalculations: number; curveReuses: number }
  | { kind: 'generation'; inputMs: number; buildMs: number; publishMs: number; points: number; cumulativeRecomputed: number; rollingRecomputed: number };
export type CoordinatorOptions = { databaseName?: string; observe?: (event: CoordinatorDiagnostic) => void };
export type CoordinatorProgress = { status: 'pending' | 'ready' | 'failed' | 'paused' | 'superseded'; total: number; completed: number; revision?: CatalogueRevision; generationId?: string };
type Snapshot = { metadata: HistoricalMetricState; jobs: JobState[] };
const revisionOf = (metadata: HistoricalMetricState): CatalogueRevision => ({ sourceEpoch: metadata.sourceEpoch, catalogueIdentity: metadata.catalogueIdentity });

function snapshot(db: IDBDatabase): Promise<Snapshot> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([stores.state, stores.analyticalState], 'readonly');
    const metadata = tx.objectStore(stores.state).get(HISTORICAL_STATE_ID), jobs = tx.objectStore(stores.analyticalState).getAll();
    tx.oncomplete = () => metadata.result ? resolve({ metadata: metadata.result, jobs: jobs.result }) : reject(new Error('Historical metadata missing'));
    tx.onabort = () => reject(tx.error ?? new Error('Historical snapshot aborted'));
  });
}

/** Lightweight polling fallback; does not read activity/curve records. */
export async function readHistoricalMetadata(): Promise<HistoricalMetricState> {
  const db = await openHistoricalDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(stores.state, 'readonly'), read = tx.objectStore(stores.state).get(HISTORICAL_STATE_ID);
      tx.oncomplete = () => read.result ? resolve(read.result) : reject(new Error('Historical metadata missing'));
      tx.onabort = () => reject(tx.error ?? new Error('Historical metadata read aborted'));
    });
  } finally { db.close(); }
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}
function processJob(worker: Worker, id: string, revision: CatalogueRevision, retryFailed: boolean, signal: AbortSignal, options: CoordinatorOptions): Promise<HistoricalWorkerResponse['status']> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { resolve('cancelled'); return; }
    const requestId = crypto.randomUUID();
    let cancellationTimer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      clearTimeout(timeout); if (cancellationTimer !== undefined) clearTimeout(cancellationTimer);
      worker.removeEventListener('message', onMessage); worker.removeEventListener('error', onError);
      worker.removeEventListener('messageerror', onError); signal.removeEventListener('abort', cancel);
    };
    const onMessage = (event: MessageEvent<HistoricalWorkerResponse>) => {
      if (event.data.requestId === requestId) {
        cleanup();
        try { options.observe?.({ kind: 'job', status: event.data.status, ...event.data.diagnostics }); }
        catch { /* diagnostics must not change job outcomes */ }
        resolve(event.data.status);
      }
    };
    const onError = () => { cleanup(); reject(new Error('Historical worker failed')); };
    const cancel = () => {
      try { worker.postMessage({ type: 'cancel', requestId } satisfies HistoricalWorkerRequest); }
      catch { cleanup(); resolve('cancelled'); return; }
      cancellationTimer = setTimeout(() => { cleanup(); resolve('cancelled'); }, 2000);
    };
    const timeout = setTimeout(onError, JOB_LEASE_MS + 5000);
    worker.addEventListener('message', onMessage); worker.addEventListener('error', onError); worker.addEventListener('messageerror', onError);
    signal.addEventListener('abort', cancel, { once: true });
    try { worker.postMessage({ type: 'process', requestId, activityId: id, revision, retryFailed, databaseName: options.databaseName } satisfies HistoricalWorkerRequest); }
    catch { onError(); }
  });
}

/** One bounded worker request at a time; the database, not React object identity, owns progress. */
export async function coordinateHistoricalHistory(entries: readonly CatalogueEntry[], isCurrent: () => boolean, signal: AbortSignal,
  report: (progress: CoordinatorProgress) => void, retryFailed = false, options: CoordinatorOptions = {}): Promise<void> {
  const identity = catalogueIdentity(entries);
  const current = () => !signal.aborted && isCurrent();
  let db: IDBDatabase | undefined, worker: Worker | undefined;
  let total = entries.length, completed = 0;
  const retried = new Set<string>();
  const reportStatus = (status: CoordinatorProgress['status']) => { if (!signal.aborted) report({ status, total, completed }); };
  try {
    if (!current()) { reportStatus('superseded'); return; }
    db = await openHistoricalDatabase(options.databaseName);
    const initial = await snapshot(db);
    if (!await reconcileHistoricalCatalogue(db, entries, revisionOf(initial.metadata), current)) { reportStatus('superseded'); return; }
    for (;;) {
      if (!current()) { reportStatus('superseded'); return; }
      const { metadata, jobs } = await snapshot(db);
      if (metadata.catalogueIdentity !== identity || metadata.sourceEpoch !== initial.metadata.sourceEpoch) { reportStatus('superseded'); return; }
      total = jobs.length;
      completed = jobs.filter(job => job.status === 'ready' || job.status === 'excluded').length;
      const revision = revisionOf(metadata);
      if (metadata.status === 'ready' && metadata.published?.sourceEpoch === revision.sourceEpoch && metadata.published.catalogueIdentity === identity) {
        if (current()) report({ status: 'ready', total, completed, revision, generationId: metadata.published.id });
        return;
      }
      reportStatus('pending');
      const effectiveJobs = jobs.map(job => retryFailed && job.status === 'failed' && !retried.has(job.id) ? { ...job, status: 'pending' as const } : job);
      const plan = planHistoricalQueue(effectiveJobs, Date.now(), false);
      if (plan.kind === 'failed') { reportStatus('failed'); return; }
      if (plan.kind === 'complete') {
        const inputStart = performance.now();
        const input = await readGenerationInput(db, revision, current);
        const inputMs = performance.now() - inputStart;
        if (!input || !current()) { reportStatus('superseded'); return; }
        const buildStart = performance.now();
        const build = buildGeneration(input);
        const buildMs = performance.now() - buildStart;
        const publishStart = performance.now();
        const generation = await publishGeneration(db, build, current);
        try { options.observe?.({ kind: 'generation', inputMs, buildMs, publishMs: performance.now() - publishStart, points: build.index.points.length, cumulativeRecomputed: build.index.cumulativeRecomputed, rollingRecomputed: build.index.rollingRecomputed }); } catch { /* diagnostic only */ }
        if (!generation || !current()) { reportStatus('superseded'); return; }
        report({ status: 'ready', total, completed, revision, generationId: generation.id });
        return;
      }
      if (plan.kind === 'wait') { await delay(Math.min(1000, Math.max(20, plan.until - Date.now())), signal); continue; }
      worker ??= new Worker(new URL('../workers/historicalCurves.worker.ts', import.meta.url), { type: 'module' });
      for (const id of plan.ids) {
        if (!current()) { reportStatus('superseded'); return; }
        const failed = jobs.some(job => job.id === id && job.status === 'failed');
        if (failed) retried.add(id);
        const status = await processJob(worker, id, revision, failed && retryFailed, signal, options);
        if (!current() || status === 'cancelled') { reportStatus('superseded'); return; }
        if (status === 'ready' || status === 'excluded') { completed++; reportStatus('pending'); }
        if (status === 'failed') { reportStatus('failed'); return; }
        if (status === 'busy' || status === 'superseded') await delay(100, signal);
      }
    }
  } catch {
    reportStatus('failed');
  } finally { worker?.terminate(); db?.close(); }
}
