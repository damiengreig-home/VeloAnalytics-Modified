import { analyticalFingerprint, CURVE_METHOD_VERSION, type ActivityMetricCurveRecord } from '../lib/historicalCurveRecords.ts';
import { HISTORICAL_STATE_ID, HISTORICAL_STORES, type ActivityAnalyticalState, type HistoricalMetricState } from './historicalCurveSchema.ts';

export type StoredActivityRow = { id: string; data: Record<string, unknown> };
type AnalyticsPayload = { fullSummary: unknown; fullData: unknown };
export type SourceChange =
  | { kind: 'put'; row: StoredActivityRow; expectedRevision?: string | null }
  | { kind: 'delete'; id: string; expectedRevision?: string | null }
  | { kind: 'refresh'; id: string; expected: AnalyticsPayload; replacement: AnalyticsPayload; isCurrent: () => boolean };
export type SourceCommitReceipt = { changedIds: string[]; sourceEpoch: number };
export type SourceMutationState = HistoricalMetricState & { dirtyDates?: string[]; fullRebuildRequired?: boolean };

export class SourceConflictError extends Error {
  constructor() { super('Activity source changed before commit'); this.name = 'SourceConflictError'; }
}

type PreparedWrite = { revision: string; identity: string | null };
async function prepareWrite(data: Record<string, unknown>): Promise<PreparedWrite> {
  const summary = data.fullSummary;
  const points = data.fullData;
  const identity = summary && typeof summary === 'object' && Array.isArray(points) && points.every(p => p !== null && typeof p === 'object')
    ? await analyticalFingerprint(summary as Parameters<typeof analyticalFingerprint>[0], points) : null;
  return { revision: crypto.randomUUID(), identity };
}

/** Reuse numerical results only for an exact known analytical identity and source revision. */
export function reusableSourceCurve(previous: ActivityAnalyticalState | undefined, curve: ActivityMetricCurveRecord | undefined, write: PreparedWrite): ActivityMetricCurveRecord | null {
  if (!previous || !curve || write.identity === null || previous.id !== curve.id ||
      previous.sourceRevision !== curve.sourceRevision || previous.analyticalIdentity !== write.identity ||
      curve.analyticalIdentity !== write.identity || curve.methodVersion !== CURVE_METHOD_VERSION) return null;
  return { ...curve, sourceRevision: write.revision };
}

/** All changes and the epoch advance commit together. Only use with the version-2 schema.
 * The caller still owns catalogue reconciliation and must not display pending generations. */
