import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { subDays, startOfWeek, endOfWeek, startOfMonth, startOfYear, format } from 'date-fns';
import { 
  HistoricalActivity, 
  ActivitySummary, 
  CyclingDataPoint, 
  PMCDataPoint, 
  SportCategory,
} from '../types';
import {
  saveActivityData,
  commitActivityProfileRefresh,
  getActivityData,
  deleteActivityData,
  deleteMultipleActivityData,
  ensureActivityFilename,
  reconstructStoredFile,
} from '../services/storage';
import { refreshProfileMetrics, refreshProfileBatch } from '../services/profileRecalculation';
import { recoverOriginalFit } from '../services/sourceRecovery';
import type { ProfileRefreshProgress } from '../services/profileRecalculation';
import { sameProfileRefreshCatalogueEntry, verifiedReceiptTransition } from '../lib/referenceCriticalPowerReceiptCompatibility';
import { profileInputsMatch, profileSemanticKey, canQualifyActivityProfileDate, catalogueProfileCurrent } from '../lib/athleteCalculationProfile';
import { persistProfileCatalogueRow, stripProfileCatalogueRow, reconciledProfileCatalogueRow } from '../lib/profileCataloguePersistence';
import { PROFILE_DEFAULTS } from './useSharedSettings';
import { calculateAerobicDecoupling } from '../services/metrics';
import { formatLocalDate, getActivitySignature } from '../lib/utils';
import { DEFAULT_PMC_INCLUDED_SPORTS, normalizeStressSource } from '../services/sportUtils';

interface HistoryHookDeps {
  workers: any;
  settings: any; // Result of useSharedSettings
}

async function serializeFileForStorage(file?: File | null): Promise<{
  originalFileBytes?: ArrayBuffer;
  originalFile?: Blob;
  originalFileName?: string;
  originalFileType?: string;
  garminActivityId?: number;
}> {
  if (!file) return {};
  const safeName = ensureActivityFilename(file.name, '.fit');
  const fileType = file.type || (safeName.toLowerCase().endsWith('.csv') ? 'text/csv' : 'application/octet-stream');
  const metaGarminId = (file as any)?.garminActivityId;
  const nameGarminMatch = safeName.match(/_(\d{8,15})\.fit$/i);
  const garminActivityId =
    typeof metaGarminId === 'number' && Number.isFinite(metaGarminId)
      ? metaGarminId
      : nameGarminMatch
        ? Number(nameGarminMatch[1])
        : undefined;

  try {
    const bytes =
      typeof file.arrayBuffer === 'function'
        ? await file.arrayBuffer()
        : await new Response(file).arrayBuffer();
    if (bytes && bytes.byteLength > 0) {
      const cleanBlob = new Blob([bytes], { type: fileType });
      return {
        originalFileBytes: bytes,
        originalFile: cleanBlob,
        originalFileName: safeName,
        originalFileType: fileType,
        garminActivityId,
      };
    }
  } catch (e) {
    console.warn('[Storage] Failed to extract ArrayBuffer from activity file:', e);
  }

  return {
    originalFile: file,
    originalFileName: safeName,
    originalFileType: fileType,
    garminActivityId,
  };
}

