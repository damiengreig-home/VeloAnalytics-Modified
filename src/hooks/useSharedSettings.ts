import { dynamicsVisibilityKeys, isDynamicsVisibility, type DynamicsVisibility } from '../lib/cyclingDynamicsPreferences';
import { useState, useEffect } from 'react';
import { redactCoachCredentials } from '../lib/coachConfiguration';
import { planCanonicalConfigRestore, persistConfigRestore } from '../lib/configurationRestore';
import { useCanonicalAthleteSettings } from './useCanonicalAthleteSettings';
import type { LegacyProfileDefaults } from '../lib/athleteProfileStorage';
import {
  RidingPosition,
  SurfaceType,
  Equipment,
  AISettings,
  SleepMetric,
  HRVMetric,
  PmcIncludedSports,
  StrengthTemplate,
} from '../types';
import {
  DEFAULT_PMC_INCLUDED_SPORTS,
  DEFAULT_MULTISPORT_THRESHOLDS,
  DEFAULT_STRENGTH_TEMPLATES,
} from '../services/sportUtils';
import { DEFAULT_POWER_ZONES, DEFAULT_HR_ZONES } from '../services/metrics';
import { formatLocalDate, getBufferFingerprint, getActivitySignature } from '../lib/utils';
import { saveAs } from '../lib/fileSystem';
import { zipSync } from 'fflate';
import {
  getAllStoredFitFiles,
  getAllIndexedDbRows,
  extractStoredFileBytes,
  cacheActivityOriginalFile,
  ensureActivityFilename,
} from '../services/storage';
import { downloadActivityFit } from '../services/garmin/garminActivities';
import { 
  getGarminApiKey, 
  getGarminSettings
} from '../services/garmin/garminAuth';
import {
  CLOUD_SENIOR_COACH_PROMPT,
  DEFAULT_MULTISPORT_COACHING_CONTEXT,
  DEFAULT_PROMPT_PRESETS,
  buildDefaultActivePresets,
  buildDefaultProviderPrompts,
  getDefaultPresetIdForProvider,
  getDefaultPromptForProvider,
  isUnmodifiedLegacyFactoryPrompt
} from '../services/promptPresets';

const DEFAULT_AI_SETTINGS: AISettings = {
  provider: 'gemini',
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  openaiApiKey: '',
  openaiModel: 'gpt-4o',
  anthropicApiKey: '',
  anthropicModel: import.meta.env.CLAUDE_MODEL || 'claude-3-5-sonnet-20240620',
  groqApiKey: '',
  groqModel: 'llama-3.3-70b-versatile',
  ollamaUrl: 'http://127.0.0.1:11434',
  ollamaModel: 'gemma3:4b',
  lmStudioUrl: 'http://127.0.0.1:1234',
  lmStudioModel: 'phi-4-mini-instruct',
  omlxUrl: 'http://127.0.0.1:8000',
  omlxModel: 'mlx-community/gemma-3-4b-it-4bit',
  omlxApiKey: '',
  appleFmUrl: 'http://127.0.0.1:1976',
  appleFmModel: 'system',
  systemPrompt: CLOUD_SENIOR_COACH_PROMPT,
  providerPrompts: buildDefaultProviderPrompts(),
  promptPresets: DEFAULT_PROMPT_PRESETS,
  activePresetByProvider: buildDefaultActivePresets(),
  wellnessContextDays: 7,
  useExperimentalReadiness: false,
  googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
  openWeatherMapApiKey: import.meta.env.VITE_OPENWEATHERMAP_API_KEY || '',
  autoSpeakResponses: false,
  voiceRate: 1.0,
  preferredVoiceURI: '',
  multisportCoaching: DEFAULT_MULTISPORT_COACHING_CONTEXT
};

