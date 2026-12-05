import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LayoutList, Loader2, RefreshCw, Upload, CheckCircle2, Play, Pause, AlertCircle } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

import { cn } from './lib/utils';
import { METRIC_COLORS } from './constants/metricColors';

import { Header } from './components/layout/Header';
import { AboutModal } from './components/modals/AboutModal';
import { SettingsModal } from './components/modals/SettingsModal';
import type { CoachSessionCredentials } from './lib/coachConfiguration';
import { buildCoachContext } from './lib/coachContext';
import { IntelligenceDrawer } from './components/analysis/IntelligenceDrawer';
import { GarminSyncModal } from './components/modals/GarminSyncModal';
import { QuickLogModal } from './components/modals/QuickLogModal';
import { getGarminSettings, saveGarminSettings } from './services/garmin/garminAuth';
import { syncGarminActivities } from './services/garmin/garminActivities';
import { syncGarminHealth } from './services/garmin/garminHealth';
import { UploadView } from './components/views/UploadView';
import { SectionHeader } from './components/ui/SectionHeader';



import { CyclingDataPoint, WeatherData, StrengthTemplate } from './types';
import { useMetricsWorker } from './hooks/useMetricsWorker';
import { useSharedSettings, PROFILE_DEFAULTS } from './hooks/useSharedSettings';
import { useActivityHistory } from './hooks/useActivityHistory';
import { usePerformanceScope } from './hooks/usePerformanceScope';
import { useDashboardState } from './hooks/useDashboardState';
import { usePageNavigation } from './hooks/usePageNavigation';
import type { AppPage } from './lib/navigation';

import { ActivityPage } from './components/pages/ActivityPage';
import { HistorySidebar } from './components/layout/HistorySidebar';
import type { CatalogueFilter } from './lib/catalogueFilter';
import { ChevronsRight } from 'lucide-react';
import { ActivityHistoryPage } from './components/pages/ActivityHistoryPage';
import { AthletePage } from './components/pages/AthletePage';
import { useDataSmoothing } from './hooks/useDataSmoothing';
import { useExportActions } from './hooks/useExportActions';
import { useFileUploader } from './hooks/useFileUploader';
import { calculationSettings, profileInputsMatch, profileSemanticKey } from './lib/athleteCalculationProfile';

import { ExportProgress } from './components/ui/ExportProgress';

import { 
  calculateLapSummary, 
  getZonesFromDefinitions, 
} from './services/metrics';


// Fix for Leaflet icons in React
let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