export function useActivityHistory({ workers, settings }: HistoryHookDeps) {
  const [history, setHistory] = useState<HistoricalActivity[]>(() => {
    const saved = localStorage.getItem('veloanalytics_history');
    const parsed = saved ? JSON.parse(saved) : [];
    // Migration & Deduplication: Ensure every activity has a bikeId and eliminate duplicate activities
    const seenSigs = new Set<string>();
    const deduplicated: HistoricalActivity[] = [];

    for (const h of parsed) {
      const sig = getActivitySignature(h);
      if (!seenSigs.has(sig)) {
        seenSigs.add(sig);
        deduplicated.push({
          ...h,
          sportCategory: h.sportCategory || 'cycling',
          stressSource: h.stressSource ? normalizeStressSource(h.stressSource) : undefined,
          bikeId: h.bikeId || 'default-bike'
        });
      }
    }
    return deduplicated;
  });

  const [data, setData] = useState<CyclingDataPoint[]>([]);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [estimatedCp, setEstimatedCp] = useState<number | null>(null);
  const [cpWPrime, setCpWPrime] = useState<{ cp: number; wPrime: number } | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [currentActivityId, setCurrentActivityId] = useState<string | null>(null);
  
  const [pmcResult, setPmcResult] = useState<{ key: string; data: PMCDataPoint[] } | null>(null);
  const [profileRefreshIssue, setProfileRefreshIssue] = useState<{ id: string; message: string } | null>(null);
  const [profileBatchProgress, setProfileBatchProgress] = useState<ProfileRefreshProgress | null>(null);
  const [isRecalculatingProfiles, setIsRecalculatingProfiles] = useState(false);
  const profileBatchRunning = useRef(false);
  const [isCalculatingPmc, setIsCalculatingPmc] = useState(false);
  const [pmcDateRange, setPmcDateRange] = useState<'all' | '1year' | '6months' | '3months' | '6weeks'>('all');
  const [pmcFocus, setPmcFocus] = useState<string | null>(null);
  const [pmcSportFilter, setPmcSportFilter] = useState<'included' | SportCategory>('included');

  const [trainingLoadRange, setTrainingLoadRange] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('weekly');
  const [volumeTrendsRange, setVolumeTrendsRange] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('weekly');
  const [bikeScoreSummaryView, setBikeScoreSummaryView] = useState<'weekly' | 'monthly' | 'yearly'>('weekly');

  const isActivityInLoadScope = useCallback((h: HistoricalActivity): boolean => {
    const sport: SportCategory = h.sportCategory || 'cycling';
    if (pmcSportFilter === 'included') {
      const map = settings.pmcIncludedSports || DEFAULT_PMC_INCLUDED_SPORTS;
      return map[sport] !== false;
    }
    return sport === pmcSportFilter;
  }, [pmcSportFilter, settings.pmcIncludedSports]);

  const staleProfileActivityIds = useMemo(() => new Set(history.filter(h =>
    !catalogueProfileCurrent(h.profileInputIdentity, settings.resolveActivityProfile(h.profileStartEvidence), h.sportCategory)
  ).map(h => h.id)), [history, settings.athleteProfile, settings.resolveActivityProfile]);
  const recoveryActivityIds = useMemo(() => new Set(history.filter(h => staleProfileActivityIds.has(h.id) || ((h.sportCategory ?? 'cycling') === 'cycling' && !settings.resolveActivityProfile(h.profileStartEvidence).date.date)).map(h => h.id)), [history, staleProfileActivityIds, settings.athleteProfile, settings.resolveActivityProfile]);
  const scopedLoadHistory = useMemo(() => history.filter(isActivityInLoadScope), [history, isActivityInLoadScope]);
  // Do not present a partial stress history as complete.
  const loadAnalyticsBlocked = scopedLoadHistory.some(h => staleProfileActivityIds.has(h.id));
  const pmcInputs = useMemo(() => loadAnalyticsBlocked ? [] : [...scopedLoadHistory]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(h => ({
      date: h.date,
      bikeScore: Number.isFinite(h.bikeScore) ? h.bikeScore : 0,
      relativeIntensity: Number.isFinite(h.relativeIntensity) ? h.relativeIntensity
        : (h.xPower && h.cp && h.cp > 0 ? Number((h.xPower / h.cp).toFixed(2)) : undefined),
    })), [scopedLoadHistory, loadAnalyticsBlocked]);
  const pmcKey = JSON.stringify([pmcDateRange, pmcInputs]);
  const pmcData = !loadAnalyticsBlocked && pmcResult?.key === pmcKey ? pmcResult.data : [];

  // Sync history to localStorage (stripped version)
  useEffect(() => {
    try {
      const bytes = JSON.stringify(history.map(stripProfileCatalogueRow));
      if (localStorage.getItem('veloanalytics_history') !== bytes) localStorage.setItem('veloanalytics_history', bytes);
    } catch (e) {
      console.error('Failed to save history to localStorage:', e);
    }
  }, [history]);

  useEffect(() => {
    let cancelled = false;
    if (loadAnalyticsBlocked || pmcInputs.length === 0) {
      setPmcResult(null);
      setIsCalculatingPmc(false);
      return;
    }
    const calculatePmcAsync = async () => {
      setIsCalculatingPmc(true);
      try {
        let allData = await workers.calculatePMC(pmcInputs);
        if (pmcDateRange !== 'all') {
          const days = { '6weeks': 42, '3months': 90, '6months': 180, '1year': 365 }[pmcDateRange];
          const filterStr = formatLocalDate(subDays(new Date(), days));
          allData = allData.filter((d: PMCDataPoint) => d.date >= filterStr);
        }
        if (!cancelled) setPmcResult({ key: pmcKey, data: allData });
      } catch {
        if (!cancelled) setPmcResult(null);
      } finally {
        if (!cancelled) setIsCalculatingPmc(false);
      }
    };
    calculatePmcAsync();
    return () => { cancelled = true; };
  }, [pmcKey, loadAnalyticsBlocked, pmcDateRange, workers.calculatePMC]);

  const currentPMC = useMemo(() => {
    if (pmcData.length === 0) return null;
    const todayStr = formatLocalDate(new Date());
    // Find the point for today, or the last one before today if today isn't there, or just the last one if all are in the past
    const todayPoint = pmcData.find(d => d.date === todayStr);
    if (todayPoint) return todayPoint;
    
    const historicalPoints = pmcData.filter(d => !d.isPredictive);
    if (historicalPoints.length > 0) return historicalPoints[historicalPoints.length - 1];
    
    return pmcData[pmcData.length - 1];
  }, [pmcData]);

  const predictedPMC = useMemo(() => {
    if (pmcData.length === 0) return null;
    return pmcData[pmcData.length - 1];
  }, [pmcData]);

  // Stats and Curves (strictly cycling or native power activities)
  const allTimeBestCurve = useMemo(() => {
    if (history.length === 0) return [];
    const powerActivities = history.filter(h => !staleProfileActivityIds.has(h.id) && ((h.sportCategory || 'cycling') === 'cycling' || (h.avgPower || 0) > 0));
    const durations = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600];
    return durations.map(d => {
      let maxPower = 0;
      powerActivities.forEach(h => {
        const curve = h.powerCurve || h.fullSummary?.powerCurve;
        const point = curve?.find(p => p.duration === d);
        if (point && point.power > maxPower) maxPower = point.power;
      });
      const labelMap: Record<number, string> = {
        1: '1s', 2: '2s', 5: '5s', 10: '10s', 20: '20s', 30: '30s', 
        60: '1m', 120: '2m', 300: '5m', 600: '10m', 1200: '20m', 
        1800: '30m', 3600: '60m'
      };
      return { duration: d, power: maxPower, label: labelMap[d] || `${d}s` };
    }).filter(p => p.power > 0);
  }, [history, staleProfileActivityIds]);

  const rolling90DayBestCurve = useMemo(() => {
    if (history.length === 0) return [];
    const ninetyDaysAgoStr = formatLocalDate(subDays(new Date(), 90));
    const recentHistory = history.filter(h => !staleProfileActivityIds.has(h.id) && h.date >= ninetyDaysAgoStr && ((h.sportCategory || 'cycling') === 'cycling' || (h.avgPower || 0) > 0));
    
    const durations = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600];
    return durations.map(d => {
      let maxPower = 0;
      recentHistory.forEach(h => {
        const curve = h.powerCurve || h.fullSummary?.powerCurve;
        const point = curve?.find(p => p.duration === d);
        if (point && point.power > maxPower) maxPower = point.power;
      });
      const labelMap: Record<number, string> = {
        1: '1s', 2: '2s', 5: '5s', 10: '10s', 20: '20s', 30: '30s', 
        60: '1m', 120: '2m', 300: '5m', 600: '10m', 1200: '20m', 
        1800: '30m', 3600: '60m'
      };
      return { duration: d, power: maxPower, label: labelMap[d] || `${d}s` };
    }).filter(p => p.power > 0);
  }, [history, staleProfileActivityIds]);

  const summarizeLoadBucket = (label: string, bucketActivities: HistoricalActivity[]) => {
    const sumSport = (s: SportCategory) =>
      Math.round(
        bucketActivities
          .filter(a => (a.sportCategory || 'cycling') === s)
          .reduce((sum, a) => sum + (Number.isFinite(a.bikeScore) ? a.bikeScore : 0), 0) * 10
      ) / 10;

    return {
      label,
      bikeScore: Math.round(bucketActivities.reduce((sum, a) => sum + (Number.isFinite(a.bikeScore) ? a.bikeScore : 0), 0) * 10) / 10,
      cyclingStress: sumSport('cycling'),
      runningStress: sumSport('running'),
      swimmingStress: sumSport('swimming'),
      strengthStress: sumSport('strength'),
      rowingStress: sumSport('rowing'),
      hikingStress: sumSport('hiking'),
      skiingStress: sumSport('skiing'),
      otherStress: sumSport('other'),
      work: bucketActivities.reduce((sum, a) => sum + (Number.isFinite(a.work) ? a.work! : (Number.isFinite(a.avgPower) ? (a.avgPower || 0) * (a.duration / 1000) : 0)), 0),
      duration: bucketActivities.reduce((sum, a) => sum + (Number.isFinite(a.duration) ? a.duration : 0), 0)
    };
  };

  const trainingLoadData = useMemo(() => {
    if (loadAnalyticsBlocked) return [];
    const scoped = history.filter(isActivityInLoadScope);
    if (scoped.length === 0) return [];
    const now = new Date();
    const data: any[] = [];
    
    if (trainingLoadRange === 'daily') {
      for (let i = 29; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const date = formatLocalDate(d);
        data.push(summarizeLoadBucket(date, scoped.filter(h => h.date === date)));
      }
    } else if (trainingLoadRange === 'weekly') {
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - (i * 7));
        const weekStart = startOfWeek(d, { weekStartsOn: 1 });
        const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
        const weekStartStr = formatLocalDate(weekStart);
        const weekEndStr = formatLocalDate(weekEnd);
        const weekActivities = scoped.filter(h => h.date >= weekStartStr && h.date <= weekEndStr);
        data.push(summarizeLoadBucket(`W${format(weekStart, 'w')}`, weekActivities));
      }
    } else if (trainingLoadRange === 'monthly') {
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthPrefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthActivities = scoped.filter(h => h.date.startsWith(monthPrefix));
        data.push(summarizeLoadBucket(format(d, 'MMM'), monthActivities));
      }
    } else {
      for (let i = 4; i >= 0; i--) {
        const year = now.getFullYear() - i;
        const yearPrefix = `${year}-`;
        const yearActivities = scoped.filter(h => h.date.startsWith(yearPrefix));
        data.push(summarizeLoadBucket(year.toString(), yearActivities));
      }
    }
    return data;
  }, [history, trainingLoadRange, isActivityInLoadScope, loadAnalyticsBlocked]);

  const volumeTrendsData = useMemo(() => {
    const scoped = history.filter(isActivityInLoadScope);
    if (scoped.length === 0) return [];
    const now = new Date();
    const data: any[] = [];
    
    if (volumeTrendsRange === 'daily') {
      for (let i = 29; i >= 0; i--) {
        const day = new Date(now);
        day.setDate(day.getDate() - i);
        const label = formatLocalDate(day);
        const activities = scoped.filter(h => h.date === label);
        data.push({
          label,
          distance: activities.reduce((sum, a) => sum + (a.distance || 0), 0),
          duration: activities.reduce((sum, a) => sum + (a.duration || 0), 0),
          elevation: activities.reduce((sum, a) => sum + (a.totalAscent || 0), 0)
        });
      }
    } else if (volumeTrendsRange === 'weekly') {
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - (i * 7));
        const weekStart = startOfWeek(d, { weekStartsOn: 1 });
        const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
        const weekStartStr = formatLocalDate(weekStart);
        const weekEndStr = formatLocalDate(weekEnd);
        const weekActivities = scoped.filter(h => h.date >= weekStartStr && h.date <= weekEndStr);
        data.push({
          label: `W${format(weekStart, 'w')}`,
          distance: weekActivities.reduce((sum, a) => sum + (a.distance || 0), 0),
          duration: weekActivities.reduce((sum, a) => sum + (a.duration || 0), 0),
          elevation: weekActivities.reduce((sum, a) => sum + (a.totalAscent || 0), 0)
        });
      }
    } else if (volumeTrendsRange === 'monthly') {
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthPrefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthActivities = scoped.filter(h => h.date.startsWith(monthPrefix));
        data.push({
          label: format(d, 'MMM'),
          distance: monthActivities.reduce((sum, a) => sum + (a.distance || 0), 0),
          duration: monthActivities.reduce((sum, a) => sum + (a.duration || 0), 0),
          elevation: monthActivities.reduce((sum, a) => sum + (a.totalAscent || 0), 0)
        });
      }
    } else {
      for (let i = 4; i >= 0; i--) {
        const year = now.getFullYear() - i;
        const yearPrefix = `${year}-`;
        const yearActivities = scoped.filter(h => h.date.startsWith(yearPrefix));
        data.push({
          label: year.toString(),
          distance: yearActivities.reduce((sum, a) => sum + (a.distance || 0), 0),
          duration: yearActivities.reduce((sum, a) => sum + (a.duration || 0), 0),
          elevation: yearActivities.reduce((sum, a) => sum + (a.totalAscent || 0), 0)
        });
      }
    }
    return data;
  }, [history, volumeTrendsRange, isActivityInLoadScope]);

  const bikeScoreSummaryData = useMemo(() => {
    if (loadAnalyticsBlocked) return [];
    const scoped = history.filter(isActivityInLoadScope);
    if (scoped.length === 0) return [];
    const sortedHistory = [...scoped].sort((a, b) => a.date.localeCompare(b.date));
    const summary: Record<string, { date: Date, bikeScore: number, label: string }> = {};

    sortedHistory.forEach(h => {
      const [y, m, d] = h.date.split('-').map(Number);
      const date = new Date(y, (m || 1) - 1, d || 1);
      let key = '';
      let label = '';
      let startOfPeriod: Date;

      if (bikeScoreSummaryView === 'weekly') {
        startOfPeriod = startOfWeek(date, { weekStartsOn: 1 });
        key = format(startOfPeriod, 'yyyy-ww');
        label = `Wk ${format(startOfPeriod, 'ww, yyyy')}`;
      } else if (bikeScoreSummaryView === 'monthly') {
        startOfPeriod = startOfMonth(date);
        key = format(startOfPeriod, 'yyyy-MM');
        label = format(startOfPeriod, 'MMM yyyy');
      } else {
        startOfPeriod = startOfYear(date);
        key = format(startOfPeriod, 'yyyy');
        label = format(startOfPeriod, 'yyyy');
      }

      if (!summary[key]) {
        summary[key] = { date: startOfPeriod, bikeScore: 0, label };
      }
      const score = Number.isFinite(h.bikeScore) ? h.bikeScore : 0;
      summary[key].bikeScore += score;
    });
    return Object.values(summary).sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [history, bikeScoreSummaryView, isActivityInLoadScope, loadAnalyticsBlocked]);

  // Handlers
  const pendingActivitiesRef = useRef<HistoricalActivity[]>([]);
  const batchDebounceTimerRef = useRef<any>(null);

  const flushHistoryBuffer = useCallback(() => {
    if (batchDebounceTimerRef.current) {
      clearTimeout(batchDebounceTimerRef.current);
      batchDebounceTimerRef.current = null;
    }
    if (pendingActivitiesRef.current.length > 0) {
      const itemsToCommit = [...pendingActivitiesRef.current];
      pendingActivitiesRef.current = [];
      setHistory(prev => {
        const updated = [...prev];
        for (const item of itemsToCommit) {
          const itemSig = getActivitySignature(item);
          const existingIdx = updated.findIndex(p => p.id === item.id || getActivitySignature(p) === itemSig);
          if (existingIdx >= 0) {
            updated[existingIdx] = item;
          } else {
            updated.push(item);
          }
        }
        return updated;
      });
    }
  }, []);

  useEffect(() => {
    return () => {
      if (batchDebounceTimerRef.current) {
        clearTimeout(batchDebounceTimerRef.current);
      }
    };
  }, []);

  const historyRef = useRef<HistoricalActivity[]>(history);
  historyRef.current = history;
  const recoverySettingsRef = useRef(settings);
  recoverySettingsRef.current = settings;

  const addToHistory = useCallback(async (
    activitySummary?: ActivitySummary, 
    activityData?: CyclingDataPoint[], 
    file?: File,
    options?: { debounceCommit?: boolean }
  ) => {
    const target = activitySummary || summary;
    const targetData = activityData || data;
    const targetFile = file || originalFile;
    
    if (!target || !target.startTime) return null;
    const startDate = target.startTime instanceof Date ? target.startTime : new Date(target.startTime);
    if (isNaN(startDate.getTime())) return null;
    const dateStr = formatLocalDate(startDate);

    const filePayload = await serializeFileForStorage(targetFile);
    const resolvedFileName = filePayload.originalFileName || targetFile?.name;
    const resolvedGarminId = filePayload.garminActivityId;

    const targetSig = getActivitySignature({
      startTime: startDate,
      fullSummary: target,
      duration: target.duration,
      distance: target.distance,
      avgPower: target.avgPower,
      originalFileName: resolvedFileName,
      garminActivityId: resolvedGarminId
    });

    // Check if an activity for this ride already exists in history or pending buffer
    const existingInHistory = historyRef.current.find(h => getActivitySignature(h) === targetSig);
    const existingInPendingIdx = pendingActivitiesRef.current.findIndex(h => getActivitySignature(h) === targetSig);

    const id = existingInHistory?.id || (existingInPendingIdx >= 0 ? pendingActivitiesRef.current[existingInPendingIdx].id : `${dateStr}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);
    
    const finalFileName = resolvedFileName || existingInHistory?.originalFileName;
    const finalGarminId = resolvedGarminId ?? existingInHistory?.garminActivityId;

    const newActivity: HistoricalActivity = {
      id,
      date: dateStr,
      startTime: startDate.toISOString(),
      profileStartEvidence: target.profileStartEvidence,
      profileInputIdentity: target.profileSnapshot ? profileSemanticKey(target.profileSnapshot) : undefined,
      name: target.name,
      sportCategory: target.sportCategory || 'cycling',
      subSport: target.subSport,
      source: target.source || (finalGarminId ? 'garmin' : 'fit'),
      stressSource: target.stressSource ? normalizeStressSource(target.stressSource) : undefined,
      rpe: target.rpe,
      calories: target.calories,
      bikeId: (target.sportCategory || 'cycling') === 'cycling' ? (existingInHistory?.bikeId ?? (existingInPendingIdx >= 0 ? pendingActivitiesRef.current[existingInPendingIdx].bikeId : undefined) ?? settings.activeBikeId) : undefined,
      bikeScore: target.bikeScore || 0,
      duration: target.duration,
      distance: target.distance,
      avgPower: target.avgPower,
      maxPower: target.maxPower,
      xPower: target.xPower,
      relativeIntensity: target.relativeIntensity,
      avgHeartRate: target.avgHeartRate,
      maxHeartRate: target.maxHeartRate,
      avgCadence: target.avgCadence,
      maxCadence: target.maxCadence,
      avgSpeed: target.avgSpeed,
      avgPaceSecPerKm: target.avgPaceSecPerKm,
      totalAscent: target.totalAscent,
      work: target.work,
      aerobicDecoupling: target.aerobicDecoupling,
      totalVolumeKg: target.strengthSummary?.totalVolumeKg,
      totalSets: target.strengthSummary?.activeSets,
      totalReps: target.strengthSummary?.totalReps,
      avgSwolf: target.swimSummary?.avgSwolf,
      cp: target.profileSnapshot?.inputs.cp.value ?? undefined,
      powerCurve: target.powerCurve,
      fullSummary: target,
      // Keep in-memory history state lightweight (IndexedDB holds fullData & originalFileBytes)
      fullData: undefined,
      originalFile: undefined,
      originalFileName: finalFileName,
      garminActivityId: finalGarminId
    };

    try {
      let persistedFilePayload = filePayload;
      if (!persistedFilePayload.originalFileBytes && !persistedFilePayload.originalFile) {
        const existingStored = await getActivityData(id);
        if (existingStored) {
          persistedFilePayload = {
            originalFileBytes: existingStored.originalFileBytes,
            originalFile: existingStored.originalFile,
            originalFileName: existingStored.originalFileName || finalFileName,
            originalFileType: existingStored.originalFileType,
            garminActivityId: existingStored.garminActivityId ?? finalGarminId,
          };
        }
      }

      await saveActivityData(id, { 
        fullSummary: target, 
        fullData: targetData,
        ...persistedFilePayload,
      });
    } catch (e) {
      console.error('Failed to save activity data to IndexedDB:', e);
      throw new Error('Activity storage failed; catalogue was not updated');
    }

    if (options?.debounceCommit) {
      // Buffer item and debounce commit to avoid 50x recalculation storms
      if (existingInPendingIdx >= 0) {
        pendingActivitiesRef.current[existingInPendingIdx] = newActivity;
      } else {
        pendingActivitiesRef.current.push(newActivity);
      }
      if (batchDebounceTimerRef.current) {
        clearTimeout(batchDebounceTimerRef.current);
      }
      batchDebounceTimerRef.current = setTimeout(() => {
        flushHistoryBuffer();
      }, 2500);
    } else {
      setHistory(prev => {
        const idx = prev.findIndex(h => h.id === id || getActivitySignature(h) === targetSig);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = newActivity;
          return updated;
        }
        return [...prev, newActivity];
      });
    }

    return id;
  }, [summary, data, originalFile, settings.activeBikeId, flushHistoryBuffer]);

  const addBatchToHistory = useCallback(async (
    items: Array<{ summary: ActivitySummary; data: CyclingDataPoint[]; file?: File }>
  ): Promise<string[]> => {
    if (!items || items.length === 0) return [];
    const batchEntries: Array<{
      id: string;
      sig: string;
      activity: HistoricalActivity;
      storagePayload: any;
    }> = [];

    const workingSigs = new Map<string, string>();
    for (const h of historyRef.current) {
      workingSigs.set(getActivitySignature(h), h.id);
    }

    for (const item of items) {
      const target = item.summary;
      const targetData = item.data;
      const targetFile = item.file;
      if (!target || !target.startTime) continue;
      const startDate = target.startTime instanceof Date ? target.startTime : new Date(target.startTime);
      if (isNaN(startDate.getTime())) continue;

      const dateStr = formatLocalDate(startDate);
      const filePayload = await serializeFileForStorage(targetFile);
      const resolvedFileName = filePayload.originalFileName || targetFile?.name;
      const resolvedGarminId = filePayload.garminActivityId;

      const targetSig = getActivitySignature({
        startTime: startDate,
        fullSummary: target,
        duration: target.duration,
        distance: target.distance,
        avgPower: target.avgPower,
        originalFileName: resolvedFileName,
        garminActivityId: resolvedGarminId
      });

      const existingId = workingSigs.get(targetSig);
      const id = existingId || `${dateStr}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      workingSigs.set(targetSig, id);

      const newActivity: HistoricalActivity = {
        id,
        date: dateStr,
        startTime: startDate.toISOString(),
        profileStartEvidence: target.profileStartEvidence,
        profileInputIdentity: target.profileSnapshot ? profileSemanticKey(target.profileSnapshot) : undefined,
        name: target.name,
        sportCategory: target.sportCategory || 'cycling',
        subSport: target.subSport,
        source: target.source || (resolvedGarminId ? 'garmin' : 'fit'),
        stressSource: target.stressSource ? normalizeStressSource(target.stressSource) : undefined,
        rpe: target.rpe,
        calories: target.calories,
        bikeId: (target.sportCategory || 'cycling') === 'cycling' ? (historyRef.current.find(h => h.id === id)?.bikeId ?? settings.activeBikeId) : undefined,
        bikeScore: target.bikeScore || 0,
        duration: target.duration,
        distance: target.distance,
        avgPower: target.avgPower,
        maxPower: target.maxPower,
        xPower: target.xPower,
        relativeIntensity: target.relativeIntensity,
        avgHeartRate: target.avgHeartRate,
        maxHeartRate: target.maxHeartRate,
        avgCadence: target.avgCadence,
        maxCadence: target.maxCadence,
        avgSpeed: target.avgSpeed,
        avgPaceSecPerKm: target.avgPaceSecPerKm,
        totalAscent: target.totalAscent,
        work: target.work,
        aerobicDecoupling: target.aerobicDecoupling,
        totalVolumeKg: target.strengthSummary?.totalVolumeKg,
        totalSets: target.strengthSummary?.activeSets,
        totalReps: target.strengthSummary?.totalReps,
        avgSwolf: target.swimSummary?.avgSwolf,
        cp: target.profileSnapshot?.inputs.cp.value ?? undefined,
        powerCurve: target.powerCurve,
        fullSummary: target,
        fullData: undefined,
        originalFile: undefined,
        originalFileName: resolvedFileName,
        garminActivityId: resolvedGarminId
      };

      batchEntries.push({
        id,
        sig: targetSig,
        activity: newActivity,
        storagePayload: {
          fullSummary: target,
          fullData: targetData,
          ...filePayload,
        }
      });
    }

    const committedEntries: typeof batchEntries = [];
    for (const entry of batchEntries) {
      try {
        await saveActivityData(entry.id, entry.storagePayload);
        committedEntries.push(entry);
      } catch (e) {
        console.error('Failed to save batch activity data to IndexedDB:', e);
      }
    }

    if (committedEntries.length > 0) {
      setHistory(prev => {
        const updated = [...prev];
        for (const entry of committedEntries) {
          const existingIdx = updated.findIndex(
            h => h.id === entry.id || getActivitySignature(h) === entry.sig
          );
          if (existingIdx >= 0) {
            updated[existingIdx] = entry.activity;
          } else {
            updated.push(entry.activity);
          }
        }
        return updated;
      });
    }

    return committedEntries.map(entry => entry.id);
  }, [settings.activeBikeId]);

  // Cross-version writes must still belong to the same persisted catalogue row
  // and live profile at the source transaction's compare-and-swap boundary.
  const profileTransitionCurrent = (expected: HistoricalActivity | undefined): boolean => {
    if (!expected) return false;
    try {
      settings.requireCurrentProfile();
      const persisted: HistoricalActivity[] = JSON.parse(localStorage.getItem('veloanalytics_history') ?? '[]');
      const matching = persisted.filter(row => row.id === expected.id);
      const live = historyRef.current.filter(row => row.id === expected.id);
      return matching.length === 1 && live.length === 1 &&
        sameProfileRefreshCatalogueEntry(expected, matching[0]) &&
        sameProfileRefreshCatalogueEntry(expected, live[0]);
    } catch { return false; }
  };
  const loadGenerationRef = useRef(0);
  const cancelPendingLoad = useCallback(() => { loadGenerationRef.current++; }, []);
  const loadFromHistory = useCallback(async (id: string) => {
    const generation = ++loadGenerationRef.current;
    const catalogue = history.find(h => h.id === id);
    let activity = catalogue;
    let stored: any = null;

    try {
      stored = await getActivityData(id);
    } catch (e) {
      console.error('Failed to fetch activity data from IndexedDB:', e);
    }

    // Direct hydration even if item was just uploaded and in pending buffer
    if (!activity && stored?.fullSummary) {
      const summaryDate = stored.fullSummary.startTime instanceof Date 
        ? stored.fullSummary.startTime 
        : new Date(stored.fullSummary.startTime);
      activity = {
        id,
        date: formatLocalDate(summaryDate),
        profileStartEvidence: stored.fullSummary.profileStartEvidence,
        profileInputIdentity: undefined, // Requalify the hydrated receipt before publishing identity.
        name: stored.fullSummary.name,
        bikeId: settings.activeBikeId,
        bikeScore: stored.fullSummary.bikeScore || 0,
        duration: stored.fullSummary.duration,
        distance: stored.fullSummary.distance,
        avgPower: stored.fullSummary.avgPower,
        maxPower: stored.fullSummary.maxPower,
        xPower: stored.fullSummary.xPower,
        relativeIntensity: stored.fullSummary.relativeIntensity,
        avgHeartRate: stored.fullSummary.avgHeartRate,
        maxHeartRate: stored.fullSummary.maxHeartRate,
        avgCadence: stored.fullSummary.avgCadence,
        maxCadence: stored.fullSummary.maxCadence,
        avgSpeed: stored.fullSummary.avgSpeed,
        totalAscent: stored.fullSummary.totalAscent,
        work: stored.fullSummary.work,
        aerobicDecoupling: stored.fullSummary.aerobicDecoupling,
        cp: stored.fullSummary.profileSnapshot?.inputs.cp.value ?? undefined,
        powerCurve: stored.fullSummary.powerCurve,
        fullSummary: stored.fullSummary,
        fullData: undefined,
        originalFile: undefined,
        originalFileName: stored.originalFileName
      };
    }

    if (!activity && !stored) return false;

    let fullSummary = stored?.fullSummary || activity?.fullSummary;
    let fullData = stored?.fullData || activity?.fullData;
    let originalFileBlob = activity?.originalFile || stored?.originalFile;
    let originalFileName = activity?.originalFileName || stored?.originalFileName;

    if (fullSummary && fullData) {
      const restoredSummary: ActivitySummary = {
        ...fullSummary!,
        ...(fullSummary!.stressSource ? { stressSource: normalizeStressSource(fullSummary!.stressSource) } : {}),
        startTime: new Date(fullSummary!.startTime),
        profileStartEvidence: fullSummary!.profileStartEvidence ?? activity?.profileStartEvidence,
        laps: fullSummary!.laps?.map(l => ({ ...l, startTime: new Date(l.startTime) }))
      };
      let restoredData: CyclingDataPoint[] = fullData.map(p => ({ ...p, timestamp: new Date(p.timestamp) }));

      let readySummary: ActivitySummary = { ...restoredSummary, name: activity?.name || restoredSummary.name };
      const currentProfile = settings.resolveActivityProfile(readySummary.profileStartEvidence);
      const crossVersion = currentProfile.schemaVersion === 2 && (stored?.fullSummary?.profileSnapshot?.schemaVersion === 1 ||
        Boolean(catalogue && catalogue.profileInputIdentity !== profileSemanticKey(currentProfile)));
      const transitionCurrent = () => !crossVersion || profileTransitionCurrent(catalogue);
      let issue: string | null = null;
      if (!canQualifyActivityProfileDate(currentProfile, readySummary.sportCategory)) {
        issue = 'Activity local date unresolved. Use Refresh All to recover the original source or configure Local Timezone.';
      } else if (!profileInputsMatch(readySummary.profileSnapshot, currentProfile)) {
        try {
          const refreshed = await refreshProfileMetrics(readySummary, restoredData, currentProfile, PROFILE_DEFAULTS, workers.calculateWPrimeBalance,
            stored?.fullSummary?.profileStartEvidence && transitionCurrent() ? catalogue : undefined);
          if (loadGenerationRef.current !== generation) return false;
          if (refreshed.status === 'blocked') {
            issue = refreshed.reason;
          } else if (!stored?.fullSummary || !stored?.fullData) {
            issue = 'The stored cache is unavailable for a verified refresh.';
          } else {
            const committed = await commitActivityProfileRefresh(id, {
              fullSummary: stored.fullSummary, fullData: stored.fullData,
            }, { fullSummary: refreshed.summary, fullData: refreshed.data }, () =>
              loadGenerationRef.current === generation && transitionCurrent() &&
              profileInputsMatch(currentProfile, settings.resolveActivityProfile(readySummary.profileStartEvidence)));
            if (committed) {
              readySummary = refreshed.summary;
              restoredData = refreshed.data;
            } else {
              issue = 'The activity or profile changed before refresh could be committed. Reopen the activity.';
            }
          }
        } catch {
          issue = 'Profile-dependent recalculation or persistence failed. Existing activity data has been retained.';
        }
      }
      const currentAtCompletion = !issue && canQualifyActivityProfileDate(currentProfile, readySummary.sportCategory) && transitionCurrent() && profileInputsMatch(readySummary.profileSnapshot, settings.resolveActivityProfile(readySummary.profileStartEvidence));
      if (loadGenerationRef.current !== generation) return false;
      if (currentAtCompletion && readySummary.profileSnapshot) {
        const calculated = readySummary;
        if (catalogue) {
          const live = historyRef.current.find(h => h.id === id);
          if (!live || !sameProfileRefreshCatalogueEntry(catalogue, live)) {
            issue = 'Source receipt is current but catalogue changed. Reopen the activity before reconciliation.';
          } else {
            const replacement = reconciledProfileCatalogueRow(live, calculated);
            if (!persistProfileCatalogueRow(localStorage, live, replacement)) {
              issue = 'Source receipt is current but catalogue persistence could not be verified. Reopen the activity.';
            } else {
              setHistory(prev => prev.map(h => h.id === id && sameProfileRefreshCatalogueEntry(live, h)
                ? reconciledProfileCatalogueRow(h, calculated) : h));
            }
          }
        }
      } else if (!issue) {
        issue = 'The profile changed during selection. Reopen the activity to refresh affected results.';
      }
      const estimate = readySummary.powerModel?.estimated;
      const cpWPrimeResult = estimate?.cp != null && estimate.wPrime != null
        ? { cp: estimate.cp, wPrime: estimate.wPrime } : null;

      const reconstructedFile = await reconstructStoredFile(
        stored || {
          originalFile: originalFileBlob,
          originalFileName,
        },
        restoredSummary.name
      );
      // Commit the complete selection only after asynchronous work succeeds.
      if (loadGenerationRef.current !== generation) return false;
      setCurrentActivityId(id);
      setSummary(readySummary);
      setData(restoredData);
      setCpWPrime(cpWPrimeResult);
      setEstimatedCp(estimate?.cp != null ? Math.round(estimate.cp) : null);
      setProfileRefreshIssue(issue ? { id, message: issue } : null);
      setOriginalFile(reconstructedFile);
      return true;
    }
    return false;
  }, [history, settings, workers]);

  const recalculateAffectedActivities = useCallback(async () => {
    if (profileBatchRunning.current || recoveryActivityIds.size === 0) return;
    profileBatchRunning.current = true;
    setIsRecalculatingProfiles(true);
    try {
      await refreshProfileBatch([...recoveryActivityIds], async id => {
        const activity = history.find(h => h.id === id);
        const stored = await getActivityData(id);
        if (!activity || !stored?.fullSummary) {
          return 'Stored activity summary is unavailable; existing record retained for separate recovery.';
        }
        const previous: ActivitySummary = {
          ...stored.fullSummary,
          startTime: new Date(stored.fullSummary.startTime),
          profileStartEvidence: stored.fullSummary.profileStartEvidence ?? activity.profileStartEvidence,
          laps: stored.fullSummary.laps?.map((lap: NonNullable<ActivitySummary['laps']>[number]) => ({ ...lap, startTime: new Date(lap.startTime) })),
        };
        const target = settings.resolveActivityProfile(previous.profileStartEvidence);
        const crossVersion = target.schemaVersion === 2 && (previous.profileSnapshot?.schemaVersion === 1 ||
          activity.profileInputIdentity !== profileSemanticKey(target));
        const transitionCurrent = () => !crossVersion || profileTransitionCurrent(activity);
        if (!transitionCurrent()) return 'Activity catalogue or profile changed; reopen before refresh.';
        let calculated = previous;
        if (!profileInputsMatch(previous.profileSnapshot, target) || !target.date.date || !Array.isArray(stored.fullData) || !stored.fullData.length) {
          let processingIsCurrent = () => true;
          let result = target.date.date && Array.isArray(stored.fullData) && stored.fullData.length > 0
            ? await refreshProfileMetrics(previous, stored.fullData, target, PROFILE_DEFAULTS, workers.batchCalculateWPrimeBalance,
                stored.fullSummary.profileStartEvidence ? activity : undefined)
            : { status: 'blocked' as const, reason: 'Activity local date unresolved.' };
          if (result.status === 'blocked') {
            const original = await reconstructStoredFile(stored, activity.originalFileName);
            if (!original) return result.reason + ' Stored original unavailable; existing activity retained.';
            const bike = settings.equipment.find((item: { id: string }) => item.id === activity.bikeId);
            const expectedProcessing = JSON.stringify([settings.enableVirtualPower, bike?.bikeWeight, bike?.ridingPosition, bike?.surfaceType]);
            processingIsCurrent = () => {
              const latest = recoverySettingsRef.current;
              const currentRecord = historyRef.current.find(h => h.id === id);
              if (!currentRecord || currentRecord.bikeId !== activity.bikeId || currentRecord.name !== activity.name) return false;
              const currentBike = latest.equipment.find((item: { id: string }) => item.id === currentRecord.bikeId);
              return JSON.stringify([latest.enableVirtualPower, currentBike?.bikeWeight, currentBike?.ridingPosition, currentBike?.surfaceType]) === expectedProcessing;
            };
            // Do not silently use the currently selected bike for legacy virtual power.
            if (settings.enableVirtualPower && !bike) return 'Original-source recovery needs the assigned equipment for virtual power.';
            result = await recoverOriginalFit(original, { ...previous, name: activity.name }, {
              resolveSettings: settings.resolveActivitySettings,
              processing: {
                bikeWeight: bike?.bikeWeight ?? settings.bikeWeight,
                ridingPosition: bike?.ridingPosition ?? settings.ridingPosition,
                surfaceType: bike?.surfaceType ?? settings.surfaceType,
                enableVirtualPower: settings.enableVirtualPower,
                workerCalculatePowerCurve: workers.batchCalculatePowerCurve,
                workerEstimateCPWPrime: workers.batchEstimateCPWPrime,
                workerCalculateWPrimeBalance: workers.batchCalculateWPrimeBalance,
              },
            });
          }
          if (result.status === 'blocked') return result.reason;
          const transition = !result.summary.retiredReferenceCPReceipt
            ? verifiedReceiptTransition(previous, result.summary.profileSnapshot ?? target, 'recalculated') : undefined;
          const refreshed = transition ? { ...result, summary: { ...result.summary, retiredReferenceCPReceipt: transition } } : result;
          const committed = await commitActivityProfileRefresh(id, {
            fullSummary: stored.fullSummary, fullData: stored.fullData,
          }, { fullSummary: refreshed.summary, fullData: refreshed.data }, () =>
            profileInputsMatch(refreshed.summary.profileSnapshot, settings.resolveActivityProfile(refreshed.summary.profileStartEvidence)) && processingIsCurrent() && transitionCurrent());
          if (!committed) return 'Activity or profile changed during refresh; retry recalculation.';
          calculated = refreshed.summary;
        }
        if (!transitionCurrent() || !calculated.profileSnapshot || !canQualifyActivityProfileDate(calculated.profileSnapshot, calculated.sportCategory) || !profileInputsMatch(calculated.profileSnapshot, settings.resolveActivityProfile(calculated.profileStartEvidence))) {
          return 'Profile changed during refresh; retry recalculation.';
        }
        const live = historyRef.current.find(h => h.id === id);
        if (!live || !sameProfileRefreshCatalogueEntry(activity, live)) {
          return 'Source receipt is current but catalogue changed; reopen before reconciliation.';
        }
        const replacement = reconciledProfileCatalogueRow(live, calculated);
        if (!persistProfileCatalogueRow(localStorage, live, replacement)) {
          return 'Source receipt is current but catalogue persistence could not be verified. Retry Refresh All or reopen the application.';
        }
        setHistory(prev => prev.map(h => h.id === id && sameProfileRefreshCatalogueEntry(live, h)
          ? reconciledProfileCatalogueRow(h, calculated) : h));

        return null;
      }, setProfileBatchProgress);
    } finally {
      profileBatchRunning.current = false;
      setIsRecalculatingProfiles(false);
    }
  }, [history, recoveryActivityIds, settings, workers]);

  const removeFromHistory = useCallback(async (id: string) => {
    await deleteActivityData(id);
    setHistory(prev => prev.filter(h => h.id !== id));
  }, []);

  const removeMultipleFromHistory = useCallback(async (ids: string[]) => {
    await deleteMultipleActivityData(ids);
    const removed = new Set(ids);
    setHistory(prev => prev.filter(h => !removed.has(h.id)));
  }, []);

  const updateActivityName = useCallback((id: string, newName: string) => {
    setHistory(prev => prev.map(h => {
      if (h.id === id) {
        const updated = { ...h, name: newName };
        if (updated.fullSummary) updated.fullSummary = { ...updated.fullSummary, name: newName };
        return updated;
      }
      return h;
    }));
    if (currentActivityId === id && summary) {
      setSummary(prev => prev ? { ...prev, name: newName } : null);
    }
  }, [currentActivityId, summary]);

  const updateActivityBike = useCallback((id: string, bikeId: string) => {
    setHistory(prev => prev.map(h => {
      if (h.id === id) {
        return { ...h, bikeId };
      }
      return h;
    }));
  }, []);

  const addManualActivity = useCallback(async (
    activitySummary: ActivitySummary,
    points: CyclingDataPoint[]
  ): Promise<string> => {
    const startDate = activitySummary.startTime instanceof Date
      ? activitySummary.startTime
      : new Date(activitySummary.startTime);
    const dateStr = formatLocalDate(startDate);
    const id = `manual-${dateStr}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const entry: HistoricalActivity = {
      id,
      date: dateStr,
      startTime: startDate.toISOString(),
      profileStartEvidence: activitySummary.profileStartEvidence,
      profileInputIdentity: activitySummary.profileSnapshot ? profileSemanticKey(activitySummary.profileSnapshot) : undefined,
      cp: activitySummary.profileSnapshot?.inputs.cp.value ?? undefined,
      name: activitySummary.name,
      sportCategory: activitySummary.sportCategory || 'strength',
      subSport: activitySummary.subSport,
      source: 'manual',
      stressSource: activitySummary.stressSource ? normalizeStressSource(activitySummary.stressSource) : undefined,
      rpe: activitySummary.rpe,
      calories: activitySummary.calories,
      bikeId: activitySummary.sportCategory === 'cycling' ? settings.activeBikeId : undefined,
      bikeScore: activitySummary.bikeScore || 0,
      duration: activitySummary.duration,
      distance: activitySummary.distance,
      avgHeartRate: activitySummary.avgHeartRate,
      maxHeartRate: activitySummary.maxHeartRate,
      avgPaceSecPerKm: activitySummary.avgPaceSecPerKm,
      totalVolumeKg: activitySummary.strengthSummary?.totalVolumeKg,
      totalSets: activitySummary.strengthSummary?.activeSets,
      totalReps: activitySummary.strengthSummary?.totalReps,
      avgSwolf: activitySummary.swimSummary?.avgSwolf,
      fullSummary: activitySummary,
      fullData: undefined,
      originalFile: undefined,
    };

    try {
      await saveActivityData(id, {
        fullSummary: activitySummary,
        fullData: points,
      });
    } catch (e) {
      console.error('Failed to persist manual activity:', e);
      throw new Error('Manual activity storage failed; catalogue was not updated');
    }

    setHistory(prev => [...prev, entry]);
    cancelPendingLoad();
    setCurrentActivityId(id);
    setSummary(activitySummary);
    setData(points);
    setCpWPrime(null);
    setEstimatedCp(null);
    setOriginalFile(null);

    return id;
  }, [settings.activeBikeId, cancelPendingLoad]);

  const updateActivitySummary = useCallback(async (
    id: string,
    updatedSummary: ActivitySummary
  ) => {
    const selectionGeneration = loadGenerationRef.current;
    const existing = await getActivityData(id);
    if (!existing?.fullSummary || !Array.isArray(existing.fullData) || currentActivityId !== id || !summary || loadGenerationRef.current !== selectionGeneration) {
      window.alert('The stored activity is unavailable. Reopen the activity before editing.');
      return;
    }
    // The strength editor changes only these fields, not the source/profile receipt.
    const fields = ['strengthSummary', 'rpe', 'stressSource', 'bikeScore', 'relativeIntensity'] as const;
    if (fields.some(field => JSON.stringify(existing.fullSummary[field]) !== JSON.stringify(summary[field]))) {
      window.alert('The activity changed before the edit. Reopen the activity and retry.');
      return;
    }
    const replacement: ActivitySummary = { ...existing.fullSummary };
    Object.assign(replacement, Object.fromEntries(fields.map(field => [field, updatedSummary[field]])));
    try {
      const committed = await commitActivityProfileRefresh(id,
        { fullSummary: existing.fullSummary, fullData: existing.fullData },
        { fullSummary: replacement, fullData: existing.fullData }, () => loadGenerationRef.current === selectionGeneration);
      if (!committed) { window.alert('The activity changed before the edit. Reopen the activity and retry.'); return; }
    } catch {
      window.alert('The activity edit could not be saved. No catalogue update was made.');
      return;
    }
    // Retain the current display name, which is catalogue metadata.
    updatedSummary = { ...replacement, name: updatedSummary.name };
    if (loadGenerationRef.current === selectionGeneration) {
      setSummary(prev => prev ? { ...prev, ...Object.fromEntries(fields.map(field => [field, replacement[field]])) } : prev);
    }

    setHistory(prev => prev.map(h => {
      if (h.id !== id) return h;
      return {
        ...h,
        bikeScore: updatedSummary.bikeScore ?? h.bikeScore,
        relativeIntensity: updatedSummary.relativeIntensity ?? h.relativeIntensity,
        stressSource: updatedSummary.stressSource ? normalizeStressSource(updatedSummary.stressSource) : h.stressSource,
        rpe: updatedSummary.rpe,
        calories: updatedSummary.calories,
        totalVolumeKg: updatedSummary.strengthSummary?.totalVolumeKg,
        totalSets: updatedSummary.strengthSummary?.activeSets,
        totalReps: updatedSummary.strengthSummary?.totalReps,
        avgSwolf: updatedSummary.swimSummary?.avgSwolf,
        fullSummary: { ...updatedSummary, name: h.name },
      };
    }));

  }, [currentActivityId, summary]);

  return {
    history, setHistory,
    data, setData,
    summary, setSummary,
    estimatedCp, setEstimatedCp,
    cpWPrime, setCpWPrime,
    originalFile, setOriginalFile,
    currentActivityId, setCurrentActivityId,
    
    pmcData, staleProfileActivityIds, loadAnalyticsBlocked, profileRefreshIssue,
    isCalculatingPmc,
    pmcDateRange, setPmcDateRange,
    pmcFocus, setPmcFocus,
    pmcSportFilter, setPmcSportFilter,
    currentPMC,
    predictedPMC,

    trainingLoadRange, setTrainingLoadRange,
    volumeTrendsRange, setVolumeTrendsRange,
    bikeScoreSummaryView, setBikeScoreSummaryView,
    
    trainingLoadData,
    volumeTrendsData,
    bikeScoreSummaryData,
    allTimeBestCurve,
    rolling90DayBestCurve,
    
    addToHistory,
    addBatchToHistory,
    addManualActivity,
    flushHistoryBuffer,
    loadFromHistory, cancelPendingLoad,
    recalculateAffectedActivities, recoveryActivityIds, profileBatchProgress, isRecalculatingProfiles,
    removeFromHistory,
    removeMultipleFromHistory,
    updateActivityName,
    updateActivityBike,
    updateActivitySummary
  };
}
