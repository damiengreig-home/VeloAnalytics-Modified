import { validateAthleteProfile } from './athleteProfile.ts';
import type { AthleteProfile, ProfileRecord } from './athleteProfile.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';
import type { ZoneDefinition } from '../types';
import { normaliseProfileTimeline } from './athleteProfileVersion.ts';
import { migrateZoneVersions, resolveZoneVersions, createZoneVersions, correctZoneVersion, deleteZoneVersion, sameRanges } from './zoneVersionHistory.ts';
import type { ZoneHistoryKind, ZoneVersion, ZoneVersionValue } from './zoneVersionHistory.ts';

const kinds = ['powerZoneDefinitions','hrZoneDefinitions'] as const;

export function zoneBaseline(profile: AthleteProfile, defaults: LegacyProfileDefaults, kind: ZoneHistoryKind): ZoneDefinition[] {
  return profile.fallbacks[kind]?.value ?? defaults[kind];
}

/** Upgrade only profiles with dated zone sets, or when the first independent
 * edit is requested. Validate reconstruction before discarding old projections.
 * Existing raw storage is preserved until the normal verified save path runs.
 */
export function withZoneVersionHistory(input: AthleteProfile, defaults: LegacyProfileDefaults, force=false): AthleteProfile {
  const profile=normaliseProfileTimeline(input);
  if(profile.schemaVersion===2)return profile;
  const snapshots=profile.records.filter((r):r is ProfileRecord<ZoneHistoryKind>=>
    r.kind==='powerZoneDefinitions'||r.kind==='hrZoneDefinitions');
  if(!force&&!snapshots.length)return profile;
  const fallbacks={...profile.fallbacks};
  const zoneVersions:ZoneVersion[]=[];
  for(const kind of kinds){
    const baseline=zoneBaseline(profile,defaults,kind);
    if(!fallbacks[kind])Object.assign(fallbacks,{[kind]:{value:baseline,provenance:'default'}});
    zoneVersions.push(...migrateZoneVersions(kind,baseline,snapshots));
  }
  return validateAthleteProfile({...profile,schemaVersion:2,
    records:profile.records.filter(r=>r.kind!=='powerZoneDefinitions'&&r.kind!=='hrZoneDefinitions'),
    fallbacks,zoneVersions});
}

export function createAthleteZoneVersions(input: AthleteProfile, defaults: LegacyProfileDefaults,
  kind: ZoneHistoryKind,date:string,expected:readonly ZoneDefinition[],proposed:readonly ZoneDefinition[],
  newId:()=>string):AthleteProfile {
  const profile=withZoneVersionHistory(input,defaults,true);
  const baseline=zoneBaseline(profile,defaults,kind);
  const rows=profile.zoneVersions??[];
  if(!sameRanges(resolveZoneVersions(kind,baseline,rows,date).zones,expected)){
    throw new Error('Zone configuration differs at the selected date. Reopen the applicable configuration before creating a version.');
  }
  return validateAthleteProfile({...profile,
    zoneVersions:createZoneVersions(kind,baseline,rows,date,proposed,newId)});
}
export function correctAthleteZoneVersion(input:AthleteProfile,defaults:LegacyProfileDefaults,record:ZoneVersion,
  from:string,value:ZoneVersionValue|null):AthleteProfile {
  const profile=withZoneVersionHistory(input,defaults,true);
  return validateAthleteProfile({...profile,zoneVersions:correctZoneVersion(record.kind,
    zoneBaseline(profile,defaults,record.kind),profile.zoneVersions??[],record.id,record.revision,from,value)});
}
export function deleteAthleteZoneVersion(input:AthleteProfile,defaults:LegacyProfileDefaults,record:ZoneVersion):AthleteProfile {
  const profile=withZoneVersionHistory(input,defaults,true);
  return validateAthleteProfile({...profile,zoneVersions:deleteZoneVersion(record.kind,
    zoneBaseline(profile,defaults,record.kind),profile.zoneVersions??[],record.id,record.revision)});
}