function normalizeAiSettings(parsed: any): AISettings {
  if (!parsed || typeof parsed !== 'object') {
    return DEFAULT_AI_SETTINGS;
  }

  // Migration: split localUrl/localModel into ollama/lmStudio fields if they exist from old version
  if (parsed.localUrl && !parsed.ollamaUrl) {
    parsed.ollamaUrl = parsed.localUrl;
    parsed.lmStudioUrl = parsed.localUrl;
  }
  if (parsed.localModel && !parsed.ollamaModel) {
    parsed.ollamaModel = parsed.localModel;
    parsed.lmStudioModel = parsed.localModel;
  }

  // Merge with defaults to ensure environment waterfall works if field is empty string
  const merged: AISettings = { ...DEFAULT_AI_SETTINGS, ...parsed };

  // Preserve explicitly configured model identifiers; availability is provider-specific.
  if (typeof parsed.geminiModel !== 'string') merged.geminiModel = DEFAULT_AI_SETTINGS.geminiModel;

  // Migrate legacy 1.05 speech rate default to natural 1.0 to prevent WKWebView time-stretch reverb
  if (parsed.voiceRate === undefined || parsed.voiceRate === 1.05) {
    merged.voiceRate = 1.0;
  }

  // Secondary fallback check: if saved value is an empty string but env has a value, use env
  if (!parsed.googleMapsApiKey && DEFAULT_AI_SETTINGS.googleMapsApiKey) merged.googleMapsApiKey = DEFAULT_AI_SETTINGS.googleMapsApiKey;
  if (!parsed.openWeatherMapApiKey && DEFAULT_AI_SETTINGS.openWeatherMapApiKey) merged.openWeatherMapApiKey = DEFAULT_AI_SETTINGS.openWeatherMapApiKey;

  const defaultProviderPrompts = buildDefaultProviderPrompts();
  const defaultActivePresets = buildDefaultActivePresets();

  const nextProviderPrompts: Record<string, string> = {
    ...defaultProviderPrompts,
    ...(parsed.providerPrompts && typeof parsed.providerPrompts === 'object' ? parsed.providerPrompts : {})
  };

  // Upgrade only recognised unchanged legacy factory prompts.
  for (const [prov, text] of Object.entries(nextProviderPrompts)) {
    if (typeof text !== 'string' || isUnmodifiedLegacyFactoryPrompt(text)) {
      nextProviderPrompts[prov] = (defaultProviderPrompts as Record<string, string>)[prov] || getDefaultPromptForProvider(prov as any);
    }
  }

  const nextActivePresets = {
    ...defaultActivePresets,
    ...(parsed.activePresetByProvider && typeof parsed.activePresetByProvider === 'object' ? parsed.activePresetByProvider : {})
  };

  // Preserve custom legacy systemPrompt on initial migration to per-provider prompts
  if (!parsed.providerPrompts && typeof parsed.systemPrompt === 'string') {
    const trimmedSaved = parsed.systemPrompt.trim();
    if (trimmedSaved.length > 0 && !isUnmodifiedLegacyFactoryPrompt(trimmedSaved)) {
      nextProviderPrompts[merged.provider] = parsed.systemPrompt;
      nextActivePresets[merged.provider] = 'custom';
    }
  }

  merged.providerPrompts = nextProviderPrompts as AISettings['providerPrompts'];
  merged.activePresetByProvider = nextActivePresets;
  merged.promptPresets =
    Array.isArray(parsed.promptPresets) && parsed.promptPresets.length > 0
      ? parsed.promptPresets.filter((preset: any) => preset && typeof preset.id === 'string' && typeof preset.name === 'string' && typeof preset.prompt === 'string').map((preset: any) => {
          const factoryMatch = DEFAULT_PROMPT_PRESETS.find((f) => f.id === preset?.id);
          if (factoryMatch && isUnmodifiedLegacyFactoryPrompt(preset?.prompt)) {
            return { ...factoryMatch };
          }
          return preset;
        })
      : DEFAULT_PROMPT_PRESETS;
  merged.systemPrompt =
    nextProviderPrompts[merged.provider] || getDefaultPromptForProvider(merged.provider);

  if (!merged.activePresetByProvider[merged.provider]) {
    merged.activePresetByProvider[merged.provider] = getDefaultPresetIdForProvider(merged.provider);
  }

  const rawCoaching = parsed.multisportCoaching;
  merged.multisportCoaching = {
    primarySports:
      Array.isArray(rawCoaching?.primarySports) && rawCoaching.primarySports.length > 0
        ? rawCoaching.primarySports
        : DEFAULT_MULTISPORT_COACHING_CONTEXT.primarySports,
    strengthGoal: rawCoaching?.strengthGoal || DEFAULT_MULTISPORT_COACHING_CONTEXT.strengthGoal,
    trainingPhase: rawCoaching?.trainingPhase || DEFAULT_MULTISPORT_COACHING_CONTEXT.trainingPhase,
    athleteNotes: typeof rawCoaching?.athleteNotes === 'string' ? rawCoaching.athleteNotes : '',
  };

  return merged;
}

