import { useState, useRef, useCallback, useMemo } from 'react';
import { ATHLETE_PROFILE_STORAGE_KEY, loadOrMigrateAthleteProfile, writeAthleteProfile } from '../lib/athleteProfileStorage';
import type { AthleteProfilePolicy, LegacyProfileDefaults } from '../lib/athleteProfileStorage';
import { applyProfileSettingsDraft } from '../lib/globalZoneConfiguration';
import type { ZoneDefinition } from '../types';
import type { AthleteProfile } from '../lib/athleteProfile';
import type { ActivityStartEvidence } from '../lib/activityStartEvidence';
import { calculationSettings, profileReferenceDate, snapshotForActivity, snapshotForReferenceDate } from '../lib/athleteCalculationProfile';

export class AthleteProfileStartupError extends Error {
  constructor() { super('Local athlete profile could not be validated or migrated'); this.name = 'AthleteProfileStartupError'; }
}

export function useCanonicalAthleteSettings(defaults: LegacyProfileDefaults, weightUnit: 'kg' | 'lbs') {
  // Synthetic, isolated browser qualification only. Ordinary builds remain schema 3.
  const profilePolicy: AthleteProfilePolicy = import.meta.env.VITE_SINGLE_REFERENCE_CP_PROFILE === 'true'
    ? 'single_reference_cp' : 'legacy_global_zones';
  const [athleteProfile, setAthleteProfile] = useState(() => {
    try {
      if (profilePolicy === 'single_reference_cp' &&
          (location.protocol !== 'http:' || location.hostname !== '127.0.0.1' ||
           localStorage.getItem('va-ath-027-synthetic-desktop') !== 'ready')) {
        throw new Error('Schema-4 qualification requires the isolated synthetic fixture origin');
      }
      return loadOrMigrateAthleteProfile(localStorage, defaults, profilePolicy);
    }
    catch { throw new AthleteProfileStartupError(); }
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

  const saveProfileSettingsDraft = useCallback((opened: AthleteProfile, power: ZoneDefinition[], hr: ZoneDefinition[], timezone: string) => {
    const current = requireCurrentProfile();
    const candidate = applyProfileSettingsDraft(current, opened, power, hr, timezone);
    if (candidate !== current) commitAthleteProfile(candidate);
  }, [requireCurrentProfile, commitAthleteProfile]);

  const referenceDate = profileReferenceDate();
  const referenceSnapshot = useMemo(() =>
    snapshotForReferenceDate(athleteProfile, referenceDate, defaults),
    [athleteProfile, referenceDate, defaults]);
  const referenceSettings = useMemo(() =>
    calculationSettings(referenceSnapshot, defaults, weightUnit),
    [referenceSnapshot, defaults, weightUnit]);
  return {
    athleteProfile, profilePolicy, commitAthleteProfile, resolveActivityProfile, resolveActivitySettings, requireCurrentProfile,
    saveProfileSettingsDraft,
    referenceDate, referenceSnapshot, ...referenceSettings,
  };
}
