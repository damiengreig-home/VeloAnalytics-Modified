import { getActivitySignature } from '../lib/utils';
import { planOriginalFileBackfill, type OriginalFileBackfill } from '../lib/originalFileBackfill.ts';
import { HISTORICAL_DB_VERSION, openHistoricalDatabase } from './historicalCurveSchema.ts';
import { PERSISTENT_HISTORY_ENABLED, notifyHistoricalSourceChange } from '../lib/historicalRuntime.ts';
import { commitHistoricalSourceChanges, SourceConflictError } from './historicalSourceTransactions.ts';

/**
 * Simple IndexedDB wrapper for storing large activity data.
 */
const DB_NAME = 'VeloAnalyticsDB';
const STORE_NAME = 'activities';
const DB_VERSION = 1;

export async function openDB(): Promise<IDBDatabase> {
  if (PERSISTENT_HISTORY_ENABLED) return openHistoricalDatabase();
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => { const db = request.result; db.onversionchange = () => db.close(); resolve(db); };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
}

export async function saveActivityData(id: string, data: any): Promise<void> {
  const db = await openDB();
  try {
    if (db.version === HISTORICAL_DB_VERSION) {
      await commitHistoricalSourceChanges(db, [{ kind: 'put', row: { id, data } }]);
      notifyHistoricalSourceChange();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Activity transaction aborted'));
      transaction.onerror = () => reject(transaction.error || new Error('Activity transaction failed'));
      transaction.objectStore(STORE_NAME).put({ id, data });
    });
  } finally {
    db.close();
  }
}

export async function getActivityData(id: string): Promise<any> {
  try {
    return await readActivityMetricData(id);
  } catch (err) {
    console.warn('[IndexedDB] Could not get activity data:', err);
    return null;
  }
}

/** Read-only historical analytics access; release the database connection after each read. */
export async function readActivityMetricData(id: string): Promise<any> {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(id);
      transaction.oncomplete = () => resolve(request.result?.data ?? null);
      transaction.onabort = () => reject(transaction.error || new Error('Activity read aborted'));
    });
  } finally { db.close(); }
}

export async function deleteActivityData(id: string): Promise<void> {
  await deleteMultipleActivityData([id]);
}

/** Only explicitly requested deletion. Catalogue callers must wait for commit. */
export async function deleteMultipleActivityData(ids: readonly string[]): Promise<void> {
  const unique = [...new Set(ids)];
  if (!unique.length) return;
  if (unique.some(id => typeof id !== 'string' || !id)) throw new Error('Invalid activity ID');
  const db = await openDB();
  try {
    if (db.version === HISTORICAL_DB_VERSION) {
      await commitHistoricalSourceChanges(db, unique.map(id => ({ kind: 'delete', id })));
      notifyHistoricalSourceChange();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Activity deletion aborted'));
      for (const id of unique) tx.objectStore(STORE_NAME).delete(id);
    });
  } finally { db.close(); }
}

export async function getAllHistory(): Promise<any[]> {
  return (await getAllIndexedDbRows()).map(row => row.data);
}

/** Explicit replacement only; never used for migration, export or derivative recovery. */
export async function saveAllHistory(history: any[]): Promise<void> {
  const rows = history.map(activity => ({ id: activity.id, data: activity }));
  if (rows.some(row => typeof row.id !== 'string' || !row.id) || new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Invalid or duplicate activity IDs');
  const db = await openDB();
  try {
    if (db.version === HISTORICAL_DB_VERSION) {
      await commitHistoricalSourceChanges(db, rows.map(row => ({ kind: 'put', row })), true);
      notifyHistoricalSourceChange();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Activity replacement aborted'));
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const row of rows) store.put(row);
    });
  } finally { db.close(); }
}

export interface StoredFitFile {
  id: string;
  fileName: string;
  blob: Blob;
  bytes: Uint8Array;
}