export default function App() {
  const workers = useMetricsWorker();
  const settings = useSharedSettings();
  const [coachCredentials, setCoachCredentials] = useState<CoachSessionCredentials>({});
  const [showCoach, setShowCoach] = useState(false);
  
  const {
    history,
    data, setData,
    summary, setSummary,
    estimatedCp, setEstimatedCp,
    cpWPrime, setCpWPrime,
    originalFile, setOriginalFile,
    currentActivityId, setCurrentActivityId,
    staleProfileActivityIds, loadAnalyticsBlocked, profileRefreshIssue,
    pmcFocus, setPmcFocus,
    currentPMC,
    trainingLoadRange, setTrainingLoadRange,
    volumeTrendsRange, setVolumeTrendsRange,
    allTimeBestCurve,
    rolling90DayBestCurve,
    addToHistory,
    addBatchToHistory,
    addManualActivity,
    flushHistoryBuffer,
    loadFromHistory, cancelPendingLoad,
    recalculateAffectedActivities, recoveryActivityIds, profileBatchProgress, isRecalculatingProfiles,
    removeFromHistory: baseRemoveFromHistory,
    removeMultipleFromHistory: baseRemoveMultipleFromHistory,
    updateActivityName: baseUpdateActivityName,
    updateActivityBike,
    updateActivitySummary
  } = useActivityHistory({ workers, settings });
  const performance = usePerformanceScope(history, settings.athleteProfile.fallbackTimeZone, staleProfileActivityIds, trainingLoadRange, volumeTrendsRange, workers.calculatePMC);
  const trainingLoadData = performance.load;

  const {
    cp,
    manualCP,
    manualWPrime,
    userWeight,
    weightUnit,
    maxHR,
    theme, setTheme,
    smoothingWindow, metricSmoothingWindow, setMetricSmoothingWindow,
    cpMode,
    powerZoneDefinitions,
    hrZoneDefinitions,
    pmcIncludedSports, setPmcIncludedSports,
    multisportThresholds,
    strengthTemplates, setStrengthTemplates
  } = settings;

  const selectedCatalogueIdentity = history.find(h => h.id === currentActivityId)?.profileInputIdentity;
  const activityProfileCurrent = !!summary && profileInputsMatch(summary.profileSnapshot, settings.resolveActivityProfile(summary.profileStartEvidence)) &&
    (!selectedCatalogueIdentity || (!!summary.profileSnapshot && profileSemanticKey(summary.profileSnapshot) === selectedCatalogueIdentity));
  const activitySettings = calculationSettings(
    activityProfileCurrent && summary?.profileSnapshot ? summary.profileSnapshot : settings.referenceSnapshot,
    PROFILE_DEFAULTS, weightUnit
  );
  const dashboardState = useDashboardState();
  const {
    isOverviewExpanded, setIsOverviewExpanded,
    isStrengthExpanded, setIsStrengthExpanded,
    isSwimExpanded, setIsSwimExpanded,
    isChartExpanded, setIsChartExpanded,
    isMapExpanded, setIsMapExpanded,
    isDetailsExpanded, setIsDetailsExpanded,
    isLapsExpanded, setIsLapsExpanded,
    isWPrimeExpanded, setIsWPrimeExpanded,
    isPowerCurveExpanded, setIsPowerCurveExpanded,
    isZonesExpanded, setIsZonesExpanded,
    isPmcExpanded, setIsPmcExpanded,
    isTrainingLoadExpanded, setIsTrainingLoadExpanded,
    isVolumeTrendsExpanded, setIsVolumeTrendsExpanded,
    isCyclingDynamicsExpanded, setIsCyclingDynamicsExpanded,
    isCyclingDynamicsChartsExpanded, setIsCyclingDynamicsChartsExpanded,
    isAthletePhysiologyExpanded, setIsAthletePhysiologyExpanded,
    isAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded,
    isHistoryPowerCurveExpanded, setIsHistoryPowerCurveExpanded
  } = dashboardState;

  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [activeMetrics, setActiveMetrics] = useState<string[]>(['power', 'wPrimeBalance']);
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<string[]>([]);
  const [historySortOrder, setHistorySortOrder] = useState<'newest' | 'oldest'>('newest');
  const [showSettings, setShowSettings] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'general' | 'zones' | 'equipment' | 'garmin' | 'intelligence' | 'maintenance'>('general');
  const [showGarminSyncModal, setShowGarminSyncModal] = useState(false);
  const [showQuickLogModal, setShowQuickLogModal] = useState(false);
  const [isGarminSyncing, setIsGarminSyncing] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [mapProvider, setMapProvider] = useState<'osm' | 'google'>('osm');
  const [activePoint, setActivePoint] = useState<number | null>(null);
  const [isPointLocked, setIsPointLocked] = useState(false);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [isWeatherLoading, setIsWeatherLoading] = useState(false);
  const [lapMode, setLapMode] = useState<'file' | '1km' | '5km' | '10km' | '1min' | '5min' | '10min'>('file');
  const [showUploadView, setShowUploadView] = useState(false);
  const { navigation, navigate } = usePageNavigation();
  const { page } = navigation;
  const [historySearch, setHistorySearch] = useState('');
  const [volumeMetric, setVolumeMetric] = useState<'distance' | 'duration' | 'elevation'>('distance');
  const [historySport, setHistorySport] = useState<CatalogueFilter>('all');
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);
  const [pendingScroll, setPendingScroll] = useState<'overview' | 'curve' | 'pmc' | null>(null);
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const historyCurveSectionRef = useRef<HTMLDivElement>(null);
  const historyCurveRef = useRef<HTMLDivElement>(null);
  const pmcSectionRef = useRef<HTMLDivElement>(null);
  const selectionRequestRef = useRef(0);
  const pausedForSelectionRef = useRef(false);
  const [mapType, setMapType] = useState<'roadmap' | 'satellite' | 'terrain' | 'hybrid'>('roadmap');
  const [showTraffic, setShowTraffic] = useState(false);
  const [showBicycling, setShowBicycling] = useState(false);
  const [showTransit, setShowTransit] = useState(false);
  const [isMapMaximized, setIsMapMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [garminAutoSyncToast, setGarminAutoSyncToast] = useState<{
    status: 'syncing' | 'success' | 'error';
    message: string;
  } | null>(null);

  const mmpCurveRef = useRef<HTMLDivElement>(null);
  const overviewRef = useRef<HTMLDivElement>(null);
  const googleMapRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const lastActivePointUpdate = useRef<number>(0);
  const dragCounterRef = useRef<number>(0);

  // Custom Hooks for logic
  const smoothedData = useDataSmoothing(data, smoothingWindow);
  const metricSmoothedData = useDataSmoothing(data, metricSmoothingWindow);
  
  const { 
    exportStatus, 
    exportOriginal, 
    exportGPX, 
    exportFullCSV 
  } = useExportActions(summary, data, currentActivityId, originalFile, setOriginalFile);

  const onForegroundActivityActivated = useCallback(() => {
    cancelPendingLoad();
    selectionRequestRef.current++;
    pausedForSelectionRef.current = false;
    setIsLoadingActivity(false);
    setSelectionError(null);
    setActivePoint(null);
    setIsPointLocked(false);
    setShowUploadView(false);
    navigate('activity');
    setPendingScroll('overview');
  }, [cancelPendingLoad, navigate]);

  const {
    handleFileUpload,
    uploadQueue,
    setUploadQueue,
    isProcessingBatch,
    isBatchPaused,
    pauseBatch,
    resumeBatch,
    togglePauseResume,
    setUserLockedView
  } = useFileUploader(
    settings, setSummary, setData, setCpWPrime, setEstimatedCp,
    setCurrentActivityId, setOriginalFile, setIsEditingName, setEditedName,
    setShowUploadView, addToHistory, workers.calculatePowerCurve,
    workers.estimateCPWPrime, workers.calculateWPrimeBalance,
    addBatchToHistory,
    {
      batchCalculatePowerCurve: workers.batchCalculatePowerCurve,
      batchEstimateCPWPrime: workers.batchEstimateCPWPrime,
      batchCalculateWPrimeBalance: workers.batchCalculateWPrimeBalance
    },
    flushHistoryBuffer,
    loadFromHistory,
    onForegroundActivityActivated
  );

  const totalQueueCount = uploadQueue.length;
  const completedQueueCount = uploadQueue.filter(q => q.status === 'completed').length;
  const errorQueueCount = uploadQueue.filter(q => q.status === 'error').length;
  const isQueueActive = isProcessingBatch || uploadQueue.some(q => q.status === 'processing' || q.status === 'pending');

  // Global window drag-and-drop listener: prevents browser navigate-away crash and enables window-wide drop
  useEffect(() => {
    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragEnter = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        dragCounterRef.current++;
        setIsDragging(true);
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current--;
      if (dragCounterRef.current <= 0) {
        dragCounterRef.current = 0;
        setIsDragging(false);
      }
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragging(false);

      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const valid = Array.from(e.dataTransfer.files).some(f => {
          const n = f.name.toLowerCase();
          return n.endsWith('.fit') || n.endsWith('.csv') || n.endsWith('.zip');
        });
        if (valid) {
          setShowUploadView(true);
          handleFileUpload(e.dataTransfer.files);
        }
      }
    };

    window.addEventListener('dragover', handleDragOver, false);
    window.addEventListener('dragenter', handleDragEnter, false);
    window.addEventListener('dragleave', handleDragLeave, false);
    window.addEventListener('drop', handleDrop, false);

    return () => {
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [handleFileUpload, setShowUploadView]);

  // Native Tauri v2 Window Drop Listener (app-wide)
  useEffect(() => {
    let isMounted = true;
    let unlistenFn: (() => void) | undefined;

    const setupTauriDropListener = async () => {
      if (typeof window !== 'undefined' && (window as any).__TAURI_INTERNALS__) {
        try {
          const { getCurrentWebview } = await import('@tauri-apps/api/webview');
          const { readFile } = await import('@tauri-apps/plugin-fs');

          const unlisten = await getCurrentWebview().onDragDropEvent(async (event) => {
            if (event.payload.type === 'enter' || event.payload.type === 'over') {
              setIsDragging(true);
            } else if (event.payload.type === 'leave') {
              setIsDragging(false);
            } else if (event.payload.type === 'drop') {
              setIsDragging(false);
              const paths = event.payload.paths;
              if (!paths || paths.length === 0) return;

              const droppedFiles: File[] = [];
              for (const filePath of paths) {
                const fileName = filePath.split(/[/\\]/).pop() || 'activity.fit';
                const lowerName = fileName.toLowerCase();
                if (!lowerName.endsWith('.fit') && !lowerName.endsWith('.csv') && !lowerName.endsWith('.zip')) continue;

                try {
                  const bytes = await readFile(filePath);
                  const mime = lowerName.endsWith('.csv') ? 'text/csv' : lowerName.endsWith('.zip') ? 'application/zip' : 'application/octet-stream';
                  droppedFiles.push(new File([bytes], fileName, { type: mime }));
                } catch (readErr) {
                  console.error('Failed to read dropped file in Tauri:', filePath, readErr);
                }
              }

              if (droppedFiles.length > 0) {
                setShowUploadView(true);
                handleFileUpload(droppedFiles);
              }
            }
          });

          if (!isMounted) {
            unlisten();
          } else {
            unlistenFn = unlisten;
          }
        } catch (err) {
          console.warn('Tauri native drag-drop listener initialization skipped:', err);
        }
      }
    };

    setupTauriDropListener();

    return () => {
      isMounted = false;
      if (unlistenFn) unlistenFn();
    };
  }, [handleFileUpload, setShowUploadView]);

  // Profile-dependent derivatives are refreshed by the history transaction, not by a current-settings effect.

  // Auto-sync Garmin Connect on application startup if configured in Settings
  const autoSyncInitiatedRef = useRef(false);
  useEffect(() => {
    if (autoSyncInitiatedRef.current) return;
    autoSyncInitiatedRef.current = true;

    const runAutoSyncOnLaunch = async () => {
      try {
        const garminSettings = getGarminSettings();
        if (!garminSettings.autoSyncOnLaunch || !garminSettings.apiKey) {
          return;
        }

        setIsGarminSyncing(true);
        setGarminAutoSyncToast({
          status: 'syncing',
          message: 'Connecting to Garmin Connect for new activities & health...'
        });

        let activitiesImported = 0;
        // 1. Sync Activities
        if (garminSettings.syncActivities !== false) {
          const actResult = await syncGarminActivities({
            limit: garminSettings.activityLimit || 20,
            existingHistory: history,
            onFilesReady: async (files) => {
              activitiesImported = files.length;
              await handleFileUpload(files, false);
            }
          });
          if (actResult.activitiesSynced) {
            activitiesImported = actResult.activitiesSynced;
          }
        }

        // 2. Sync Health (Sleep & HRV)
        let healthSynced = 0;
        const shouldSyncSleep = garminSettings.syncSleep !== false;
        const shouldSyncHrv = garminSettings.syncHrv !== false;

        if (shouldSyncSleep || shouldSyncHrv) {
          const healthRes = await syncGarminHealth({
            daysBack: garminSettings.healthDaysBack || 14,
            existingSleep: settings.sleepHistory,
            existingHrv: settings.hrvHistory,
            syncSleep: shouldSyncSleep,
            syncHrv: shouldSyncHrv
          });
          settings.setSleepHistory(healthRes.mergedSleep);
          settings.setHrvHistory(healthRes.mergedHrv);
          healthSynced = Math.max(healthRes.sleepRecordsSynced, healthRes.hrvRecordsSynced);
        }

        saveGarminSettings({
          ...garminSettings,
          lastSyncTimestamp: Date.now()
        });

        const summaryMsg = activitiesImported > 0 || healthSynced > 0
          ? `${activitiesImported > 0 ? `${activitiesImported} ride${activitiesImported > 1 ? 's' : ''}` : ''}${activitiesImported > 0 && healthSynced > 0 ? ' & ' : ''}${healthSynced > 0 ? `${healthSynced} health records` : ''} imported.`
          : 'All activities and wellness records are up to date.';

        setGarminAutoSyncToast({
          status: 'success',
          message: summaryMsg
        });

        setTimeout(() => {
          setGarminAutoSyncToast(null);
        }, 5000);
      } catch (err: any) {
        console.warn('[Garmin] Auto-sync on startup encountered an issue:', err);
        setGarminAutoSyncToast({
          status: 'error',
          message: err?.message || 'Garmin auto-sync could not connect.'
        });
        setTimeout(() => {
          setGarminAutoSyncToast(null);
        }, 5000);
      } finally {
        setIsGarminSyncing(false);
      }
    };

    // Polite startup delay: allow local IndexedDB storage and React DOM hydration to settle
    const timer = setTimeout(() => {
      runAutoSyncOnLaunch();
    }, 1500);

    return () => clearTimeout(timer);
  }, [history, handleFileUpload, settings]);

  // Handlers
  const handleCompare = () => {
    setIsHistoryPowerCurveExpanded(true);
    navigate('activity-history');
    setPendingScroll('curve');
  };

  const handleActivityHistoryClick = () => {
    dashboardState.setIsHistoryExpanded(true);
    navigate('activity');
  };

  const handleLoadFromHistory = useCallback(async (id: string): Promise<boolean> => {
    if (isRecalculatingProfiles) return false;
    const request = ++selectionRequestRef.current;
    const pauseForLoad = isProcessingBatch && !isBatchPaused;
    if (pauseForLoad) {
      pauseBatch(0);
      pausedForSelectionRef.current = true;
    }
    setUserLockedView(true);
    setIsLoadingActivity(true);
    setSelectionError(null);
    let succeeded = false;
    try {
      const loaded = await loadFromHistory(id);
      if (request !== selectionRequestRef.current) return false;
      if (!loaded) {
        setSelectionError('The selected activity could not be loaded. The previous activity has been retained.');
        return false;
      }
      succeeded = true;
      onForegroundActivityActivated();
      return true;
    } catch {
      if (request === selectionRequestRef.current) {
        setSelectionError('The selected activity could not be loaded. The previous activity has been retained.');
      }
      return false;
    } finally {
      if (request === selectionRequestRef.current) {
        setIsLoadingActivity(false);
        if (!succeeded && pausedForSelectionRef.current) {
          pausedForSelectionRef.current = false;
          resumeBatch();
        }
      }
    }
  }, [isRecalculatingProfiles, loadFromHistory, isProcessingBatch, isBatchPaused, pauseBatch, resumeBatch, setUserLockedView, onForegroundActivityActivated]);

  const throttledSetActivePoint = useCallback((index: number | null) => {
    const now = Date.now();
    if (now - lastActivePointUpdate.current > 32 || index === null) {
      setActivePoint(index);
      lastActivePointUpdate.current = now;
    }
  }, []);

  const clearRemovedSelection = (ids: string[]) => {
    setSelectedHistoryIds(prev => prev.filter(id => !ids.includes(id)));
    if (!currentActivityId || !ids.includes(currentActivityId)) return;
    cancelPendingLoad();
    setCurrentActivityId(null);
    setSummary(null);
    setData([]);
    setOriginalFile(null);
    setEstimatedCp(null);
    setCpWPrime(null);
    setActivePoint(null);
    setIsPointLocked(false);
    setIsEditingName(false);
  };

  const removeFromHistory = async (id: string) => {
    if (isLoadingActivity || isQueueActive || isRecalculatingProfiles) {
      window.alert('Finish activity loading, import or recalculation before removing activities.');
      return;
    }
    if (!window.confirm('Delete this recorded activity?')) return;
    await baseRemoveFromHistory(id);
    clearRemovedSelection([id]);
  };

  const removeMultipleFromHistory = async (ids: string[]) => {
    if (!ids.length) return;
    if (isLoadingActivity || isQueueActive || isRecalculatingProfiles) {
      window.alert('Finish activity loading, import or recalculation before removing activities.');
      return;
    }
    if (!window.confirm('Delete ' + ids.length + ' recorded activities?')) return;
    await baseRemoveMultipleFromHistory(ids);
    clearRemovedSelection(ids);
  };

  const updateActivityName = (id: string, newName: string) => {
    baseUpdateActivityName(id, newName);
  };

  // Track whether the app entered native OS fullscreen as a result of clicking map fullscreen
  const didEnterNativeFullscreenForMap = useRef<boolean>(false);

  // Hybrid Fullscreen handler supporting both standard web and Tauri native OS windows
  const toggleFullScreen = async () => {
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

    if (isTauri) {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const appWindow = getCurrentWindow();
        const currentlyFull = await appWindow.isFullscreen();

        if (isFullscreen) {
          // Exiting fullscreen map mode
          setIsFullscreen(false);
          setIsMapMaximized(false);
          // If we elevated to native fullscreen specifically for the map, restore window back
          if (didEnterNativeFullscreenForMap.current) {
            await appWindow.setFullscreen(false);
            didEnterNativeFullscreenForMap.current = false;
          }
        } else {
          // Entering fullscreen map mode
          // 1. If window is not native full screen, elevate it so map fills physical display
          if (!currentlyFull) {
            didEnterNativeFullscreenForMap.current = true;
            await appWindow.setFullscreen(true);
          } else {
            // Window was already full screen by the user, keep it full screen!
            didEnterNativeFullscreenForMap.current = false;
          }
          // 2. Expand the map to fill the entire screen
          setIsFullscreen(true);
          setIsMapMaximized(true);
        }
        return;
      } catch (err) {
        console.warn('Tauri window setFullscreen failed, falling back to browser API:', err);
      }
    }

    // Standard web browser fallback
    if (isFullscreen) {
      setIsFullscreen(false);
      setIsMapMaximized(false);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(err => console.error(err));
      }
    } else {
      setIsFullscreen(true);
      setIsMapMaximized(true);
      if (mapContainerRef.current && !document.fullscreenElement) {
        mapContainerRef.current.requestFullscreen().catch(err => {
          console.warn('Browser requestFullscreen error (using fixed overlay fallback):', err);
        });
      }
    }
  };

  // Sync DOM fullscreen and keyboard escape events
  React.useEffect(() => {
    const handleFullscreenChange = () => {
      const isDocFull = !!document.fullscreenElement;
      if (!isDocFull && isFullscreen) {
        // Exited browser fullscreen via browser controls
        setIsFullscreen(false);
        setIsMapMaximized(false);
      }
    };

    const handleKeyDown = async (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullscreen) {
          const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
          if (isTauri) {
            try {
              const { getCurrentWindow } = await import('@tauri-apps/api/window');
              const appWindow = getCurrentWindow();
              if (didEnterNativeFullscreenForMap.current) {
                await appWindow.setFullscreen(false);
                didEnterNativeFullscreenForMap.current = false;
              }
            } catch (err) {
              console.error('Error handling Tauri Escape:', err);
            }
          } else if (document.fullscreenElement) {
            document.exitFullscreen().catch(err => console.error(err));
          }
          setIsFullscreen(false);
          setIsMapMaximized(false);
        }
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  // Weather service integration
  const fetchWeather = useCallback(async (lat: number, lon: number) => {
    const apiKey = settings.aiSettings.openWeatherMapApiKey || import.meta.env.VITE_OPENWEATHERMAP_API_KEY;
    if (!apiKey) return;
    setIsWeatherLoading(true);
    try {
      const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`);
      const weatherData = await response.json();
      if (weatherData.main) {
        setWeather({
          temp: weatherData.main.temp,
          description: weatherData.weather[0].description,
          icon: weatherData.weather[0].icon,
          windSpeed: weatherData.wind.speed,
          humidity: weatherData.main.humidity,
          locationName: weatherData.name
        });
      }
    } catch (e) { console.error(e); } finally { setIsWeatherLoading(false); }
  }, [settings.aiSettings.openWeatherMapApiKey]);

  // Weather service integration - fetch once for activity start coordinate on activity load
  React.useEffect(() => {
    if (data.length > 0) {
      const startPoint = data.find(p => p.latitude != null && p.longitude != null);
      if (startPoint?.latitude && startPoint?.longitude) {
        fetchWeather(startPoint.latitude, startPoint.longitude);
      }
    } else {
      setWeather(null);
    }
  }, [currentActivityId, data.length > 0, fetchWeather]);

  // Navigate to the retained PMC action after the History page has mounted.
  useEffect(() => {
    if (navigation.openPmc) {
      setIsPmcExpanded(true);
      setPendingScroll('pmc');
    }
  }, [navigation, setIsPmcExpanded]);

  useEffect(() => {
    // A deliberate page change (including Back/Forward) supersedes pending selection.
    if (isLoadingActivity) {
      cancelPendingLoad();
      selectionRequestRef.current++;
      setIsLoadingActivity(false);
      if (pausedForSelectionRef.current) {
        pausedForSelectionRef.current = false;
        resumeBatch();
      }
    }
    pageHeadingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [page]);

  useEffect(() => {
    const target = pendingScroll === 'overview' && page === 'activity' ? overviewRef.current
      : pendingScroll === 'curve' && page === 'activity-history' ? historyCurveSectionRef.current
      : pendingScroll === 'pmc' && page === 'activity-history' ? pmcSectionRef.current
      : null;
    if (target) {
      target.scrollIntoView({ block: 'start', behavior: 'smooth' });
      setPendingScroll(null);
    }
  }, [page, pendingScroll, summary]);

  useEffect(() => {
    if (page !== 'activity' && isFullscreen) void toggleFullScreen();
    else if (page !== 'activity' && isMapMaximized) setIsMapMaximized(false);
  }, [page, isFullscreen, isMapMaximized]);

  // Calculations: detect which telemetry channels actually exist in the active file's points
  const activeSport = summary?.sportCategory || 'cycling';
  const isCyclingActivity = activeSport === 'cycling';
  const hasPowerTelemetry = React.useMemo(
    () => data.some(p => typeof p.power === 'number' && Number.isFinite(p.power) && p.power > 0),
    [data]
  );
  const hasWPrimeTelemetry = React.useMemo(
    () =>
      hasPowerTelemetry &&
      (isCyclingActivity || data.some(p => typeof p.wPrimeBalance === 'number' && Number.isFinite(p.wPrimeBalance))),
    [data, hasPowerTelemetry, isCyclingActivity]
  );
  const hasSpeedTelemetry = React.useMemo(
    () => data.some(p => typeof p.speed === 'number' && Number.isFinite(p.speed) && p.speed > 0),
    [data]
  );
  const hasPaceTelemetry = React.useMemo(
    () =>
      !isCyclingActivity &&
      activeSport !== 'strength' &&
      data.some(
        p =>
          (typeof p.pace === 'number' && Number.isFinite(p.pace) && p.pace > 0) ||
          (typeof p.speed === 'number' && Number.isFinite(p.speed) && p.speed > 0)
      ),
    [data, isCyclingActivity, activeSport]
  );
  const hasHeartRateTelemetry = React.useMemo(
    () => data.some(p => typeof p.heartRate === 'number' && Number.isFinite(p.heartRate) && p.heartRate > 0),
    [data]
  );
  const hasCadenceTelemetry = React.useMemo(
    () => data.some(p => typeof p.cadence === 'number' && Number.isFinite(p.cadence) && p.cadence > 0),
    [data]
  );
  const hasAltitudeTelemetry = React.useMemo(
    () => data.some(p => typeof p.altitude === 'number' && Number.isFinite(p.altitude)),
    [data]
  );
  const hasSlopeTelemetry = React.useMemo(
    () =>
      data.some(p => typeof p.slope === 'number' && Number.isFinite(p.slope) && p.slope !== 0) ||
      (hasAltitudeTelemetry && (hasSpeedTelemetry || data.some(p => typeof p.distance === 'number' && p.distance > 0))),
    [data, hasAltitudeTelemetry, hasSpeedTelemetry]
  );

  const metricsConfig = React.useMemo(() => {
    const cfg: Record<string, { label: string; color: string; unit: string }> = {};
    if (hasPowerTelemetry) {
      cfg.power = { label: 'POWER', color: METRIC_COLORS.power.hex, unit: 'W' };
      if (hasWPrimeTelemetry) {
        cfg.wPrimeBalance = { label: "W' BALANCE", color: METRIC_COLORS.wPrimeBalance.hex, unit: 'J' };
      }
    }
    if (hasPaceTelemetry) {
      cfg.pace = { label: 'PACE', color: METRIC_COLORS.pace.hex, unit: 'MIN/KM' };
    }
    if (hasHeartRateTelemetry) {
      cfg.heartRate = { label: 'HEART RATE', color: METRIC_COLORS.heartRate.hex, unit: 'BPM' };
    }
    if (hasCadenceTelemetry) {
      cfg.cadence = {
        label: isCyclingActivity ? 'CADENCE' : activeSport === 'swimming' ? 'STROKE RATE' : 'CADENCE',
        color: METRIC_COLORS.cadence.hex,
        unit: isCyclingActivity ? 'RPM' : 'SPM'
      };
    }
    if (hasSpeedTelemetry && activeSport !== 'strength') {
      cfg.speed = { label: 'SPEED', color: METRIC_COLORS.speed.hex, unit: 'KM/H' };
    }
    if (hasAltitudeTelemetry) {
      cfg.altitude = { label: 'ALTITUDE', color: METRIC_COLORS.altitude.hex, unit: 'M' };
    }
    if (hasSlopeTelemetry) {
      cfg.slope = { label: 'SLOPE', color: METRIC_COLORS.slope.hex, unit: '%' };
    }
    return cfg;
  }, [
    activeSport,
    hasAltitudeTelemetry,
    hasCadenceTelemetry,
    hasHeartRateTelemetry,
    hasPaceTelemetry,
    hasPowerTelemetry,
    hasSlopeTelemetry,
    hasSpeedTelemetry,
    hasWPrimeTelemetry,
    isCyclingActivity,
  ]);

  const validActiveMetrics = React.useMemo(() => {
    const availableKeys = Object.keys(metricsConfig);
    if (availableKeys.length === 0) return [];
    const filtered = activeMetrics.filter(k => k in metricsConfig);
    return filtered.length > 0 ? filtered : [availableKeys[0]];
  }, [activeMetrics, metricsConfig]);

  // Auto-select sensible telemetry lanes when switching sports or loading an activity
  useEffect(() => {
    if (!summary) return;
    const availableKeys = Object.keys(metricsConfig);
    if (availableKeys.length === 0) {
      setActiveMetrics([]);
      return;
    }

    const sport = summary.sportCategory || 'cycling';
    let preferred: string[];
    if (sport === 'strength') {
      preferred = ['heartRate'];
    } else if (sport === 'skiing') {
      preferred = ['pace', 'heartRate', 'altitude'];
    } else if (sport === 'running' || sport === 'hiking' || sport === 'swimming') {
      preferred = ['pace', 'heartRate', 'cadence'];
    } else if (sport === 'rowing') {
      preferred = hasPowerTelemetry ? ['power', 'heartRate', 'cadence'] : ['pace', 'heartRate', 'cadence'];
    } else if (hasPowerTelemetry) {
      preferred = ['power', 'wPrimeBalance'];
    } else {
      preferred = ['heartRate', 'speed'];
    }

    const validDefaults = preferred.filter(k => k in metricsConfig);
    setActiveMetrics(validDefaults.length > 0 ? validDefaults : availableKeys.slice(0, 2));
  }, [currentActivityId, summary?.sportCategory, hasPowerTelemetry, metricsConfig]);



  const dynamicsMetricsConfig = React.useMemo(() => {
    const base: Record<string, { label: string, color: string, unit: string }> = {};
    const hasDynamics = summary?.cyclingDynamics?.hasDynamics;
    const hasBalance = Boolean((data && data.some(p => typeof p.leftRightBalance === 'number')) || (hasDynamics && typeof summary?.cyclingDynamics?.avgLeftBalance === 'number'));
    const hasPco = Boolean((data && data.some(p => typeof p.leftPco === 'number' || typeof p.rightPco === 'number')) || (hasDynamics && summary?.cyclingDynamics?.hasPco));
    const hasPPStart = Boolean((data && data.some(p => typeof p.leftPowerPhaseStart === 'number' || typeof p.rightPowerPhaseStart === 'number')) || (hasDynamics && summary?.cyclingDynamics?.hasPowerPhase));
    const hasPPEnd = Boolean((data && data.some(p => typeof p.leftPowerPhaseEnd === 'number' || typeof p.rightPowerPhaseEnd === 'number')) || (hasDynamics && summary?.cyclingDynamics?.hasPowerPhase));
    const hasPosition = Boolean((data && data.some(p => p.riderPosition !== undefined)) || (hasDynamics && summary?.cyclingDynamics?.seatedSeconds !== undefined));

    // 1. L/R Balance MUST be FIRST
    if (hasBalance) {
      base.leftRightBalance = { label: 'L/R BALANCE', color: METRIC_COLORS.leftRightBalance.hex, unit: '%' };
    }
    if (hasPco) {
      base.leftPco = { label: 'LEFT PCO', color: METRIC_COLORS.pcoLeft.hex, unit: 'MM' };
      base.rightPco = { label: 'RIGHT PCO', color: METRIC_COLORS.pcoRight.hex, unit: 'MM' };
    }
    if (hasPPStart) {
      base.powerPhaseStart = { label: 'POWER PHASE: START', color: METRIC_COLORS.powerPhaseStart.hex, unit: '°' };
    }
    if (hasPPEnd) {
      base.powerPhaseEnd = { label: 'POWER PHASE: END', color: METRIC_COLORS.powerPhaseEnd.hex, unit: '°' };
    }
    if (hasPosition) {
      base.riderPosition = { label: 'RIDER POSITION', color: METRIC_COLORS.riderPosition.hex, unit: '' };
    }
    if (data && data.some(p => typeof p.leftTorqueEffectiveness === 'number' || typeof p.rightTorqueEffectiveness === 'number')) {
      base.torqueEffectiveness = { label: 'TORQUE EFFECTIVENESS', color: METRIC_COLORS.torqueEffectiveness.hex, unit: '%' };
    }
    if (data && data.some(p => typeof p.leftPedalSmoothness === 'number' || typeof p.rightPedalSmoothness === 'number')) {
      base.pedalSmoothness = { label: 'PEDAL SMOOTHNESS', color: METRIC_COLORS.pedalSmoothness.hex, unit: '%' };
    }

    return base;
  }, [data, summary]);

  const currentLaps = React.useMemo(() => {
    if (!summary || !data || data.length === 0) return [];
    if (lapMode === 'file') return summary.laps || [];
    const laps = [];
    let currentLapPoints: CyclingDataPoint[] = [];
    let lapId = 1;
    if (lapMode.endsWith('km')) {
      const dist = parseInt(lapMode) * 1000;
      let lastDist = data[0].distance || 0;
      data.forEach((p, idx) => {
        currentLapPoints.push(p);
        if ((p.distance || 0) - lastDist >= dist || idx === data.length - 1) {
          laps.push(calculateLapSummary(currentLapPoints, lapId++));
          currentLapPoints = [];
          lastDist = p.distance || 0;
        }
      });
    } else if (lapMode.endsWith('min')) {
      const time = parseInt(lapMode) * 60;
      const getMs = (p?: CyclingDataPoint) => p?.timestamp instanceof Date && !isNaN(p.timestamp.getTime()) 
        ? p.timestamp.getTime() 
        : new Date(p?.timestamp || 0).getTime() || 0;
      let lastTime = getMs(data[0]);
      data.forEach((p, idx) => {
        currentLapPoints.push(p);
        const pTime = getMs(p);
        if ((pTime - lastTime) / 1000 >= time || idx === data.length - 1) {
          laps.push(calculateLapSummary(currentLapPoints, lapId++));
          currentLapPoints = [];
          lastTime = pTime;
        }
      });
    }
    return laps;
  }, [summary, data, lapMode]);

  const trainingLoadStats = React.useMemo(() => {
    if (trainingLoadData.length === 0) return { totalBikeScore: 0, avgBikeScore: 0, totalWork: 0, totalDuration: 0 };
    return {
      totalBikeScore: trainingLoadData.reduce((s, d) => s + (d.bikeScore || 0), 0),
      avgBikeScore: trainingLoadData.reduce((s, d) => s + (d.bikeScore || 0), 0) / trainingLoadData.length,
      totalWork: trainingLoadData.reduce((s, d) => s + (d.work || 0), 0),
      totalDuration: trainingLoadData.reduce((s, d) => s + (d.duration || 0), 0)
    };
  }, [trainingLoadData]);

  const sortedHistory = React.useMemo(() => {
    return [...history].sort((a, b) => {
      const da = new Date(a.date).getTime();
      const db = new Date(b.date).getTime();
      return historySortOrder === 'newest' ? db - da : da - db;
    });
  }, [history, historySortOrder]);

  const getComparisonCurves = useCallback(() => {
    return performance.population.scoped.map(row => row.activity)
      .filter(h => selectedHistoryIds.includes(h.id) && !staleProfileActivityIds.has(h.id))
      .map(h => ({ id: h.id, name: h.name, curve: h.powerCurve || h.fullSummary?.powerCurve || [] }))
      .filter(h => h.curve.length > 0);
  }, [performance.population, selectedHistoryIds, staleProfileActivityIds]);

  const gpsPoints = React.useMemo(() => data.filter(p => p.latitude && p.longitude).map(p => [p.latitude!, p.longitude!] as [number, number]), [data]);

  const showMetrics = data.length > 2 && Object.keys(metricsConfig).length > 0;
  const showDynamics = Boolean(isCyclingActivity && summary?.cyclingDynamics?.hasDynamics);
  const showMap = gpsPoints.length > 0;
  const showPower = Boolean(summary && (isCyclingActivity || (summary.avgPower || 0) > 0));
  const showLaps = currentLaps.length > 0 && summary?.sportCategory !== 'strength';
  const hasHistoryCurves = performance.bestCurve.length > 0 || getComparisonCurves().length > 0;
  type PanelControl = [boolean, (expanded: boolean) => void];
  const panels: PanelControl[] = page === 'athlete' ? [
    [isAthletePhysiologyExpanded, setIsAthletePhysiologyExpanded],
    [isAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded],
  ] : page === 'activity' ? [
    [dashboardState.isHistoryExpanded, dashboardState.setIsHistoryExpanded],
    ...(summary && activityProfileCurrent ? [
    [isOverviewExpanded, setIsOverviewExpanded],
    ...(summary.sportCategory === 'strength' ? [[isStrengthExpanded, setIsStrengthExpanded] as PanelControl] : []),
    ...(summary.sportCategory === 'swimming' && summary.swimSummary ? [[isSwimExpanded, setIsSwimExpanded] as PanelControl] : []),
    ...(showMetrics ? [[isChartExpanded, setIsChartExpanded] as PanelControl] : []),
    ...(showDynamics ? [[isCyclingDynamicsChartsExpanded, setIsCyclingDynamicsChartsExpanded] as PanelControl, [isCyclingDynamicsExpanded, setIsCyclingDynamicsExpanded] as PanelControl] : []),
    ...(showMap ? [[isMapExpanded, setIsMapExpanded] as PanelControl] : []),
    [isDetailsExpanded, setIsDetailsExpanded],
    ...(showPower ? [[isPowerCurveExpanded, setIsPowerCurveExpanded] as PanelControl] : []),
    [isZonesExpanded, setIsZonesExpanded],
    ...(showLaps ? [[isLapsExpanded, setIsLapsExpanded] as PanelControl] : []),
  ] : []) as PanelControl[],
  ] : [
    ...(hasHistoryCurves ? [[isHistoryPowerCurveExpanded, setIsHistoryPowerCurveExpanded] as PanelControl] : []),
    ...(history.length ? [[isPmcExpanded, setIsPmcExpanded] as PanelControl, [isTrainingLoadExpanded, setIsTrainingLoadExpanded] as PanelControl, [isVolumeTrendsExpanded, setIsVolumeTrendsExpanded] as PanelControl] : []),
  ];
  const areAllPanelsCollapsed = panels.every(([expanded]) => !expanded);
  const toggleAllPanels = (expand: boolean) => panels.forEach(([, setExpanded]) => setExpanded(expand));
  const openSettings = (tab: 'general' | 'zones' | 'equipment' | 'garmin' | 'intelligence' | 'maintenance' = 'general') => {
    setShowCoach(false);
    setSettingsInitialTab(tab);
    setShowSettings(true);
  };
  const selectPage = (target: AppPage) => {
    setPendingScroll(null);
    navigate(target);
  };

  return (
    <div className={cn("min-h-screen transition-colors duration-300", theme === 'dark' ? "dark bg-[#0a0a0a] text-white" : "bg-[#f8f9fa] text-[#1a1a1a]")}>
      {/* Classic Faded Orange Drop Indicator */}
      <AnimatePresence>
        {isDragging && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-3 sm:inset-5 z-[100] pointer-events-none border-2 border-dashed border-orange-500/80 bg-orange-500/5 rounded-3xl flex items-center justify-center shadow-[0_0_50px_rgba(249,115,22,0.15)]"
          >
            <div className="bg-app-card/90 backdrop-blur-md border border-orange-500/30 px-6 py-4 rounded-2xl flex items-center gap-3 shadow-xl shadow-orange-500/10">
              <div className="w-9 h-9 rounded-full bg-orange-500 flex items-center justify-center text-black shadow-md shadow-orange-500/30">
                <Upload className="w-5 h-5 text-black" />
              </div>
              <div>
                <p className="text-sm font-bold text-app-text tracking-tight">Drop files to import</p>
                <p className="text-[10px] font-bold uppercase tracking-widest text-orange-400">Garmin .FIT &amp; .CSV • Batch processing</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Header 
        estimatedCp={estimatedCp}
        cp={cp}
        autoUpdateCP={settings.autoUpdateCP}
        showUploadView={showUploadView}
        setShowUploadView={setShowUploadView}
        theme={theme}
        setTheme={setTheme}
        setShowAboutModal={setShowAboutModal}
        areAllPanelsCollapsed={areAllPanelsCollapsed}
        toggleAllPanels={toggleAllPanels}
        setShowSettings={show => show ? openSettings() : setShowSettings(false)}
        page={page}
        onNavigate={selectPage}
        canTogglePanels={panels.length > 0}
        onCoachClick={() => setShowCoach(true)}
        onSyncGarminClick={() => setShowGarminSyncModal(true)}
        onQuickLogClick={() => setShowQuickLogModal(true)}
        isGarminSyncing={isGarminSyncing}
      />

      <main className={cn("mx-auto px-4 sm:px-6 py-8", page === 'athlete' ? 'max-w-7xl' : 'max-w-[1800px]')}>
        <UploadView 
          showUploadView={showUploadView}
          setShowUploadView={setShowUploadView}
          isDragging={isDragging}
          setIsDragging={setIsDragging}
          handleFileUpload={handleFileUpload}
          uploadQueue={uploadQueue}
          setUploadQueue={setUploadQueue}
          setSummary={setSummary}
          setData={setData}
          setIsEditingName={setIsEditingName}
          setEditedName={setEditedName}
          setOriginalFile={setOriginalFile}
          setCurrentActivityId={setCurrentActivityId}
          setCpWPrime={setCpWPrime}
          setEstimatedCp={setEstimatedCp}
          setActivePoint={setActivePoint}
          setIsPointLocked={setIsPointLocked}
          selectionError={selectionError}
          isLoadingActivity={isLoadingActivity}
          loadFromHistory={handleLoadFromHistory}
          onActivityActivated={onForegroundActivityActivated}
          onUserSelectRide={() => {
            setUserLockedView(true);
            if (isProcessingBatch) pauseBatch(0);
          }}
          togglePauseResume={togglePauseResume}
          isBatchPaused={isBatchPaused}
          isProcessingBatch={isProcessingBatch}
          onOpenGarminSync={() => { setShowUploadView(false); setShowGarminSyncModal(true); }}
          onOpenQuickLog={() => { setShowUploadView(false); setShowQuickLogModal(true); }}
        />

        <h2 ref={pageHeadingRef} tabIndex={-1} className="text-xl sm:text-2xl font-bold tracking-tight mb-6 outline-none">
          {page === 'athlete' ? 'Athlete' : page === 'activity' ? 'Activity' : 'Performance'}
        </h2>
        {selectionError && <p role="alert" className="mb-4 text-sm text-red-500">{selectionError}</p>}
        {isLoadingActivity && <p role="status" className="mb-4 text-sm text-app-muted">Loading activity…</p>}
        {page === 'athlete' && (
          <AthletePage
            profile={settings.athleteProfile} defaults={PROFILE_DEFAULTS} referenceDate={settings.referenceDate} onSaveProfile={settings.commitAthleteProfile}
            activityDuration={history.reduce((sum, h) => sum + (Number.isFinite(h.duration) ? h.duration : 0), 0)}
            activityDistance={history.reduce((sum, h) => sum + (Number.isFinite(h.distance) ? h.distance! : 0), 0)}
            activityCount={history.length}
            physiology={{ expanded: isAthletePhysiologyExpanded, setExpanded: setIsAthletePhysiologyExpanded }}
            configurationHistory={{ expanded: isAthleteConfigurationHistoryExpanded, setExpanded: setIsAthleteConfigurationHistoryExpanded }}
          />
        )}
        {page === 'activity' && (
          <div className={cn("grid items-start gap-4", dashboardState.isHistoryExpanded ? "grid-cols-[minmax(320px,25%)_minmax(0,1fr)]" : "grid-cols-[48px_minmax(0,1fr)]")}>
            <aside aria-label="Activity catalogue" className="sticky top-36 min-w-0 space-y-2">
              {!dashboardState.isHistoryExpanded && <button type="button" aria-label="Expand Activity Catalogue" aria-expanded={false} onClick={() => dashboardState.setIsHistoryExpanded(true)} className="w-12 h-10 rounded-xl border border-app-border text-orange-500 flex items-center justify-center focus-visible:outline focus-visible:outline-orange-500"><ChevronsRight className="w-5 h-5" /></button>}
              {dashboardState.isHistoryExpanded && <HistorySidebar {...{ recoveryActivityIds, onRefreshAll: () => void recalculateAffectedActivities(), refreshDisabled: isQueueActive || isLoadingActivity || isRecalculatingProfiles, isRefreshing: isRecalculatingProfiles, refreshProgress: profileBatchProgress, staleProfileActivityIds, isHistoryExpanded: dashboardState.isHistoryExpanded, setIsHistoryExpanded: dashboardState.setIsHistoryExpanded, selectedHistoryIds, setSelectedHistoryIds, history, sortedHistory, historySortOrder, setHistorySortOrder, handleCompare, loadFromHistory: handleLoadFromHistory, removeFromHistory, removeMultipleFromHistory, onOpenQuickLog: () => setShowQuickLogModal(true), weightUnit, currentActivityId, searchQuery: historySearch, setSearchQuery: setHistorySearch, sportFilter: historySport, setSportFilter: setHistorySport, isLoading: isLoadingActivity }} />}
            </aside>
            <div className="min-w-0 space-y-4">
          {summary && activityProfileCurrent ? (
            <>
            <div role="status" className="mb-4 text-sm text-app-muted">
              Applied athlete profile: {summary.profileSnapshot?.date.date ?? 'Unknown activity date; undated fallbacks only'}.
              Reference CP: {activitySettings.cp} W ({summary.profileSnapshot?.inputs.cp.provenance}).
              {loadAnalyticsBlocked && ' Historical load analytics are withheld until affected activities are refreshed.'}
            </div>
            <ActivityPage key={currentActivityId ?? 'unsaved'} overviewRef={overviewRef}
              onDelete={currentActivityId && !isLoadingActivity && !isQueueActive && !isRecalculatingProfiles ? () => void removeFromHistory(currentActivityId) : undefined}
              showMetrics={showMetrics} showDynamics={showDynamics} showMap={showMap} showPower={showPower} showLaps={showLaps}
              overview={{ summary, data, currentPMC, history, userWeight: activitySettings.userWeight, weightUnit, equipment: settings.equipment, currentActivityId, updateActivityBike, isExpanded: isOverviewExpanded, onToggle: () => setIsOverviewExpanded(!isOverviewExpanded) }}
              strength={{ isExpanded: isStrengthExpanded, setIsExpanded: setIsStrengthExpanded, summary, weightUnit, currentActivityId, onUpdateSummary: updateActivitySummary }}
              swim={{ isExpanded: isSwimExpanded, setIsExpanded: setIsSwimExpanded, summary }}
              metrics={{ isChartExpanded, setIsChartExpanded, metricsConfig, activeMetrics: validActiveMetrics, setActiveMetrics, smoothingWindow: metricSmoothingWindow, setSmoothingWindow: setMetricSmoothingWindow, smoothedData: metricSmoothedData, rawData: data, summary, activePoint, setActivePoint: throttledSetActivePoint, isPointLocked, setIsPointLocked, estimatedCp: summary.powerModel?.estimated.cp ?? null, cp: activitySettings.cp, manualCP: activitySettings.manualCP, powerZoneDefinitions: activitySettings.powerZoneDefinitions, hrZoneDefinitions: activitySettings.hrZoneDefinitions, maxHR: activitySettings.maxHR, cpMode: activitySettings.cpMode, sportCategory: summary.sportCategory }}
              dynamicsTimeline={{ summary, data, dynamicsMetricsConfig, activePoint, setActivePoint: throttledSetActivePoint, isPointLocked, setIsPointLocked, isExpanded: isCyclingDynamicsChartsExpanded, setIsExpanded: setIsCyclingDynamicsChartsExpanded }}
              dynamics={{ summary, data, activePoint, setActivePoint: throttledSetActivePoint, isExpanded: isCyclingDynamicsExpanded, setIsExpanded: setIsCyclingDynamicsExpanded }}
              map={{ isMapExpanded, setIsMapExpanded, mapContainerRef, isMapMaximized, setIsMapMaximized, isFullscreen, toggleFullScreen, setActivePoint: throttledSetActivePoint, setIsPointLocked, mapProvider, setMapProvider, weather, isWeatherLoading, gpsPoints, activePoint, isPointLocked, mapType, setMapType, theme, data, showTraffic, setShowTraffic, showBicycling, setShowBicycling, showTransit, setShowTransit, googleMapRef, aiSettings: settings.aiSettings }}
              details={{ points: data, localTimeZone: settings.athleteProfile.fallbackTimeZone, equipmentName: settings.equipment.find(bike => bike.id === history.find(h => h.id === currentActivityId)?.bikeId)?.name, isDetailsExpanded, setIsDetailsExpanded, summary, isEditingName, setIsEditingName, editedName, setEditedName, updateActivityName, currentActivityId, estimatedCp: summary.powerModel?.estimated.cp ?? null, userWeight: activitySettings.userWeight, weightUnit, exportOriginal, exportGPX, exportFullCSV }}
              wPrime={{ isWPrimeExpanded, setIsWPrimeExpanded, powerModel: summary.powerModel, smoothedData, activePoint, setActivePoint: throttledSetActivePoint, isPointLocked, setIsPointLocked, cpMode: activitySettings.cpMode, onEditProfile: () => selectPage('athlete') }}
              curve={{ isPowerCurveExpanded, setIsPowerCurveExpanded, setSelectedHistoryIds, summary, allTimeBestCurve, rolling90DayBestCurve, mmpCurveRef, theme, zoneReference: { cp: activitySettings.cp, date: summary.profileSnapshot?.date.date ?? null, definitions: activitySettings.powerZoneDefinitions, label: 'Activity reference CP' }, selectedHistoryIds: [], getComparisonCurves: () => [] }}
              zones={{ isZonesExpanded, setIsZonesExpanded, summary }}
              laps={{ isLapsExpanded, setIsLapsExpanded, currentLaps, lapMode, setLapMode, sportCategory: summary.sportCategory }}
            />
            </>
          ) : summary ? (
            <div className="bg-app-card border border-app-border rounded-3xl p-6">
              <h3 className="font-bold">{summary.name || 'Recorded activity'}</h3>
              <p role="alert" className="mt-2 text-sm">Profile-dependent results are not current. {profileRefreshIssue && profileRefreshIssue.id === currentActivityId ? profileRefreshIssue.message : 'Reopen this activity to refresh its calculations.'}</p>
              <div className="flex flex-wrap gap-3 mt-4">
                {currentActivityId && <button type="button" disabled={isLoadingActivity} className="rounded-full border border-app-border px-4 py-2 font-bold" onClick={() => void handleLoadFromHistory(currentActivityId)}>Refresh calculations</button>}
                {originalFile && <button type="button" className="rounded-full border border-app-border px-4 py-2 font-bold" onClick={() => void exportOriginal()}>Export original</button>}
                <button type="button" className="rounded-full border border-app-border px-4 py-2 font-bold" onClick={() => selectPage('athlete')}>Athlete profile</button>
                <button type="button" className="rounded-full border border-app-border px-4 py-2 font-bold" onClick={handleActivityHistoryClick}>Activity Catalogue</button>
              </div>
            </div>
          ) : (
            <div className="bg-app-card border border-app-border rounded-3xl p-6 sm:p-8">
              <h3 className="font-bold">No activity selected</h3>
              <p className="text-sm text-app-muted mt-2">Select a recorded activity from the Activity Catalogue, or import or log an activity.</p>
              <div className="flex flex-wrap gap-3 mt-4">
                <button type="button" className="rounded-full bg-orange-500 text-black px-4 py-2.5 font-bold" onClick={handleActivityHistoryClick}>Activity Catalogue</button>
                <button type="button" className="rounded-full border border-app-border px-4 py-2.5 font-bold" onClick={() => setShowUploadView(true)}>Upload</button>
                <button type="button" className="rounded-full border border-app-border px-4 py-2.5 font-bold" onClick={() => setShowQuickLogModal(true)}>Quick Log</button>
              </div>
            </div>
          )}
            </div>
          </div>
        )}
        {page === 'activity-history' && (
          <ActivityHistoryPage
              staleProfileCount={recoveryActivityIds.size} loadAnalyticsBlocked={performance.loadBlocked}
              performance={performance}
              onOpenTimezone={() => openSettings('general')}
              onRecalculate={() => void recalculateAffectedActivities()} recalculationProgress={profileBatchProgress}
              isRecalculating={isRecalculatingProfiles} recalculationDisabled={isQueueActive || isLoadingActivity}
              pmc={{ isPmcExpanded, setIsPmcExpanded, currentPMC: performance.summary, pmcData: performance.pmc, pmcFocus, setPmcFocus }}
              load={{ isTrainingLoadExpanded, setIsTrainingLoadExpanded, trainingLoadRange, setTrainingLoadRange, trainingLoadData, trainingLoadStats }}
              volume={{ activeMetric: volumeMetric, setActiveMetric: setVolumeMetric, isExpanded: isVolumeTrendsExpanded, setIsExpanded: setIsVolumeTrendsExpanded, range: volumeTrendsRange, setRange: setVolumeTrendsRange, data: performance.volume, pmcSportFilter: 'cycling' }}
              history={history}
              curve={{ selectedHistoryIds, setSelectedHistoryIds, allTimeBestCurve: performance.bestCurve, rolling90DayBestCurve: [], getComparisonCurves, theme, summary: null, isPowerCurveExpanded: isHistoryPowerCurveExpanded, setIsPowerCurveExpanded: setIsHistoryPowerCurveExpanded, mmpCurveRef: historyCurveRef, zoneReference: { cp, date: settings.referenceDate, definitions: powerZoneDefinitions, label: 'Current reference CP (comparison benchmark)' } }}
            curveSectionRef={historyCurveSectionRef} pmcSectionRef={pmcSectionRef}
            hasPowerCurves={hasHistoryCurves}
            onUpload={() => setShowUploadView(true)}
          />
        )}
      </main>

      <SettingsModal 
        showSettings={showSettings}
        onOpenAthlete={() => { setShowSettings(false); selectPage('athlete'); }}
        athleteProfile={settings.athleteProfile}
        powerZones={powerZoneDefinitions}
        hrZones={hrZoneDefinitions}
        onSaveProfileSettingsDraft={settings.saveProfileSettingsDraft}
        fallbackActivityTimeZone={settings.athleteProfile.fallbackTimeZone}
        setShowSettings={setShowSettings}
        autoUpdateCP={settings.autoUpdateCP}
        setAutoUpdateCP={settings.setAutoUpdateCP}
        weightUnit={weightUnit}
        setWeightUnit={settings.setWeightUnit}
        equipment={settings.equipment}
        addBike={settings.addBike}
        updateBike={settings.updateBike}
        removeBike={settings.removeBike}
        activeBikeId={settings.activeBikeId}
        setActiveBikeId={settings.setActiveBikeId}
        enableVirtualPower={settings.enableVirtualPower}
        setEnableVirtualPower={settings.setEnableVirtualPower}
        smoothingWindow={smoothingWindow}
        setSmoothingWindow={settings.setSmoothingWindow}
        history={history}
        sleepHistory={settings.sleepHistory}
        setSleepHistory={settings.setSleepHistory}
        hrvHistory={settings.hrvHistory}
        setHrvHistory={settings.setHrvHistory}
        aiSettings={settings.aiSettings}
        updateAiSettings={settings.updateAiSettings}
        coachCredentials={coachCredentials}
        setCoachCredentials={setCoachCredentials}
        exportSettings={settings.exportSettings}
        exportFitArchiveZip={settings.exportFitArchiveZip}
        exportFullArchive={() => settings.exportFullArchive(history)}
        importSettings={settings.importSettings}
        initialTab={settingsInitialTab}
        pmcIncludedSports={pmcIncludedSports}
        setPmcIncludedSports={setPmcIncludedSports}
      />

      <GarminSyncModal 
        isOpen={showGarminSyncModal}
        onClose={() => setShowGarminSyncModal(false)}
        onOpenSettings={(tab) => {
          if (tab) setSettingsInitialTab(tab);
          setShowSettings(true);
        }}
        existingHistory={history}
        existingSleep={settings.sleepHistory}
        existingHrv={settings.hrvHistory}
        onActivitiesDownloaded={async (files) => {
          await handleFileUpload(files, false);
        }}
        onHealthSynced={(mergedSleep, mergedHrv) => {
          settings.setSleepHistory(mergedSleep);
          settings.setHrvHistory(mergedHrv);
        }}
        isSyncing={isGarminSyncing}
        setIsSyncing={setIsGarminSyncing}
      />

      <QuickLogModal
        isOpen={showQuickLogModal}
        onClose={() => setShowQuickLogModal(false)}
        weightUnit={weightUnit}
        athleteProfile={settings.athleteProfile}
        profileDefaults={PROFILE_DEFAULTS}
        pmcIncludedSports={pmcIncludedSports}
        strengthTemplates={strengthTemplates}
        onSaveTemplate={(tpl: StrengthTemplate) =>
          setStrengthTemplates(prev => {
            const idx = prev.findIndex(t => t.id === tpl.id);
            return idx >= 0 ? prev.map(t => (t.id === tpl.id ? tpl : t)) : [...prev, tpl];
          })
        }
        history={history}
        onCreateActivity={async (newSummary, newPoints) => {
          setUserLockedView(true);
          const id = await addManualActivity(newSummary, newPoints);
          onForegroundActivityActivated();
          return id;
        }}
      />

      {showCoach && <IntelligenceDrawer onClose={() => setShowCoach(false)} onConfigure={() => openSettings('intelligence')}
        aiSettings={settings.aiSettings} credentials={coachCredentials}
        contextNotices={[
          ...(!history.length ? ['No activities in this browser origin. Open the established local preview or import activities.'] : []),
          ...(!summary ? ['Select an activity on the Activity page for individual activity context.'] : []),
          ...(summary && !summary.profileSnapshot?.date.date ? ['Selected activity date is unresolved. Review Settings > General > Local Timezone and source date evidence.'] : []),
          ...(recoveryActivityIds.size ? [`${recoveryActivityIds.size} activities require refresh. Use Refresh All on the Activity catalogue; unavailable derived context is withheld.`] : []),
          ...(performance.population.unknownDates ? [`${performance.population.unknownDates} cycling activities have unresolved dates. Period-dependent load and PMC are withheld.`] : []),
          ...(history.length && !performance.population.scoped.length ? ['No attributable cycling activities in the selected Performance period.'] : []),
          ...(performance.pmcPending ? ['Performance management calculation is pending.'] : []),
          ...(performance.pmcFailed ? ['Performance management calculation failed. Review the Performance page.'] : []),
          ...(!['cp', 'manualCP', 'manualWPrime', 'maxHR'].some(key => { const input = settings.referenceSnapshot.inputs[key as 'cp' | 'manualCP' | 'manualWPrime' | 'maxHR']; return ['configured', 'estimated', 'configured_baseline'].includes(input.provenance) && typeof input.value === 'number' && Number.isFinite(input.value) && input.value > 0; }) ? ['No qualified athlete reference values. Configure the relevant physiological parameters on the Athlete page; default values are withheld.'] : []),
        ]}
        context={buildCoachContext(settings.referenceSnapshot, activityProfileCurrent && !isLoadingActivity && !isRecalculatingProfiles && (!currentActivityId || !staleProfileActivityIds.has(currentActivityId)) ? summary : null, performance, staleProfileActivityIds)} />}

      <AboutModal showAboutModal={showAboutModal} setShowAboutModal={setShowAboutModal} />


      <ExportProgress 
        active={exportStatus.active} 
        type={exportStatus.type} 
        progress={exportStatus.progress}
        error={exportStatus.error}
      />

      {/* Floating Garmin Auto-Sync Notification Pill */}
      <AnimatePresence>
        {garminAutoSyncToast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 left-6 z-40 flex items-center gap-3 bg-app-card/95 backdrop-blur-md border border-app-border p-2 pr-4 rounded-full shadow-2xl hover:border-orange-500/40 transition-all cursor-pointer"
            onClick={() => setGarminAutoSyncToast(null)}
          >
            <div className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center border shrink-0",
              garminAutoSyncToast.status === 'syncing'
                ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                : garminAutoSyncToast.status === 'success'
                  ? "bg-green-500/10 text-green-500 border-green-500/20"
                  : "bg-red-500/10 text-red-500 border-red-500/20"
            )}>
              {garminAutoSyncToast.status === 'syncing' ? (
                <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
              ) : garminAutoSyncToast.status === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-green-500" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-500" />
              )}
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted">
                {garminAutoSyncToast.status === 'syncing' ? 'Garmin Auto-Sync' : 'Garmin Connect'}
              </span>
              <span className="text-xs font-bold text-app-text">
                {garminAutoSyncToast.message}
              </span>
            </div>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                setGarminAutoSyncToast(null);
              }}
              className="text-app-muted hover:text-app-text ml-2 text-xs font-bold"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Background Processing Notification Pill */}
      <AnimatePresence>
        {(isQueueActive || (totalQueueCount > 0 && !showUploadView && Boolean(summary || history.length > 0))) && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-40 flex items-center gap-3 bg-app-card/95 backdrop-blur-md border border-app-border p-2 pr-4 rounded-full shadow-2xl hover:border-orange-500/40 transition-all cursor-pointer group"
            onClick={() => setShowUploadView(true)}
          >
            <div className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center border shrink-0",
              isBatchPaused
                ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                : isQueueActive 
                  ? "bg-orange-500/10 text-orange-500 border-orange-500/20" 
                  : "bg-green-500/10 text-green-500 border-green-500/20"
            )}>
              {isBatchPaused ? (
                <Pause className="w-3.5 h-3.5 text-amber-500" />
              ) : isQueueActive ? (
                <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-green-500" />
              )}
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted">
                {isBatchPaused ? 'Paused for Active View' : isQueueActive ? 'Processing in Background' : 'Batch Complete'}
              </span>
              <span className="text-xs font-mono font-bold text-app-text">
                {completedQueueCount + errorQueueCount}/{totalQueueCount} Files {isBatchPaused ? '• Paused' : isQueueActive ? '• Parsing...' : '• Ready'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 ml-2">
              {isQueueActive && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePauseResume();
                  }}
                  className={cn(
                    "px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest rounded-full transition-all flex items-center gap-1 cursor-pointer",
                    isBatchPaused
                      ? "bg-orange-500 text-black shadow-md shadow-orange-500/20 hover:bg-orange-400"
                      : "bg-app-card border border-app-border text-app-text hover:bg-white/10"
                  )}
                  title={isBatchPaused ? "Resume background file processing" : "Pause background file processing"}
                >
                  {isBatchPaused ? <Play className="w-2.5 h-2.5 fill-current" /> : <Pause className="w-2.5 h-2.5 fill-current" />}
                  {isBatchPaused ? 'Resume' : 'Pause'}
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowUploadView(true);
                }}
                className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-app-text text-[9px] font-bold uppercase tracking-widest rounded-full transition-colors cursor-pointer"
              >
                Queue
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
