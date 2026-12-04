import { isProfileDate, resolveActivityProfileDate } from './athleteProfile.ts';
import type { ActivityProfileDate } from './athleteProfile.ts';

type StartBasis = 'fit_session' | 'fit_first_record' | 'csv_first_record' | 'garmin' | 'manual';

/**
 * Source-attributable activity start, independent of the parser's display
 * timestamps. Missing evidence must never be replaced with import time.
 */
export type ActivityStartEvidence =
  | { basis: StartBasis; instant: string; localDate?: string }
  | { basis: StartBasis; localDate: string; instant?: string }
  | { basis: 'unknown' };

export function unknownActivityStart(): ActivityStartEvidence {
  return { basis: 'unknown' };
}

function clockDate(value: unknown): { date: string; clock: string; zone: string } | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)(Z|[+-]\d{2}:\d{2})?$/i.exec(value.trim());
  if (!match || !isProfileDate(match[1])) return null;
  const [hour, minute, second = 0] = match[2].split(':').map(Number);
  if (hour > 23 || minute > 59 || second >= 60) return null;
  const zone = match[3] || '';
  if (/^[+-]/.test(zone)) {
    const h = Number(zone.slice(1, 3));
    const m = Number(zone.slice(4));
    if (h > 14 || m > 59 || (h === 14 && m > 0)) return null;
  }
  return { date: match[1], clock: match[2], zone };
}

function explicitInstant(value: unknown, basis: StartBasis): ActivityStartEvidence {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime())
      ? { basis, instant: value.toISOString() }
      : unknownActivityStart();
  }
  const parsed = clockDate(value);
  if (!parsed?.zone) return unknownActivityStart();
  const instant = new Date(parsed.date + 'T' + parsed.clock + parsed.zone);
  if (!Number.isFinite(instant.getTime())) return unknownActivityStart();
  // UTC is an instant, not evidence of the athlete's local date.
  const hasLocalOffset = /^[+-]/.test(parsed.zone) && !/^[+-]00:00$/.test(parsed.zone);
  return {
    basis, instant: instant.toISOString(),
    ...(hasLocalOffset ? { localDate: parsed.date } : {}),
  };
}

/** Prefer the actual native session start, then the first source record. */
export function fitActivityStart(sessionStart: unknown, firstRecord: unknown): ActivityStartEvidence {
  const native = (value: unknown, basis: StartBasis): ActivityStartEvidence => {
    // Only named native FIT date_time fields may use FIT epoch seconds.
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0x10000000 && value < 0xffffffff) {
      return explicitInstant(new Date((value + 631065600) * 1000), basis);
    }
    return explicitInstant(value, basis);
  };
  const session = native(sessionStart, 'fit_session');
  return session.basis !== 'unknown' ? session : native(firstRecord, 'fit_first_record');
}

/** Only FitCSVTool's explicitly identified timestamp field has FIT-epoch semantics. */
export function csvActivityStart(raw: unknown, fitCsvTool = false): ActivityStartEvidence {
  if (fitCsvTool && typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
    const seconds = Number(raw);
    if (Number.isSafeInteger(seconds) && seconds >= 0x10000000 && seconds < 0xffffffff) {
      return explicitInstant(new Date((seconds + 631065600) * 1000), 'csv_first_record');
    }
  }
  return explicitInstant(raw, 'csv_first_record');
}

/** Garmin's named local/GMT fields have different semantics from an arbitrary CSV clock. */
export function garminActivityStart(local: unknown, gmt: unknown): ActivityStartEvidence {
  const localClock = clockDate(local);
  const gmtClock = clockDate(gmt);
  const utc = gmtClock && !gmtClock.zone
    ? explicitInstant(gmtClock.date + 'T' + gmtClock.clock + 'Z', 'garmin')
    : gmtClock && /^(Z|[+-]00:00)$/i.test(gmtClock.zone)
      ? explicitInstant(gmt, 'garmin')
      : unknownActivityStart();
  if (!localClock) return utc;
  if (utc.basis !== 'unknown' && utc.instant) {
    const localAsUtc = Date.parse(localClock.date + 'T' + localClock.clock + 'Z');
    if (!Number.isFinite(localAsUtc) || Math.abs(localAsUtc - Date.parse(utc.instant)) > 14 * 3600000) {
      return utc;
    }
    return { basis: 'garmin', instant: utc.instant, localDate: localClock.date };
  }
  return { basis: 'garmin', localDate: localClock.date };
}

export function manualActivityStart(date: unknown): ActivityStartEvidence {
  return isProfileDate(date) ? { basis: 'manual', localDate: date } : unknownActivityStart();
}

/** Old cached activities without source evidence remain unresolved. */
export function resolveEvidenceDate(
  evidence: ActivityStartEvidence | undefined, fallbackTimeZone: string | null,
): ActivityProfileDate {
  if (!evidence || evidence.basis === 'unknown' ||
      !['fit_session', 'fit_first_record', 'csv_first_record', 'garmin', 'manual'].includes(evidence.basis)) {
    return { date: null, provenance: 'unknown' };
  }
  // Archived summaries are untrusted JSON; validate again at the analytical boundary.
  if (evidence.localDate !== undefined && !isProfileDate(evidence.localDate)) {
    return { date: null, provenance: 'unknown' };
  }
  if (evidence.instant !== undefined &&
    (typeof evidence.instant !== 'string' || explicitInstant(evidence.instant, 'fit_session').basis === 'unknown')) {
    return { date: null, provenance: 'unknown' };
  }
  return resolveActivityProfileDate(evidence.instant ?? '', {
    localDate: evidence.localDate, fallbackTimeZone,
  });
}
