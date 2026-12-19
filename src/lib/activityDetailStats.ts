import type { CyclingDataPoint, Lap } from '../types.ts';
import type { ActivityStartEvidence } from './activityStartEvidence.ts';

/** Minimum of available unsmoothed processed samples; do not synthesise absent readings. */
export function minimumObserved(points: CyclingDataPoint[], key: 'power' | 'heartRate' | 'cadence' | 'speed'): number | undefined {
  let min: number | undefined;
  for (const point of points) {
    const value = point[key];
    // Zero HR denotes missing sensor reading; zero power/speed/cadence may be valid.
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (key === 'heartRate' && value === 0)) continue;
    if (min === undefined || value < min) min = value;
  }
  return min;
}

/** A measured zero is meaningful for power, cadence and speed. */
export function formatLapValue(value: number | undefined, decimals = 0, missing = '—'): string {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals)
    : missing;
}

export function lapWork({ avgPower, duration }: Lap): number | undefined {
  return avgPower === undefined ? undefined : avgPower * duration / 1000;
}

/** Render source instant in the explicitly configured local zone; no implicit browser zone. */
export function localSourceTime(evidence: ActivityStartEvidence | undefined, timeZone: string | null): string {
  if (!evidence || evidence.basis === 'unknown' || !evidence.instant || !timeZone) return 'Unavailable';
  return localInstantTime(evidence.instant, timeZone);
}

/** Format an already-qualified instant in the explicitly selected local timezone. */
export function localInstantTime(value: string | null, timeZone: string | null): string {
  if (!value || !timeZone) return 'Unavailable';
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return 'Unavailable';
  try {
    return new Intl.DateTimeFormat('en-AU', { timeZone, hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23' }).format(instant);
  } catch { return 'Unavailable'; }
}
