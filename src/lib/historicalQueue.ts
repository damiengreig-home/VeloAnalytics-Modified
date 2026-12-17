export type QueueJob = { id: string; status: 'pending' | 'ready' | 'excluded' | 'failed'; lease?: { expiresAt: number } };
export type QueuePlan = { kind: 'complete' } | { kind: 'failed' } | { kind: 'wait'; until: number } | { kind: 'process'; ids: string[] };

/** Bound scheduling passes; an expired claim is eligible without trusting its old owner. */
export function planHistoricalQueue(jobs: readonly QueueJob[], now: number, retryFailed: boolean, batchSize = 16): QueuePlan {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) throw new Error('Invalid historical batch size');
  const pending = jobs.filter(job => job.status === 'pending' || (retryFailed && job.status === 'failed'));
  const available = pending.filter(job => !job.lease || job.lease.expiresAt <= now);
  if (available.length) return { kind: 'process', ids: available.slice(0, batchSize).map(job => job.id) };
  if (pending.length) return { kind: 'wait', until: Math.min(...pending.map(job => job.lease!.expiresAt)) };
  return jobs.some(job => job.status === 'failed') ? { kind: 'failed' } : { kind: 'complete' };
}
