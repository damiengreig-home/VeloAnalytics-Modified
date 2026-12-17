import { CURVE_METHOD_VERSION } from '../lib/historicalCurveRecords.ts';
import type { HistoricalChangePoint } from '../lib/historicalCurveIndex.ts';

export const HISTORICAL_DB_VERSION = 2;
export const HISTORICAL_DB_NAME = 'VeloAnalyticsDB';
export const HISTORICAL_STATE_ID = 'historical-curves';
export const HISTORICAL_STORES = {
  activities: 'activities', analyticalState: 'activityAnalyticalState', activityCurves: 'activityMetricCurves',
  historicalCurves: 'historicalMetricCurves', state: 'historicalMetricState',
} as const;

export type ActivityAnalyticalState = {
  id: string;
  sourceRevision: string;
  analyticalIdentity: string | null;
  date: string | null;
  status: 'pending' | 'ready' | 'excluded' | 'failed';
  reason: 'manual' | 'stale' | 'unresolvedDate' | 'missingSource' | 'unusableTelemetry' | 'calculationFailed' | null;
};
export type HistoricalGeneration = {
  id: string;
  sourceEpoch: number;
  catalogueIdentity: string;
  methodVersion: typeof CURVE_METHOD_VERSION;
};
export type HistoricalMetricState = {
  id: typeof HISTORICAL_STATE_ID;
  methodVersion: typeof CURVE_METHOD_VERSION;
  sourceEpoch: number;
  catalogueIdentity: string | null;
  published: HistoricalGeneration | null;
  status: 'pending' | 'building' | 'ready' | 'failed';
};
export type HistoricalMetricRecord = HistoricalChangePoint & { generationId: string };

export function initialHistoricalState(): HistoricalMetricState {
  return { id: HISTORICAL_STATE_ID, methodVersion: CURVE_METHOD_VERSION, sourceEpoch: 0, catalogueIdentity: null, published: null, status: 'pending' };
}

/** Schema preparation only. Source rows are not read, rewritten or qualified during upgrade. */
export function openHistoricalDatabase(name = HISTORICAL_DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, HISTORICAL_DB_VERSION);
    let abandoned = false;
    request.onblocked = () => {
      abandoned = true;
      reject(new Error('Historical database upgrade blocked; close other application tabs and retry'));
    };
    request.onerror = () => reject(request.error ?? new Error('Historical database open failed'));
    request.onupgradeneeded = event => {
      const db = request.result;
      const transaction = request.transaction!;
      // A blocked request cannot be cancelled directly. Abort if it eventually obtains the upgrade lock.
      if (abandoned) { transaction.abort(); return; }
      if (event.oldVersion === 0) db.createObjectStore(HISTORICAL_STORES.activities, { keyPath: 'id' });
      if (event.oldVersion < 2) {
        db.createObjectStore(HISTORICAL_STORES.analyticalState, { keyPath: 'id' });
        const curves = db.createObjectStore(HISTORICAL_STORES.activityCurves, { keyPath: 'id' });
        curves.createIndex('byDate', 'date');
        db.createObjectStore(HISTORICAL_STORES.historicalCurves, { keyPath: ['generationId', 'date'] });
        const state = db.createObjectStore(HISTORICAL_STORES.state, { keyPath: 'id' });
        state.add(initialHistoricalState());
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (abandoned) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}
