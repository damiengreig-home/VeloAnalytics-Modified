import { CURVE_METHOD_VERSION, type ActivityMetricCurveRecord } from './historicalCurveRecords.ts';
import type { ActivityAnalyticalState } from '../services/historicalCurveSchema.ts';

export type CatalogueEntry = { id: string; date: string | null; profileIdentity: string | null; exclusion: 'manual' | 'stale' | 'unresolvedDate' | null };
export type JobLease = { token: string; owner: string; expiresAt: number };
export type JobState = ActivityAnalyticalState & { profileIdentity?: string | null; lease?: JobLease };
export type JobTicket = { id: string; date: string; profileIdentity: string; sourceRevision: string; sourceEpoch: number; catalogueIdentity: string; token: string; owner: string };
export const JOB_LEASE_MS = 120_000;

/** Stable across catalogue ordering, display name and equipment changes. */
export function catalogueIdentity(entries: readonly CatalogueEntry[]): string {
  const ordered = [...entries].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if (ordered.some((entry, i) => !entry.id || (i > 0 && ordered[i - 1].id === entry.id))) throw new Error('Invalid catalogue identity');
  return JSON.stringify([CURVE_METHOD_VERSION, ordered.map(e => [e.id, e.date, e.profileIdentity, e.exclusion])]);
}

export function matchingCurve(state: JobState, curve: ActivityMetricCurveRecord | undefined): boolean {
  return !!curve && curve.id === state.id && curve.sourceRevision === state.sourceRevision &&
    curve.methodVersion === CURVE_METHOD_VERSION && state.analyticalIdentity !== null && curve.analyticalIdentity === state.analyticalIdentity;
}

/** Pure reconciliation. Source keys, never full telemetry, establish source presence. */
export function reconcileActivity(entry: CatalogueEntry, sourceExists: boolean, previous: JobState | undefined, curve: ActivityMetricCurveRecord | undefined, newRevision: () => string): JobState {
  const prior = sourceExists ? previous : undefined;
  const base: JobState = { id: entry.id, sourceRevision: prior?.sourceRevision ?? newRevision(), analyticalIdentity: prior?.analyticalIdentity ?? null,
    date: entry.date, profileIdentity: entry.profileIdentity, status: 'pending', reason: null };
  const reason = entry.exclusion ?? (!entry.date || !entry.profileIdentity ? 'unresolvedDate' : !sourceExists ? 'missingSource' : null);
  if (reason) return { ...base, status: 'excluded', reason };
  const sameQualification = prior?.date === entry.date && prior?.profileIdentity === entry.profileIdentity;
  if (sameQualification && prior?.status === 'ready' && matchingCurve(base, curve) && curve?.date === entry.date) return { ...base, status: 'ready' };
  if (sameQualification && prior?.status === 'excluded' && prior.reason === 'unusableTelemetry' && prior.analyticalIdentity !== null) return { ...base, status: 'excluded', reason: prior.reason };
  if (sameQualification && prior?.status === 'failed') return { ...base, status: 'failed', reason: prior.reason };
  return base;
}

export function canClaim(state: JobState, now: number, retryFailed = false): boolean {
  return !!state.date && !!state.profileIdentity && (state.status === 'pending' || (retryFailed && state.status === 'failed')) &&
    (!state.lease || state.lease.expiresAt <= now);
}

export function ownsJob(state: JobState | undefined, ticket: JobTicket, now: number): boolean {
  return !!state && state.status === 'pending' && state.id === ticket.id && state.date === ticket.date &&
    state.profileIdentity === ticket.profileIdentity && state.sourceRevision === ticket.sourceRevision &&
    state.lease?.token === ticket.token && state.lease.owner === ticket.owner && state.lease.expiresAt > now;
}