export function ensureActivityFilename(rawName?: string | null, defaultExt: '.fit' | '.csv' = '.fit'): string {
  const cleaned = (rawName || 'activity')
    .trim()
    .replace(/[\x00-\x1f/\\?%*:|"<>]/g, '_')
    .replace(/^[._]+|[._]+$/g, '') || 'activity';
  const lower = cleaned.toLowerCase();
  if (lower.endsWith('.fit') || lower.endsWith('.csv')) {
    return cleaned;
  }
  return `${cleaned}${defaultExt}`;
}

export async function extractStoredFileBytes(storedData: any): Promise<Uint8Array | null> {
  if (!storedData) return null;

  const rawBytes = storedData.originalFileBytes;
  if (rawBytes instanceof ArrayBuffer && rawBytes.byteLength > 0) {
    return new Uint8Array(rawBytes.slice(0));
  }
  if (ArrayBuffer.isView(rawBytes) && rawBytes.byteLength > 0) {
    return new Uint8Array(rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength));
  }

  const orig = storedData.originalFile;
  if (!orig) return null;

  if (orig instanceof ArrayBuffer && orig.byteLength > 0) {
    return new Uint8Array(orig.slice(0));
  }
  if (ArrayBuffer.isView(orig) && orig.byteLength > 0) {
    return new Uint8Array(orig.buffer.slice(orig.byteOffset, orig.byteOffset + orig.byteLength));
  }
  if (typeof Blob !== 'undefined' && orig instanceof Blob && orig.size > 0) {
    try {
      const buf = await orig.arrayBuffer();
      return buf.byteLength > 0 ? new Uint8Array(buf) : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function reconstructStoredFile(storedData: any, fallbackName?: string): Promise<File | null> {
  const bytes = await extractStoredFileBytes(storedData);
  if (!bytes || bytes.byteLength === 0) return null;

  const rawName = storedData?.originalFileName || (storedData?.originalFile instanceof File ? storedData.originalFile.name : undefined) || fallbackName || 'activity.fit';
  const safeName = ensureActivityFilename(rawName, '.fit');
  const mime = safeName.toLowerCase().endsWith('.csv')
    ? 'text/csv'
    : (storedData?.originalFileType || 'application/octet-stream');

  return new File([bytes], safeName, { type: mime });
}

export async function getAllIndexedDbRows(): Promise<Array<{ id: string; data: any }>> {
  let db: IDBDatabase | undefined;
  try {
    db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      tx.oncomplete = () => resolve(request.result || []);
      tx.onabort = () => reject(tx.error ?? new Error('Activity inventory read aborted'));
    });
  } catch (err) {
    console.warn('[IndexedDB] Could not get all indexedDB rows:', err);
    return [];
  } finally { db?.close(); }
}

/** Archive deduplication is a read-only projection; never delete source records. */
export async function collectStoredFitFiles(rows: readonly { id: string; data: any }[]): Promise<StoredFitFile[]> {
  const results: StoredFitFile[] = [];
  const seenSignatures = new Set<string>();

  for (const row of rows) {
    const data = row.data;
    if (!data) continue;

    const bytes = await extractStoredFileBytes(data);
    if (!bytes || bytes.byteLength === 0) continue;

    const rawName = data.originalFileName || (data.originalFile instanceof File ? data.originalFile.name : undefined) || data.fullSummary?.name || `${row.id}.fit`;
    const safeName = ensureActivityFilename(rawName, '.fit');
    const mime = safeName.toLowerCase().endsWith('.csv')
      ? 'text/csv'
      : (data.originalFileType || 'application/octet-stream');
    const blob = new Blob([bytes], { type: mime });

    const sig = getActivitySignature({
      fullSummary: data.fullSummary,
      duration: data.fullSummary?.duration,
      distance: data.fullSummary?.distance,
      originalFileName: safeName,
      garminActivityId: data.garminActivityId
    });

    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);

    results.push({ id: row.id, fileName: safeName, blob, bytes });
  }
  return results;
}

export async function getAllStoredFitFiles(): Promise<StoredFitFile[]> {
  let db: IDBDatabase | undefined;
  try {
    db = await openDB();
    const rows = await new Promise<Array<{ id: string; data: any }>>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      tx.oncomplete = () => resolve(request.result || []);
      tx.onabort = () => reject(tx.error ?? new Error('Archive read aborted'));
    });
    return await collectStoredFitFiles(rows);
  } catch (err) {
    console.warn('[IndexedDB] Could not get all stored fit files:', err);
    return [];
  } finally {
    db?.close();
  }
}

/**
 * Commit a targeted profile derivative refresh only if the exact cached
 * source summary and points have not been replaced since calculation began.
 * Keep every original-file/equipment/other row field and await transaction
 * completion rather than merely the put request's success.
 */
export async function commitActivityProfileRefresh(
  id: string, expected: { fullSummary: unknown; fullData: unknown },
  replacement: { fullSummary: unknown; fullData: unknown },
  isCurrent: () => boolean,
): Promise<boolean> {
  const expectedSummary = JSON.stringify(expected.fullSummary);
  const expectedData = JSON.stringify(expected.fullData);
  const db = await openDB();
  try {
    if (db.version === HISTORICAL_DB_VERSION) {
      try {
        await commitHistoricalSourceChanges(db, [{ kind: 'refresh', id, expected, replacement, isCurrent }]);
      notifyHistoricalSourceChange();
        return true;
      } catch (error) {
        if (error instanceof SourceConflictError) return false;
        throw error;
      }
    }
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      let written = false;
      tx.oncomplete = () => resolve(written);
      tx.onabort = () => reject(tx.error ?? new Error('Profile refresh transaction aborted'));
      tx.onerror = () => reject(tx.error ?? new Error('Profile refresh transaction failed'));
      const read = store.get(id);
      read.onsuccess = () => {
        try {
          const row = read.result;
          if (!row?.data || !isCurrent() ||
              JSON.stringify(row.data.fullSummary) !== expectedSummary ||
              JSON.stringify(row.data.fullData) !== expectedData) return;
          const write = store.put({
            ...row,
            data: { ...row.data, fullSummary: replacement.fullSummary, fullData: replacement.fullData },
          });
          write.onsuccess = () => { written = true; };
        } catch {
          tx.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

/** Same transaction reads and patches the current row; no derivative revision changes for original-file-only caching. */
export async function cacheActivityOriginalFile(id: string, expected: any, patch: OriginalFileBackfill): Promise<boolean> {
  if (!expected) return false;
  const db = await openDB();
  try { return await cacheOriginalFileInDatabase(db, id, expected, patch); }
  finally { db.close(); }
}

export function cacheOriginalFileInDatabase(db: IDBDatabase, id: string, expected: any, patch: OriginalFileBackfill): Promise<boolean> {
  if (!expected) return Promise.resolve(false);
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite'), store = tx.objectStore(STORE_NAME);
    let written = false, failure: unknown;
    tx.oncomplete = () => resolve(written);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Original file cache transaction aborted'));
    const read = store.get(id);
    read.onsuccess = () => {
      try {
        const row = read.result;
        const merged = planOriginalFileBackfill(row?.data, expected, patch);
        if (merged) { store.put({ ...row, data: merged }); written = true; }
      } catch (error) { failure = error; tx.abort(); }
    };
  });
}
