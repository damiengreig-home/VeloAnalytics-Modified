import { validateAthleteProfile } from './athleteProfile.ts';
import type { AthleteProfile, ProfileRecord } from './athleteProfile.ts';
import type { LegacyProfileDefaults } from './athleteProfileStorage.ts';
import type { ZoneDefinition } from '../types';
import { normaliseProfileTimeline } from './athleteProfileVersion.ts';
import { migrateZoneVersions, resolveZoneVersions, createZoneVersions, correctZoneVersion, deleteZoneVersion, sameRanges, upgradeZoneRangeHistory } from './zoneVersionHistory.ts';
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
  if(profile.schemaVersion===2){
    if(profile.zoneRangeVersioning===1)return profile;
    let zoneVersions=profile.zoneVersions??[];
    for(const kind of kinds)zoneVersions=upgradeZoneRangeHistory(kind,zoneBaseline(profile,defaults,kind),zoneVersions);
    return validateAthleteProfile({...profile,zoneRangeVersioning:1,zoneVersions});
  }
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
    fallbacks,zoneVersions,zoneRangeVersioning:1});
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


export interface ZoneHistoryDisplayRow {
  kind:ZoneHistoryKind;
  number:number;
  record:ZoneVersion|null;
  name:string;
  color:string|null;
  from:string;
  to:string|null;
  ranges:{from:string;min:number;max:number}[];
}

/** One row per recorded version. Date-labelled derived changes are retained
 * only when history correction/deletion affects an adjoining interval.
 */
export function projectZoneHistory(input:AthleteProfile,defaults:LegacyProfileDefaults):ZoneHistoryDisplayRow[] {
  const profile=withZoneVersionHistory(input,defaults);
  const rows=profile.zoneVersions??[];
  const result:ZoneHistoryDisplayRow[]=[];
  for(const kind of kinds){
    const baseline=zoneBaseline(profile,defaults,kind);
    const kindRows=rows.filter(r=>r.kind===kind);
    const dates=[...new Set(kindRows.map(r=>r.from))].sort();
    function ranges(number:number,from:string,to:string|null,original:ZoneDefinition|null){
      if(!original)return [];
      if(from===to)return [{from,min:original.percentMin,max:original.percentMax}];
      const changes:{from:string;min:number;max:number}[]=[];
      for(const date of [from,...dates.filter(d=>d>from&&(to===null||d<to))]){
        const zone=resolveZoneVersions(kind,baseline,rows,date).zones[number-1];
        if(!zone)continue;
        const previous=changes.at(-1);
        if(!previous||previous.min!==zone.percentMin||previous.max!==zone.percentMax){
          changes.push({from:date,min:zone.percentMin,max:zone.percentMax});
        }
      }
      return changes;
    }
    baseline.forEach((zone,index)=>{
      const number=index+1;
      const from='1900-01-01',to=kindRows.filter(r=>r.number===number).map(r=>r.from).sort()[0]??null;
      result.push({kind,number,record:null,name:zone.name,color:zone.color,from,to,
        ranges:ranges(number,from,to,zone)});
    });
    for(const record of kindRows){
      const v=record.value;
      const original=v?{name:v.name,color:v.color,percentMin:v.percentMin,percentMax:v.observedUpper}:null;
      result.push({kind,number:record.number,record,name:v?.name??'Not configured',
        color:v?.color??null,from:record.from,to:record.to,
        ranges:ranges(record.number,record.from,record.to,original)});
    }
  }
  return result.sort((a,b)=>a.kind.localeCompare(b.kind)||a.number-b.number||
    a.from.localeCompare(b.from)||(a.record?.version??0)-(b.record?.version??0));
}