export const PROFILE_DEFAULTS: LegacyProfileDefaults = {
  cp: 250, maxHR: 190, cpMode: 'estimated',
  powerZoneDefinitions: DEFAULT_POWER_ZONES, hrZoneDefinitions: DEFAULT_HR_ZONES,
  ...DEFAULT_MULTISPORT_THRESHOLDS,
};

export function useSharedSettings() {
  const [autoUpdateCP, setAutoUpdateCP] = useState(() => {
    const saved = localStorage.getItem('veloanalytics_autoupdate_cp');
    return saved ? saved === 'true' : true;
  });
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>(() => {
    const saved = localStorage.getItem('veloanalytics_weight_unit');
    return saved === 'lbs' ? 'lbs' : 'kg';
  });
  const canonical = useCanonicalAthleteSettings(PROFILE_DEFAULTS, weightUnit);

  const [enableVirtualPower, setEnableVirtualPower] = useState<boolean>(() => {
    const saved = localStorage.getItem('veloanalytics_virtual_power');
    return saved ? saved === 'true' : false;
  });

  // Multiple Equipment Profiles
  const [equipment, setEquipment] = useState<Equipment[]>(() => {
    const saved = localStorage.getItem('veloanalytics_equipment');
    if (saved) return JSON.parse(saved);

    // Migration from old single settings if available
    const oldWeight = localStorage.getItem('veloanalytics_bike_weight');
    const oldPos = localStorage.getItem('veloanalytics_riding_position');
    const oldSurf = localStorage.getItem('veloanalytics_surface_type');

    return [{
      id: 'default-bike',
      name: 'Default Bike',
      bikeWeight: oldWeight ? parseFloat(oldWeight) : 9,
      startingMileage: 0,
      ridingPosition: (oldPos === 'tops' || oldPos === 'hoods' || oldPos === 'drops') ? oldPos : 'hoods' as RidingPosition,
      surfaceType: (oldSurf === 'road' || oldSurf === 'gravel' || oldSurf === 'mtb') ? oldSurf : 'road' as SurfaceType,
      isDefault: true,
      color: '#f97316'
    }];
  });

  const [activeBikeId, setActiveBikeId] = useState<string>(() => {
    const saved = localStorage.getItem('veloanalytics_active_bike_id');
    return saved || 'default-bike';
  });

  const activeBike = equipment.find(e => e.id === activeBikeId) || equipment.find(e => e.isDefault) || equipment[0];

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('veloanalytics_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const readVisibility = (key: string): DynamicsVisibility => {
    const value = localStorage.getItem(key);
    return isDynamicsVisibility(value) ? value : 'auto';
  };
  const [pcoVisibility, setPcoVisibility] = useState(() => readVisibility(dynamicsVisibilityKeys.pcoVisibility));
  const [riderPositionVisibility, setRiderPositionVisibility] = useState(() => readVisibility(dynamicsVisibilityKeys.riderPositionVisibility));

  const [smoothingWindow, setSmoothingWindow] = useState<number>(() => {
    const saved = localStorage.getItem('veloanalytics_smoothing');
    const value = Number(saved);
    return Number.isInteger(value) && value >= 1 && value <= 60 ? value : 1;
  });

  const [metricSmoothingWindow, setMetricSmoothingWindow] = useState<number>(() => {
    const value = Number(localStorage.getItem('veloanalytics_metric_smoothing'));
    return [1, 3, 10, 30, 60].includes(value) ? value : 1;
  });

  const [sleepHistory, setSleepHistory] = useState<SleepMetric[]>(() => {
    const saved = localStorage.getItem('veloanalytics_sleep_history');
    try {
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [hrvHistory, setHrvHistory] = useState<HRVMetric[]>(() => {
    const saved = localStorage.getItem('veloanalytics_hrv_history');
    try {
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [aiSettings, setAiSettings] = useState<AISettings>(() => {
    const saved = localStorage.getItem('veloanalytics_ai_settings');
    if (!saved) return DEFAULT_AI_SETTINGS;

    try {
      const parsed = JSON.parse(saved);
      return normalizeAiSettings(parsed);
    } catch (e) {
      return DEFAULT_AI_SETTINGS;
    }
  });

  const [pmcIncludedSports, setPmcIncludedSports] = useState<PmcIncludedSports>(() => {
    const saved = localStorage.getItem('veloanalytics_pmc_included_sports');
    try {
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed && typeof parsed === 'object'
        ? { ...DEFAULT_PMC_INCLUDED_SPORTS, ...parsed }
        : DEFAULT_PMC_INCLUDED_SPORTS;
    } catch {
      return DEFAULT_PMC_INCLUDED_SPORTS;
    }
  });

  const [strengthTemplates, setStrengthTemplates] = useState<StrengthTemplate[]>(() => {
    const saved = localStorage.getItem('veloanalytics_strength_templates');
    try {
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_STRENGTH_TEMPLATES;
    } catch {
      return DEFAULT_STRENGTH_TEMPLATES;
    }
  });

  /**
   * Builds the core configuration payload containing all settings, thresholds,
   * equipment profiles and legacy integration settings. Coach credentials are omitted.
   */
  const buildConfigPayload = () => ({
    application: 'VeloAnalytics',
    version: '2.0.1',
    schemaVersion: 2,
    athleteProfile: canonical.requireCurrentProfile(),
    cadenceZones: canonical.requireCurrentCadenceZones(),
    exportedAt: new Date().toISOString(),
    autoUpdateCP,
    weightUnit,
    enableVirtualPower,
    equipment,
    activeBikeId,
    theme,
    pcoVisibility,
    riderPositionVisibility,
    smoothingWindow,
    metricSmoothingWindow,
    aiSettings: redactCoachCredentials(aiSettings),
    sleepHistory,
    hrvHistory,
    pmcIncludedSports,
    strengthTemplates,
    garminApiKey: getGarminApiKey(),
    garminSettings: getGarminSettings()
  });

  /**
   * Export Settings (Config Bundle)
   * Serializes user settings and retained integration settings, excluding coach credentials.
   */
  const exportSettings = async () => {
    const config = {
      ...buildConfigPayload(),
      backupType: 'config_bundle'
    };

    const content = JSON.stringify(config, null, 2);
    const filename = `veloanalytics_config_backup_${formatLocalDate(new Date())}.json`;

    await saveAs(content, filename, {
      description: 'VeloAnalytics Config',
      accept: { 'application/json': ['.json'] }
    });
  };

  /**
   * Export All .FIT Files as a ZIP Archive
   * Extracts every original .FIT/.CSV file stored in IndexedDB (and backfills any
   * missing Garmin-synced activities when credentials are present), compresses them
   * in memory with fflate, and triggers a download of veloanalytics_fit_archive_YYYY-MM-DD.zip.
   */
  const exportFitArchiveZip = async (): Promise<{
    count: number;
    missingCount?: number;
    backfilledCount?: number;
  }> => {
    const storedFiles = await getAllStoredFitFiles();
    const allRows = await getAllIndexedDbRows();

    const zipFiles: Record<string, Uint8Array> = {};
    const usedNames = new Set<string>();
    const seenContentHashes = new Set<string>();
    const coveredSignatures = new Set<string>();
    const seenGarminIds = new Set<number>();

    const rowMap = new Map<string, any>();
    for (const row of allRows) {
      rowMap.set(row.id, row.data);
    }

    const addFileToZip = (rawName: string, bytes: Uint8Array) => {
      const hash = getBufferFingerprint(bytes);
      if (seenContentHashes.has(hash)) {
        return false;
      }
      seenContentHashes.add(hash);

      let name = ensureActivityFilename(rawName, '.fit');
      if (usedNames.has(name)) {
        const extIndex = name.lastIndexOf('.');
        const base = extIndex !== -1 ? name.substring(0, extIndex) : name;
        const ext = extIndex !== -1 ? name.substring(extIndex) : '';
        let counter = 2;
        while (usedNames.has(`${base}_${counter}${ext}`)) {
          counter++;
        }
        name = `${base}_${counter}${ext}`;
      }
      usedNames.add(name);
      zipFiles[name] = bytes;
      return true;
    };

    for (const item of storedFiles) {
      const bytes = item.bytes;
      if (!bytes || bytes.byteLength === 0) continue;

      addFileToZip(item.fileName, bytes);

      const rowData = rowMap.get(item.id);
      const rowSig = getActivitySignature({
        fullSummary: rowData?.fullSummary,
        duration: rowData?.fullSummary?.duration,
        distance: rowData?.fullSummary?.distance,
        originalFileName: item.fileName,
        garminActivityId: rowData?.garminActivityId,
      });
      coveredSignatures.add(rowSig);

      if (typeof rowData?.garminActivityId === 'number') {
        seenGarminIds.add(rowData.garminActivityId);
      }
      const nameGarminMatch = item.fileName.match(/_(\d{8,15})\.fit$/i);
      if (nameGarminMatch) {
        seenGarminIds.add(Number(nameGarminMatch[1]));
      }
    }

    let localHistory: any[] = [];
    try {
      const raw = localStorage.getItem('veloanalytics_history');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) localHistory = parsed;
      }
    } catch {
      localHistory = [];
    }

    const garminKey = getGarminApiKey();
    let backfilledCount = 0;
    let missingCount = 0;

    for (const h of localHistory) {
      if (!h || h.source === 'manual') continue;

      const rowData = rowMap.get(h.id);
      const existingBytes = rowData ? await extractStoredFileBytes(rowData) : null;
      if (existingBytes && existingBytes.byteLength > 0) continue;

      const sig = getActivitySignature(h);
      if (coveredSignatures.has(sig)) continue;

      const nameMatch = (h.originalFileName || rowData?.originalFileName || '').match(/_(\d{8,15})\.fit$/i);
      const gId: number | undefined =
        (typeof h.garminActivityId === 'number' && Number.isFinite(h.garminActivityId) ? h.garminActivityId : undefined) ??
        (typeof rowData?.garminActivityId === 'number' && Number.isFinite(rowData.garminActivityId) ? rowData.garminActivityId : undefined) ??
        (nameMatch ? Number(nameMatch[1]) : undefined);

      if (gId && seenGarminIds.has(gId)) continue;

      if (gId && garminKey) {
        try {
          const { buffer } = await downloadActivityFit(gId);
          const bytes = new Uint8Array(buffer);
          if (bytes.byteLength > 0) {
            const rawFileName =
              h.originalFileName ||
              rowData?.originalFileName ||
              (h.name ? `${h.name}_${gId}.fit` : `Garmin_Activity_${gId}.fit`);
            const safeName = ensureActivityFilename(rawFileName, '.fit');

            const cached = await cacheActivityOriginalFile(h.id, rowData, {
              originalFileBytes: buffer,
              originalFile: new Blob([buffer], { type: 'application/octet-stream' }),
              originalFileName: safeName,
              originalFileType: 'application/octet-stream',
              garminActivityId: gId,
            }).catch(() => false);

            addFileToZip(safeName, bytes);
            coveredSignatures.add(sig);
            seenGarminIds.add(gId);
            if (cached) backfilledCount++;
            continue;
          }
        } catch (err) {
          console.warn(`[Archive] Could not backfill Garmin activity ${gId}:`, err);
        }
      }

      missingCount++;
    }

    const uniqueCount = Object.keys(zipFiles).length;
    if (uniqueCount === 0) {
      throw new Error(
        missingCount > 0
          ? `No .FIT files stored locally (${missingCount} historical activities have no raw file cached).`
          : 'No .FIT files found in storage to export.'
      );
    }

    const zippedUint8 = zipSync(zipFiles, { level: 6 });
    const blob = new Blob([zippedUint8], { type: 'application/zip' });
    const filename = `veloanalytics_fit_archive_${formatLocalDate(new Date())}.zip`;

    await saveAs(blob, filename, {
      description: 'VeloAnalytics FIT Files Archive',
      accept: { 'application/zip': ['.zip'] }
    });

    return { count: uniqueCount, missingCount, backfilledCount };
  };

  /**
   * Export Full Archive (Legacy JSON Archive)
   * Serializes configuration plus stripped summary records.
   */
  const exportFullArchive = async (historyData?: any[]) => {
    let resolvedHistory = historyData;
    if (!resolvedHistory) {
      try {
        const raw = localStorage.getItem('veloanalytics_history');
        if (raw) resolvedHistory = JSON.parse(raw);
      } catch {
        resolvedHistory = [];
      }
    }

    const archive = {
      ...buildConfigPayload(),
      backupType: 'full_vault_archive',
      history: resolvedHistory || []
    };

    const content = JSON.stringify(archive, null, 2);
    const filename = `veloanalytics_vault_archive_${formatLocalDate(new Date())}.json`;

    await saveAs(content, filename, {
      description: 'VeloAnalytics Full Archive',
      accept: { 'application/json': ['.json'] }
    });
  };

  /**
   * Import Settings (Universal Restore)
   * Parses either a Config Bundle or a Full Vault Archive, restores application state,
   * Garmin secrets, and activity history to localStorage, then triggers a clean reload.
   */
  const importSettings = (json: string) => {
    try {
      const entries = planCanonicalConfigRestore(
        JSON.parse(json), canonical.requireCurrentProfile(), PROFILE_DEFAULTS, weightUnit,
        { ...getGarminSettings() }, getGarminApiKey(),
        normalizeAiSettings, DEFAULT_PMC_INCLUDED_SPORTS, canonical.profilePolicy,
      );
      persistConfigRestore(localStorage, entries);
    } catch {
      // Imported content can include secrets. Do not print it or parser errors.
      console.error('Configuration restore failed. Reload was not initiated; verify local settings.');
      return false;
    }

    // All touched localStorage values have been synchronously read back.
    window.location.reload();
    return true;
  };

  // Sync to localStorage
  useEffect(() => { localStorage.setItem(dynamicsVisibilityKeys.pcoVisibility, pcoVisibility); }, [pcoVisibility]);
  useEffect(() => { localStorage.setItem(dynamicsVisibilityKeys.riderPositionVisibility, riderPositionVisibility); }, [riderPositionVisibility]);
  useEffect(() => { localStorage.setItem('veloanalytics_autoupdate_cp', autoUpdateCP.toString()); }, [autoUpdateCP]);
  useEffect(() => { localStorage.setItem('veloanalytics_weight_unit', weightUnit); }, [weightUnit]);
  useEffect(() => { localStorage.setItem('veloanalytics_virtual_power', enableVirtualPower.toString()); }, [enableVirtualPower]);
  useEffect(() => { localStorage.setItem('veloanalytics_equipment', JSON.stringify(equipment)); }, [equipment]);
  useEffect(() => { localStorage.setItem('veloanalytics_active_bike_id', activeBikeId); }, [activeBikeId]);
  useEffect(() => { localStorage.setItem('veloanalytics_smoothing', smoothingWindow.toString()); }, [smoothingWindow]);
  useEffect(() => { localStorage.setItem('veloanalytics_metric_smoothing', metricSmoothingWindow.toString()); }, [metricSmoothingWindow]);
  useEffect(() => { localStorage.setItem('veloanalytics_ai_settings', JSON.stringify(aiSettings)); }, [aiSettings]);
  useEffect(() => { localStorage.setItem('veloanalytics_sleep_history', JSON.stringify(sleepHistory)); }, [sleepHistory]);
  useEffect(() => { localStorage.setItem('veloanalytics_hrv_history', JSON.stringify(hrvHistory)); }, [hrvHistory]);
  useEffect(() => { localStorage.setItem('veloanalytics_pmc_included_sports', JSON.stringify(pmcIncludedSports)); }, [pmcIncludedSports]);
  useEffect(() => { localStorage.setItem('veloanalytics_strength_templates', JSON.stringify(strengthTemplates)); }, [strengthTemplates]);
  
  useEffect(() => {
    localStorage.setItem('veloanalytics_theme', theme);
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [theme]);

  const toggleTheme = () => setTheme(prev => prev === 'light' ? 'dark' : 'light');

  const updateAiSettings = (updates: Partial<AISettings>) => {
    setAiSettings(prev => {
      const next: AISettings = { ...prev, ...updates };
      const targetProvider = next.provider;
      const mergedProviderPrompts = {
        ...buildDefaultProviderPrompts(),
        ...(prev.providerPrompts || {}),
        ...(updates.providerPrompts || {})
      };

      if (updates.provider && updates.systemPrompt === undefined && updates.providerPrompts === undefined) {
        next.systemPrompt = mergedProviderPrompts[targetProvider] || getDefaultPromptForProvider(targetProvider);
      } else if (updates.systemPrompt !== undefined && updates.providerPrompts === undefined) {
        mergedProviderPrompts[targetProvider] = updates.systemPrompt;
      } else if (updates.providerPrompts && updates.systemPrompt === undefined) {
        next.systemPrompt = mergedProviderPrompts[targetProvider] || next.systemPrompt;
      }

      next.providerPrompts = mergedProviderPrompts;
      return next;
    });
  };

  const addBike = (bike: Omit<Equipment, 'id'>) => {
    const id = `bike-${Date.now()}`;
    setEquipment(prev => [...prev, { ...bike, id }]);
  };

  const updateBike = (id: string, updates: Partial<Equipment>) => {
    setEquipment(prev => prev.map(e => e.id === id ? { ...e, ...updates } : e));
  };

  const removeBike = (id: string) => {
    if (equipment.length <= 1) return; // Must have at least one
    setEquipment(prev => {
      const filtered = prev.filter(e => e.id !== id);
      if (activeBikeId === id) setActiveBikeId(filtered[0].id);
      return filtered;
    });
  };

  // Legacy compatibility for components using single fields
  // In a real app we'd refactor them to use activeBike
  const bikeWeight = activeBike?.bikeWeight || 9;
  const ridingPosition = activeBike?.ridingPosition || 'hoods';
  const surfaceType = activeBike?.surfaceType || 'road';

  return {
    ...canonical,
    autoUpdateCP, setAutoUpdateCP,
    weightUnit, setWeightUnit,
    equipment, setEquipment, addBike, updateBike, removeBike,
    activeBikeId, setActiveBikeId,
    activeBike,
    bikeWeight, // compatibility
    ridingPosition, // compatibility
    surfaceType, // compatibility
    enableVirtualPower, setEnableVirtualPower,
    theme, setTheme, toggleTheme,
    smoothingWindow, setSmoothingWindow,
    pcoVisibility, setPcoVisibility,
    riderPositionVisibility, setRiderPositionVisibility,
    metricSmoothingWindow, setMetricSmoothingWindow,
    sleepHistory, setSleepHistory,
    hrvHistory, setHrvHistory,
    pmcIncludedSports, setPmcIncludedSports,
    strengthTemplates, setStrengthTemplates,
    aiSettings, updateAiSettings,
    exportSettings, exportFitArchiveZip, exportFullArchive, importSettings
  };
}
