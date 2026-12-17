import { getActivitySignature } from '../lib/utils';

/**
 * Simple IndexedDB wrapper for storing large activity data.
 */
const DB_NAME = 'VeloAnalyticsDB';
const STORE_NAME = 'activities';
const DB_VERSION = 1;

export async function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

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
    const db = await openDB();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(id);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result?.data || null);
        transaction.onerror = () => reject(transaction.error);
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    console.warn(`[IndexedDB] Could not get activity data for ${id}:`, err);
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
      request.onsuccess = () => resolve(request.result?.data ?? null);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error || new Error('Activity read aborted'));
    });
  } finally { db.close(); }
}

export async function deleteActivityData(id: string): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.delete(id);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    console.warn(`[IndexedDB] Could not delete activity data for ${id}:`, err);
  }
}

export async function getAllHistory(): Promise<any[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve((request.result || []).map((r: any) => r.data));
        transaction.onerror = () => reject(transaction.error);
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    console.warn('[IndexedDB] Could not get all history:', err);
    return [];
  }
}

export async function saveAllHistory(history: any[]): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        
        // Clear existing data first
        store.clear();
        
        for (const activity of history) {
          store.put({ id: activity.id, data: activity });
        }

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    console.warn('[IndexedDB] Could not save all history:', err);
  }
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
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result || []);
        transaction.onerror = () => reject(transaction.error);
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    console.warn('[IndexedDB] Could not get all indexedDB rows:', err);
    return [];
  }
}

export async function getAllStoredFitFiles(): Promise<StoredFitFile[]> {
  try {
    const db = await openDB();
    const rows: Array<{ id: string; data: any }> = await new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result || []);
        transaction.onerror = () => reject(transaction.error);
      } catch (err) {
        reject(err);
      }
    });

    const results: StoredFitFile[] = [];
    const seenSignatures = new Set<string>();
    const duplicateIdsToDelete: string[] = [];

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

      if (seenSignatures.has(sig)) {
        duplicateIdsToDelete.push(row.id);
        continue;
      }
      seenSignatures.add(sig);

      results.push({ id: row.id, fileName: safeName, blob, bytes });
    }

    if (duplicateIdsToDelete.length > 0) {
      try {
        const cleanupTx = db.transaction(STORE_NAME, 'readwrite');
        const cleanupStore = cleanupTx.objectStore(STORE_NAME);
        for (const dupId of duplicateIdsToDelete) {
          cleanupStore.delete(dupId);
        }
      } catch (cleanupErr) {
        console.warn('[IndexedDB] Background cleanup of duplicate rows failed:', cleanupErr);
      }
    }

    return results;
  } catch (err) {
    console.warn('[IndexedDB] Could not get all stored fit files:', err);
    return [];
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
