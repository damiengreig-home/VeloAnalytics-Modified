import { openHistoricalDatabase } from '../services/historicalCurveSchema.ts';
import { claimHistoricalJob, readHistoricalJobSource, finishHistoricalJob, type CatalogueRevision, type JobOutcome, type JobSource } from '../services/historicalJobStore.ts';
import { analyticalFingerprint, materialiseActivityCurve } from '../lib/historicalCurveRecords.ts';
import { matchingCurve, type JobTicket } from '../lib/historicalJobState.ts';
import { profileInputsMatch, profileSemanticKey } from '../lib/athleteCalculationProfile.ts';
import type { ActivitySummary, CyclingDataPoint } from '../types.ts';

export type HistoricalWorkerRequest = { type: 'process'; requestId: string; activityId: string; revision: CatalogueRevision; retryFailed?: boolean; databaseName?: string } | { type: 'cancel'; requestId: string };
export type HistoricalWorkerDiagnostics = { sourceReadRequests: number; curveCalculations: number; curveReuses: number };
export type HistoricalWorkerResponse = { requestId: string; status: 'ready' | 'excluded' | 'failed' | 'cancelled' | 'superseded' | 'busy'; diagnostics: HistoricalWorkerDiagnostics };

const owner = crypto.randomUUID();
let active: { requestId: string; cancelled: boolean } | null = null;

async function calculate(job: JobTicket, payload: JobSource, diagnostics: HistoricalWorkerDiagnostics): Promise<JobOutcome> {
  const data = payload.source?.data;
  const summary = data?.fullSummary as ActivitySummary | undefined;
  if (!summary || !Array.isArray(data?.fullData)) return { kind: 'excluded', reason: 'missingSource' };
  if (summary.source === 'manual') return { kind: 'excluded', reason: 'manual' };
  const snapshot = summary.profileSnapshot;
  if (!snapshot || !profileInputsMatch(snapshot, snapshot) || profileSemanticKey(snapshot) !== job.profileIdentity || snapshot.date.date !== job.date) return { kind: 'excluded', reason: 'stale' };
  const points = data.fullData as CyclingDataPoint[];
  const identity = { id: job.id, date: job.date, sourceRevision: job.sourceRevision };
  if (matchingCurve(payload.state, payload.curve)) {
    const fingerprint = await analyticalFingerprint(summary, points);
    if (fingerprint === payload.curve!.analyticalIdentity) { diagnostics.curveReuses++; return { kind: 'ready', record: { ...payload.curve!, ...identity } }; }
    if (payload.state.analyticalIdentity !== null && fingerprint !== payload.state.analyticalIdentity) return { kind: 'failed' };
  }
  diagnostics.curveCalculations++;
  const record = await materialiseActivityCurve(identity, summary, points);
  if (record) {
    if (payload.state.analyticalIdentity !== null && record.analyticalIdentity !== payload.state.analyticalIdentity) return { kind: 'failed' };
    return { kind: 'ready', record };
  }
  const fingerprint = await analyticalFingerprint(summary, points);
  if (payload.state.analyticalIdentity !== null && fingerprint !== payload.state.analyticalIdentity) return { kind: 'failed' };
  return { kind: 'excluded', reason: 'unusableTelemetry', analyticalIdentity: fingerprint };
}

/** Bounded to one source job per message, with no telemetry returned to the main thread. */
self.onmessage = (event: MessageEvent<HistoricalWorkerRequest>) => {
  const message = event.data;
  if (message.type === 'cancel') {
    if (active?.requestId === message.requestId) active.cancelled = true;
    return;
  }
  const diagnostics: HistoricalWorkerDiagnostics = { sourceReadRequests: 0, curveCalculations: 0, curveReuses: 0 };
  const respond = (status: HistoricalWorkerResponse['status']) => self.postMessage({ requestId: message.requestId, status, diagnostics } satisfies HistoricalWorkerResponse);
  if (active) { respond('busy'); return; }
  const run = { requestId: message.requestId, cancelled: false };
  active = run;
  void (async () => {
    let db: IDBDatabase | undefined, ticket: JobTicket | null = null;
    try {
      db = await openHistoricalDatabase(message.databaseName);
      if (run.cancelled) { respond('cancelled'); return; }
      ticket = await claimHistoricalJob(db, message.activityId, message.revision, owner, message.retryFailed);
      if (!ticket) { respond('superseded'); return; }
      const payload = run.cancelled ? null : await readHistoricalJobSource(db, ticket, () => { diagnostics.sourceReadRequests++; });
      if (!payload && !run.cancelled) { respond('superseded'); return; }
      let outcome: JobOutcome = run.cancelled ? { kind: 'cancelled' } : await calculate(ticket, payload!, diagnostics);
      if (run.cancelled) outcome = { kind: 'cancelled' };
      respond(await finishHistoricalJob(db, ticket, outcome) ? outcome.kind : 'superseded');
    } catch {
      // Report only bounded status, never source payload or exception contents.
      if (db && ticket) {
        try { await finishHistoricalJob(db, ticket, { kind: 'failed' }); } catch { /* expired lease remains reclaimable */ }
      }
      respond('failed');
    } finally {
      db?.close(); active = null;
    }
  })();
};
