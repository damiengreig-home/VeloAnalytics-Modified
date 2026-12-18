import FitParser from 'fit-file-parser';
import type { ActivitySummary } from '../types';
import type { ActivityStartEvidence } from '../lib/activityStartEvidence';
import { preserveReferenceCPReceipt } from '../lib/referenceCriticalPowerReceiptCompatibility';
import type { ActivityProfileSnapshot } from '../lib/athleteCalculationProfile';
import { normalizeFitData } from '../lib/fitParserUtils';
import { processActivityData } from './activityProcessor';
import type { ProcessingContext } from './activityProcessor';
import type { ProfileRefreshResult } from './profileRecalculation';

export interface SourceRecoveryContext {
  resolveSettings: (evidence: ActivityStartEvidence) => Pick<ProcessingContext, 'cp' | 'maxHR' | 'restingHR' | 'thresholdRunPaceSecPerKm' | 'criticalSwimSpeedSecPer100m' | 'manualCP' | 'manualWPrime' | 'cpMode' | 'userWeight' | 'weightUnit' | 'powerZoneDefinitions' | 'hrZoneDefinitions'> & { profileSnapshot: ActivityProfileSnapshot };
  processing: Pick<ProcessingContext, 'bikeWeight' | 'enableVirtualPower' | 'ridingPosition' | 'surfaceType' | 'workerCalculatePowerCurve' | 'workerEstimateCPWPrime' | 'workerCalculateWPrimeBalance'>;
}

/** Reparse original FIT bytes, never processed cache points. No storage writes here. */
export async function recoverOriginalFit(file: File, previous: ActivitySummary, context: SourceRecoveryContext): Promise<ProfileRefreshResult> {
  if (!/\.fit$/i.test(file.name) || previous.source === 'manual') return { status: 'blocked', reason: 'Original FIT source required; CSV/manual recovery is not supported.' };
  try {
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength < 12 || new TextDecoder().decode(bytes.slice(8, 12)) !== '.FIT') {
      return { status: 'blocked', reason: 'Stored original does not have a FIT header.' };
    }
    const parsed = await new Promise<ReturnType<typeof normalizeFitData>>((resolve, reject) => {
      const parser = new FitParser({ force: true, speedUnit: 'km/h', lengthUnit: 'm', temperatureUnit: 'celsius' });
      parser.parse(bytes, (error: any, raw: any) => {
        if (error) return reject(error);
        try { resolve(normalizeFitData(raw, bytes)); } catch (err) { reject(err); }
      });
    });
    const evidence = previous.profileStartEvidence?.basis === 'garmin' ? previous.profileStartEvidence : parsed.sportMeta.profileStartEvidence;
    if (!evidence || evidence.basis === 'unknown') return { status: 'blocked', reason: 'Original FIT has no attributable activity start.' };
    const resolved = context.resolveSettings(evidence);
    if (!resolved.profileSnapshot.date.date) return { status: 'blocked', reason: 'Original FIT start found, but local date unresolved. Configure Local Timezone and retry.' };
    if (!parsed.points.length) return { status: 'blocked', reason: 'Original FIT contains no usable telemetry.' };
    const { summary } = await processActivityData(parsed.points, file.name, {
      ...resolved, ...context.processing, profileStartEvidence: evidence,
      sportCategory: previous.sportCategory, subSport: previous.subSport,
      source: previous.source ?? 'fit', rpe: previous.rpe, notes: previous.notes,
      sportMeta: parsed.sportMeta, calories: previous.calories,
    }, parsed.laps);
    if (!summary.profileSnapshot?.date.date || !summary.powerProcessing || !Number.isFinite(summary.duration) || summary.duration <= 0) {
      return { status: 'blocked', reason: 'Original-source calculation did not produce a qualified summary.' };
    }
    const archive = preserveReferenceCPReceipt(previous, summary.profileSnapshot, 'recalculated');
    return { status: 'refreshed', summary: { ...summary, name: previous.name,
      ...(archive ? { retiredReferenceCPReceipt: archive } : {}) }, data: parsed.points };
  } catch {
    return { status: 'blocked', reason: 'Original FIT parsing or calculation failed; existing activity retained.' };
  }
}
