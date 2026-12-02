/** Historical Apple snapshot models and shortcut payload definitions.
 * Snapshot publication is disabled in VeloAnalytics Modified.
 * This module is retained for compatibility; no UI invokes it.
 */

export interface AppleSiriSnapshot {
  timestamp: string;
  // Standard (Garmin-aligned / PMC) Readiness
  readinessScore: number;
  readinessStatus: string;
  readinessModel: string;

  // Experimental Velo Readiness (multi-pillar fatigue, sleep, HRV, PMC engine)
  veloReadinessScore?: number;
  veloReadinessStatus?: string;
  isVeloReadinessEnabled: boolean;
  activeScoreType: 'standard' | 'veloReadiness';

  stressBalance: number; // SB (Stress Balance / Form)
  shortTermStress: number; // STS (Acute Fatigue, 7-day EWMA)
  longTermStress: number; // LTS (Chronic Fitness, 42-day EWMA)
  sleepScore?: number;
  sleepDurationHours?: number;
  hrvOvernight?: number;
  
  // Real Latest Ride Metrics (Open-Source Golden Cheetah / VeloAnalytics standards)
  latestRide?: {
    date: string;
    name: string;
    sportCategory?: string;
    distanceKm: number;
    durationMinutes: number;
    xPower?: number;
    relativeIntensity?: number;
    avgPower?: number;
    avgHeartRate?: number;
    bikeScore: number;
    workKilojoules?: number;
  };

  // Real 7-Day Rolling Volume & Stress Block
  trainingBlock7Days: {
    totalRides: number;
    totalKm: number;
    totalHours: number;
    totalBikeScore: number;
  };

  // Real 28-Day Rolling Volume & Stress Block
  trainingBlock28Days: {
    totalRides: number;
    totalKm: number;
    totalHours: number;
    totalBikeScore: number;
  };
}

/** Retired compatibility entry point: no browser or native snapshot publication. */
export async function syncAppleSiriSnapshot(_snapshot: AppleSiriSnapshot): Promise<boolean> {
  return false;
}

/**
 * Generates an Apple Shortcut JSON definition ready for download or import.
 */
export function generateAppleShortcutPayload(snapshot: AppleSiriSnapshot | null): string {
  const current = snapshot || {
    timestamp: new Date().toISOString(),
    readinessScore: 80,
    readinessStatus: "Prime / Optimal",
    readinessModel: "Standard (Garmin-aligned)",
    stressBalance: 0,
    shortTermStress: 0,
    longTermStress: 0,
    trainingBlock7Days: { totalRides: 0, totalKm: 0, totalHours: 0, totalBikeScore: 0 },
    trainingBlock28Days: { totalRides: 0, totalKm: 0, totalHours: 0, totalBikeScore: 0 }
  };

  // Never route a modified-fork shortcut to the upstream hosted application.
  // The native scheme is reserved for the fork; native registration is not qualified.
  const native = typeof window !== 'undefined' &&
    Boolean((window as any).__TAURI__ || (window as any).__TAURI_INTERNALS__);
  const base = new URL(
    !native && typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)
      ? window.location.href
      : 'veloanalytics-modified://app/'
  );
  base.search = '';
  base.hash = '';
  const actionUrl = (action?: string) => {
    const target = new URL(base.href);
    if (action) target.searchParams.set('action', action);
    return target.href;
  };

  return JSON.stringify({
    appName: "VeloAnalytics Modified",
    version: "1.3",
    generatedAt: new Date().toISOString(),
    supportedQueries: [
      "What is my Velo Readiness?",
      "What was my last ride in VeloAnalytics Modified?",
      "How much did I ride this week in VeloAnalytics Modified?",
      "Check my 28-day training load in VeloAnalytics Modified",
      "Check my Stress Balance in VeloAnalytics Modified",
      "Ask Velo Coach if I should ride today"
    ],
    state: current,
    urlActions: {
      openApp: actionUrl(),
      openCoach: actionUrl('coach'),
      openReadiness: actionUrl('readiness'),
      openPmc: actionUrl('pmc')
    }
  }, null, 2);
}