export async function commitHistoricalSourceChanges(db: IDBDatabase, changes: readonly SourceChange[], replaceAll = false): Promise<SourceCommitReceipt> {
  const ids = changes.map(change => change.kind === 'put' ? change.row.id : change.id);
  if (new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !id.length)) throw new Error('Invalid or duplicate activity IDs');
  if (replaceAll && changes.some(change => change.kind !== 'put')) throw new Error('Full replacement requires only put operations');
  // Snapshot payloads before asynchronous hashing; never await hashing inside an IDB transaction.
  const prepared = await Promise.all(changes.map(async change => {
    if (change.kind === 'delete') return { change: { ...change }, write: null };
    if (change.kind === 'put') {
      const row = structuredClone(change.row);
      return { change: { ...change, row }, write: await prepareWrite(row.data) };
    }
    const replacement = structuredClone(change.replacement);
    const expected = structuredClone(change.expected);
    return { change: { ...change, replacement, expected }, write: await prepareWrite(replacement) };
  }));
  return new Promise((resolve, reject) => {
    const tx = db.transaction([HISTORICAL_STORES.activities, HISTORICAL_STORES.analyticalState, HISTORICAL_STORES.activityCurves, HISTORICAL_STORES.state], 'readwrite');
    const sources = tx.objectStore(HISTORICAL_STORES.activities);
    const states = tx.objectStore(HISTORICAL_STORES.analyticalState);
    const curves = tx.objectStore(HISTORICAL_STORES.activityCurves);
    const metadata = tx.objectStore(HISTORICAL_STORES.state);
    const changedIds: string[] = [];
    let epoch = 0, failure: unknown;
    tx.oncomplete = () => resolve({ changedIds, sourceEpoch: epoch });
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Source transaction aborted'));
    // Request errors abort by default. Resolve only at transaction completion.
    const protect = (action: () => void) => { try { action(); } catch (error) { failure = error; tx.abort(); } };
    const readState = metadata.get(HISTORICAL_STATE_ID);
    readState.onsuccess = () => protect(() => {
      const global = readState.result as SourceMutationState | undefined;
      if (!global || !Number.isSafeInteger(global.sourceEpoch) || global.sourceEpoch < 0) throw new Error('Missing or invalid historical source state');
      epoch = global.sourceEpoch;
      const dirtyDates = new Set(global.dirtyDates ?? []);
      let fullRebuildRequired = global.fullRebuildRequired ?? false;
      const process = (operations: typeof prepared) => {
        let index = 0;
        const next = () => protect(() => {
          if (index === operations.length) {
            if (changedIds.length) {
              if (!Number.isSafeInteger(epoch + 1)) throw new Error('Historical source epoch exhausted');
              epoch++;
              metadata.put({ ...global, sourceEpoch: epoch, status: 'pending', dirtyDates: [...dirtyDates].sort(), fullRebuildRequired } satisfies SourceMutationState);
            }
            return;
          }
          const { change, write } = operations[index++];
          const id = change.kind === 'put' ? change.row.id : change.id;
          const sourceRequest = sources.get(id);
          const stateRequest = states.get(id);
          const curveRequest = curves.get(id);
          curveRequest.onsuccess = () => protect(() => {
            const source = sourceRequest.result as StoredActivityRow | undefined;
            const previous = stateRequest.result as ActivityAnalyticalState | undefined;
            const curve = curveRequest.result as ActivityMetricCurveRecord | undefined;
            if ('expectedRevision' in change && change.expectedRevision !== undefined && (previous?.sourceRevision ?? null) !== change.expectedRevision) throw new SourceConflictError();
            if (change.kind === 'refresh' && (!source || !change.isCurrent() ||
                JSON.stringify(source.data.fullSummary) !== JSON.stringify(change.expected.fullSummary) ||
                JSON.stringify(source.data.fullData) !== JSON.stringify(change.expected.fullData))) throw new SourceConflictError();
            if (change.kind === 'delete' && !source && !previous && !curve) { next(); return; }
            if (previous?.date) dirtyDates.add(previous.date);
            if (curve?.date) dirtyDates.add(curve.date);
            if ((source || previous || curve) && !previous?.date && !curve?.date) fullRebuildRequired = true;
            if (change.kind === 'delete') {
              sources.delete(id); states.delete(id); curves.delete(id);
            } else {
              if (!write) throw new Error('Missing prepared analytical identity');
              const row = change.kind === 'put' ? change.row : { ...source!, data: { ...source!.data, ...change.replacement } };
              sources.put(row);
              const reused = reusableSourceCurve(previous, curve, write);
              if (reused) curves.put(reused); else curves.delete(id);
              states.put({ id, sourceRevision: write.revision, analyticalIdentity: write.identity, date: previous?.date ?? curve?.date ?? null, status: 'pending', reason: null } satisfies ActivityAnalyticalState);
            }
            changedIds.push(id);
            next();
          });
        });
        next();
      };
      if (!replaceAll) { process(prepared); return; }
      // Include orphan derivative IDs in replacement reconciliation, without loading their telemetry.
      const sourceKeys = sources.getAllKeys(), stateKeys = states.getAllKeys(), curveKeys = curves.getAllKeys();
      curveKeys.onsuccess = () => protect(() => {
        const retained = new Set(ids);
        const removed = [...new Set([...sourceKeys.result, ...stateKeys.result, ...curveKeys.result])];
        if (removed.some(id => typeof id !== 'string')) throw new Error('Invalid stored activity key');
        process([...prepared, ...removed.filter(id => !retained.has(id as string)).map(id => ({ change: { kind: 'delete' as const, id: id as string }, write: null }))]);
      });
    });
  });
}
