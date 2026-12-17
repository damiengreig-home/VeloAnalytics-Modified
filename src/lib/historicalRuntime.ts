/** Temporary qualification switch: use only on an isolated synthetic-data browser profile.
 * Remove the legacy path only after integrated migration/worker/browser gates pass. */
export const PERSISTENT_HISTORY_ENABLED = import.meta.env?.VITE_HISTORICAL_CURVES_V2 === 'true';
const EVENT = 'veloanalytics-historical-source-change';
const CHANNEL = 'veloanalytics-historical-source-v2';

export function notifyHistoricalSourceChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(EVENT));
  try {
    const channel = new BroadcastChannel(CHANNEL);
    try { channel.postMessage('changed'); } finally { channel.close(); }
  } catch { /* polling and durable revision checks remain authoritative */ }
}

export function subscribeHistoricalChanges(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  let channel: BroadcastChannel | undefined;
  try { channel = new BroadcastChannel(CHANNEL); channel.onmessage = onChange; } catch { /* polling fallback */ }
  return () => { window.removeEventListener(EVENT, onChange); channel?.close(); };
}
