import { useState, useRef, useCallback, useMemo } from 'react';
import { ATHLETE_PROFILE_STORAGE_KEY, loadOrMigrateAthleteProfile, prepareAthleteProfileWrite, writeAthleteProfile } from '../lib/athleteProfileStorage';
import type { AthleteProfilePolicy, LegacyProfileDefaults } from '../lib/athleteProfileStorage';
import { applyProfileSettingsDraft } from '../lib/globalZoneConfiguration';
import type { ZoneDefinition } from '../types';
import { CADENCE_ZONES_STORAGE_KEY, validateCadenceZones, type CadenceZone } from '../lib/cadenceZones';
import { persistConfigRestore } from '../lib/configurationRestore';
import type { AthleteProfile } from '../lib/athleteProfile';
import type { ActivityStartEvidence } from '../lib/activityStartEvidence';
import { calculationSettings, profileReferenceDate, snapshotForActivity, snapshotForReferenceDate } from '../lib/athleteCalculationProfile';

export class AthleteProfileStartupError extends Error {
  constructor() { super('Local athlete profile could not be validated or migrated'); this.name = 'AthleteProfileStartupError'; }
}

export function useCanonicalAthleteSettings(defaults: LegacyProfileDefaults, weightUnit: 'kg' | 'lbs') {
  // Ordinary startup and restore share the single-reference policy. Legacy
  // documents are migrated by the validated storage boundary, never by UI logic.
  const profilePolicy: AthleteProfilePolicy = 'single_reference_cp';
  const [athleteProfile, setAthleteProfile] = useState(() => {
    try {
      return loadOrMigrateAthleteProfile(localStorage, defaults, profilePolicy);
    }
    catch { throw new AthleteProfileStartupError(); }
  });
  const cadenceRawRef = useRef(localStorage.getItem(CADENCE_ZONES_STORAGE_KEY));
  const [cadenceZones, setCadenceZones] = useState(() => {
    try {
      return validateCadenceZones(JSON.parse(cadenceRawRef.current ?? '[]'));
    } catch {
      return [];
    }
  });
  const profileRef = useRef(athleteProfile);
  const profileRawRef = useRef(localStorage.getItem(ATHLETE_PROFILE_STORAGE_KEY));
  const commitAthleteProfile = useCallback((candidate: AthleteProfile) => {
    const saved = writeAthleteProfile(localStorage, candidate, profileRawRef.current, defaults);
    profileRawRef.current = JSON.stringify(saved);
    profileRef.current = saved;
    setAthleteProfile(saved);
  }, [defaults]);
  const resolveActivityProfile = useCallback((evidence: ActivityStartEvidence | undefined) =>
    snapshotForActivity(profileRef.current, evidence, defaults), [defaults]);
  const resolveActivitySettings = useCallback((evidence: ActivityStartEvidence | undefined) => {
    const profileSnapshot = resolveActivityProfile(evidence);
    return { profileSnapshot, ...calculationSettings(profileSnapshot, defaults, 'kg') };
  }, [resolveActivityProfile, defaults]);
  const requireCurrentProfile = useCallback(() => {
    if (localStorage.getItem(ATHLETE_PROFILE_STORAGE_KEY) !== profileRawRef.current) {
      throw new Error('Athlete profile changed; refresh before editing or restoring');
    }
    return profileRef.current;
  }, []);

  const requireCurrentCadenceZones = useCallback(() => {
    if (localStorage.getItem(CADENCE_ZONES_STORAGE_KEY) !== cadenceRawRef.current) {
      throw new Error('Cadence zones: settings changed in another tab. Reload before saving or exporting.');
    }
    return cadenceZones;
  }, [cadenceZones]);

  const saveProfileSettingsDraft = useCallback((opened: AthleteProfile, power: ZoneDefinition[], hr: ZoneDefinition[],
    timezone: string, cadence: CadenceZone[], openedCadence: CadenceZone[]) => {
    const current = requireCurrentProfile();
    const currentCadence = requireCurrentCadenceZones();
    const validatedCadence = validateCadenceZones(cadence);
    const cadenceChanged = JSON.stringify(validatedCadence) !== JSON.stringify(openedCadence);
    if (cadenceChanged && JSON.stringify(currentCadence) !== JSON.stringify(openedCadence)) {
      throw new Error('Cadence zones: settings changed. Reopen the editor.');
    }
    const candidate = applyProfileSettingsDraft(current, opened, power, hr, timezone);
    if (!cadenceChanged) {
      if (candidate !== current) commitAthleteProfile(candidate);
      return;
    }
    const profile = candidate === current ? current : prepareAthleteProfileWrite(candidate, profileRawRef.current, defaults);
    const profileRaw = candidate === current ? profileRawRef.current : JSON.stringify(profile);
    const cadenceRaw = JSON.stringify(validatedCadence);
    persistConfigRestore(localStorage, [
      [ATHLETE_PROFILE_STORAGE_KEY, profileRaw],
      [CADENCE_ZONES_STORAGE_KEY, cadenceRaw],
    ]);
    profileRawRef.current = profileRaw;
    cadenceRawRef.current = cadenceRaw;
    profileRef.current = profile;
    setAthleteProfile(profile);
    setCadenceZones(validatedCadence);
  }, [requireCurrentProfile, requireCurrentCadenceZones, commitAthleteProfile, defaults]);

  const referenceDate = profileReferenceDate();
  const referenceSnapshot = useMemo(() =>
    snapshotForReferenceDate(athleteProfile, referenceDate, defaults),
    [athleteProfile, referenceDate, defaults]);
  const referenceSettings = useMemo(() =>
    calculationSettings(referenceSnapshot, defaults, weightUnit),
    [referenceSnapshot, defaults, weightUnit]);
  return {
    athleteProfile, profilePolicy, commitAthleteProfile, resolveActivityProfile, resolveActivitySettings, requireCurrentProfile,
    saveProfileSettingsDraft, cadenceZones, requireCurrentCadenceZones,
    referenceDate, referenceSnapshot, ...referenceSettings,
  };
}
