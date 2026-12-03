import { isProfileDate, zoneDefinitionError } from './profileValidation.ts';
import type { ProfileRecord } from './athleteProfile.ts';
import type { ZoneDefinition } from '../types';

export type ZoneHistoryKind = 'powerZoneDefinitions' | 'hrZoneDefinitions';

/** A zone number owns its name, colour and lower boundary. Its upper boundary
 * follows the next effective zone's lower boundary. A terminal cap is retained
 * for reconstructing the last active zone. Null represents an absent zone.
 */
export interface ZoneVersionValue {
  name: string;
  color: string;
  percentMin: number;
  terminalCap: number;
  /** Original upper bound at write, for displaying empty historical intervals. */
  observedUpper: number;
}

export interface ZoneVersion {
  id: string;
  kind: ZoneHistoryKind;
  number: number;
  version: number;
  revision: number;
  from: string;
  to: string | null;
  value: ZoneVersionValue | null;
  provenance: 'configured' | 'estimated';
  sourceActivityId?: string;
}

function ownedValues(zones: readonly ZoneDefinition[]): ZoneVersionValue[] {
  const terminalCap = zones.at(-1)?.percentMax ?? 0;
  return zones.map(({name, color, percentMin, percentMax}) => ({name,color,percentMin,terminalCap,observedUpper:percentMax}));
}
function equal(a: ZoneVersionValue | null, b: ZoneVersionValue | null): boolean {
  return a === null || b === null ? a === b :
    a.name === b.name && a.color === b.color && a.percentMin === b.percentMin && a.observedUpper === b.observedUpper;
}
export function sameRanges(a: readonly ZoneDefinition[], b: readonly ZoneDefinition[]): boolean {
  return a.length===b.length && a.every((z,i)=>z.name===b[i].name && z.color===b[i].color &&
    z.percentMin===b[i].percentMin && z.percentMax===b[i].percentMax);
}
function order(a: ZoneVersion,b: ZoneVersion): number {
  return a.from.localeCompare(b.from) || a.version-b.version;
}
function groupKey(row: ZoneVersion): string { return row.kind + ':' + row.number; }

/** Resequence each independent zone's business versions in allocation order.
 * End dates follow effective order, including empty same-day intervals.
 */
export function chainZoneVersions(rows: readonly ZoneVersion[]): ZoneVersion[] {
  const groups = new Map<string,ZoneVersion[]>();
  const ids = new Set<string>();
  for (const row of rows) {
    const v = row.value;
    const limit = row.kind === 'hrZoneDefinitions' ? 100 : 999;
    if (typeof row.id !== 'string' || !row.id.trim() || ids.has(row.id) ||
        !['powerZoneDefinitions','hrZoneDefinitions'].includes(row.kind) ||
        !Number.isSafeInteger(row.number) || row.number < 1 ||
        !Number.isSafeInteger(row.version) || row.version < 1 ||
        !Number.isSafeInteger(row.revision) || row.revision < 1 ||
        !isProfileDate(row.from) || row.from < '1900-01-01' ||
        (row.to !== null && (!isProfileDate(row.to) || row.to < row.from)) ||
        !['configured','estimated'].includes(row.provenance) ||
        (row.provenance === 'estimated' && !row.sourceActivityId) ||
        (row.sourceActivityId !== undefined && (typeof row.sourceActivityId !== 'string' || !row.sourceActivityId.trim())) ||
        (v !== null && (!v || typeof v.name !== 'string' || !v.name.trim() ||
          typeof v.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(v.color) ||
          !Number.isFinite(v.percentMin) || !Number.isFinite(v.terminalCap) || !Number.isFinite(v.observedUpper) ||
          v.percentMin < 0 || v.terminalCap <= v.percentMin || v.terminalCap > limit ||
          v.observedUpper < 0 || v.observedUpper > limit))) {
      throw new Error('Invalid independent zone version.');
    }
    ids.add(row.id);
    const group = groups.get(groupKey(row)) ?? [];
    if (group.some(r => r.version === row.version)) throw new Error('Duplicate zone version number.');
    group.push(structuredClone(row));
    groups.set(groupKey(row),group);
  }
  return [...groups.values()].flatMap(group => {
    const numbered = group.sort((a,b)=>a.version-b.version).map((r,i)=>({...r,version:i+1}));
    const dated = numbered.sort(order);
    return dated.map((r,i)=>{
      const to=dated[i+1]?.from??null;
      return r.to===to?r:{...r,to,revision:r.revision+1};
    });
  }).sort((a,b)=>a.kind.localeCompare(b.kind)||a.number-b.number||order(a,b));
}

/** Reconstruct calculation-ready ranges. Unknown dates preserve baseline
 * measurements and never consume a dated version. */
export function resolveZoneVersions(kind: ZoneHistoryKind, baseline: readonly ZoneDefinition[],
  rows: readonly ZoneVersion[], date: string | null) {
  const active = date === null ? [] : rows.filter(r=>r.kind===kind && r.from<=date && (r.to===null || date<r.to));
  if (!active.length) return { zones: structuredClone([...baseline]), sources: [] as ZoneVersion[] };
  const values = new Map(ownedValues(baseline).map((v,i)=>[i+1,v]));
  for (const r of active) {
    if (r.value===null) values.delete(r.number);
    else values.set(r.number,r.value);
  }
  const numbered=[...values.entries()].sort((a,b)=>a[0]-b[0]);
  if (!numbered.length || numbered.some(([number],i)=>number!==i+1)) {
    throw new Error('Effective zone numbers must be contiguous and start at 1.');
  }
  const zones=numbered.map(([,v],i)=>({
    name:v.name,color:v.color,percentMin:v.percentMin,
    percentMax:numbered[i+1]?.[1].percentMin??v.terminalCap,
  }));
  const error=zoneDefinitionError(kind,zones);
  if (error) throw new Error('Effective zones on '+date+': '+error);
  return { zones, sources: active.sort((a,b)=>a.number-b.number) };
}

/** Validate every effective transition, not only the currently visible date. */
export function qualifyZoneVersions(kind: ZoneHistoryKind, baseline: readonly ZoneDefinition[],
  rows: readonly ZoneVersion[]): ZoneVersion[] {
  const chained=chainZoneVersions(rows);
  const dates=new Set(chained.filter(r=>r.kind===kind).map(r=>r.from));
  for (const date of dates) resolveZoneVersions(kind,baseline,chained,date);
  return chained;
}

/** Convert existing whole-set snapshots to independent zone-number changes.
 * Preserve absence transitions and same-day changes. Unchanged zones do not
 * acquire versions merely because another zone changed.
 */
export function migrateZoneVersions(kind: ZoneHistoryKind, baseline: readonly ZoneDefinition[],
  snapshots: readonly ProfileRecord<ZoneHistoryKind>[]): ZoneVersion[] {
  let previous=ownedValues(baseline);
  let previousRanges=baseline;
  const rows: ZoneVersion[]=[];
  for (const snapshot of [...snapshots].filter(r=>r.kind===kind)
    .sort((a,b)=>a.from.localeCompare(b.from)||(a.version??0)-(b.version??0))) {
    const error=zoneDefinitionError(kind,snapshot.value);
    if(error) throw new Error(error);
    const next=ownedValues(snapshot.value);
    const repairOnly=previous.length===next.length && previous.every((v,i)=>equal(v,next[i])) && !sameRanges(previousRanges,snapshot.value);
    const repairIndex=repairOnly?previousRanges.findIndex((z,i)=>z.percentMax!==snapshot.value[i].percentMax):-1;
    for(let i=0;i<Math.max(previous.length,next.length);i++){
      const before=previous[i]??null,after=next[i]??null;
      if(equal(before,after)&&i!==repairIndex)continue;
      rows.push({id:JSON.stringify([snapshot.id,i+1]),kind,number:i+1,
        version:rows.filter(r=>r.number===i+1).length+1,revision:snapshot.revision,
        from:snapshot.from,to:null,value:after,provenance:snapshot.provenance,
        ...(snapshot.sourceActivityId?{sourceActivityId:snapshot.sourceActivityId}:{})});
    }
    previous=next;
    previousRanges=snapshot.value;
  }
  const qualified=qualifyZoneVersions(kind,baseline,rows);
  // Only the last snapshot on a shared start date was ever effective.
  const effective=new Map([...snapshots].filter(r=>r.kind===kind)
    .sort((a,b)=>a.from.localeCompare(b.from)||(a.version??0)-(b.version??0)).map(r=>[r.from,r.value]));
  for(const [date,value] of effective){
    if(!sameRanges(resolveZoneVersions(kind,baseline,qualified,date).zones,value)){
      throw new Error('Zone migration did not preserve effective ranges on '+date);
    }
  }
  return qualified;
}

/** Create one version for each changed effective range, including an adjoining
 * upper boundary. Preserve the baseline and all prior dated records.
 */
export function createZoneVersions(kind: ZoneHistoryKind, baseline: readonly ZoneDefinition[],
  rows: readonly ZoneVersion[], date: string, proposed: readonly ZoneDefinition[], newId: () => string): ZoneVersion[] {
  if (!isProfileDate(date) || date<'1900-01-01') throw new Error('Invalid zone effective start.');
  const error=zoneDefinitionError(kind,proposed);
  if(error)throw new Error(error);
  const current=qualifyZoneVersions(kind,baseline,rows);
  const previous=resolveZoneVersions(kind,baseline,current,date).zones;
  const before=ownedValues(previous);
  const after=ownedValues(proposed);
  const additions:ZoneVersion[]=[];
  const repairOnly=before.length===after.length && before.every((v,i)=>equal(v,after[i])) && !sameRanges(previous,proposed);
  const repairIndex=repairOnly?previous.findIndex((z,i)=>z.percentMax!==proposed[i].percentMax):-1;
  for(let i=0;i<Math.max(before.length,after.length);i++){
    const value=after[i]??null;
    if(equal(before[i]??null,value)&&i!==repairIndex)continue;
    const version=current.filter(r=>r.kind===kind&&r.number===i+1).length+1;
    const to=current.filter(r=>r.kind===kind&&r.number===i+1&&r.from>date).map(r=>r.from).sort()[0]??null;
    additions.push({id:newId(),kind,number:i+1,version,revision:1,from:date,to,value,provenance:'configured'});
  }
  if (!additions.length) throw new Error('No zone configuration changes to save.');
  const qualified=qualifyZoneVersions(kind,baseline,[...current,...additions]);
  if(!sameRanges(resolveZoneVersions(kind,baseline,qualified,date).zones,proposed)) throw new Error('New zone versions do not reproduce the proposed ranges.');
  return qualified;
}

/** Correct one record in place. Shared upper boundaries are derived, so a
 * neighbouring zone is never overwritten as a side effect of a correction.
 */
export function correctZoneVersion(kind: ZoneHistoryKind, baseline: readonly ZoneDefinition[],
  rows: readonly ZoneVersion[], id: string, expectedRevision: number,
  from: string, value: ZoneVersionValue | null): ZoneVersion[] {
  const current=qualifyZoneVersions(kind,baseline,rows);
  const target=current.find(r=>r.id===id&&r.kind===kind);
  if(!target||target.revision!==expectedRevision)throw new Error('Zone version changed. Reopen history.');
  const replacement={...target,from,value,revision:target.revision+1};
  const group=current.filter(r=>r.kind===kind&&r.number===target.number).sort(order);
  const index=group.findIndex(r=>r.id===id);
  if((index>0&&order(group[index-1],replacement)>0)||
      (index+1<group.length&&order(replacement,group[index+1])>0)){
    throw new Error('Zone start must remain between its adjacent versions.');
  }
  const corrected=qualifyZoneVersions(kind,baseline,current.map(r=>r.id===id?replacement:r));
  const updated=corrected.find(r=>r.id===id)!;
  if(updated.value&&updated.from===updated.to&&updated.value.percentMin>=updated.value.observedUpper){
    throw new Error('Historical lower boundary must be below its recorded upper boundary.');
  }
  if(updated.value&&updated.from!==updated.to){
    const zone=resolveZoneVersions(kind,baseline,corrected,updated.from).zones[updated.number-1];
    if(zone)return corrected.map(r=>r.id===id?{...r,value:{...updated.value!,observedUpper:zone.percentMax}}:r);
  }
  return corrected;
}

/** Remove only the selected numbered-zone version. Invalid resulting lower
 * boundary order or membership is rejected, never fixed by deleting others.
 */
export function deleteZoneVersion(kind: ZoneHistoryKind, baseline: readonly ZoneDefinition[],
  rows: readonly ZoneVersion[], id: string, expectedRevision: number): ZoneVersion[] {
  const current=qualifyZoneVersions(kind,baseline,rows);
  const target=current.find(r=>r.id===id&&r.kind===kind);
  if(!target||target.revision!==expectedRevision)throw new Error('Zone version changed. Reopen history.');
  return qualifyZoneVersions(kind,baseline,current.filter(r=>r.id!==id));
}


/** One-time upgrade of the earlier lower-bound-only history. Materialise
 * missing adjoining range versions at attributable effective dates, preserving
 * existing IDs and the original effective calculation ranges. Same-day events
 * without an attributable sequence are not invented.
 */
export function upgradeZoneRangeHistory(kind: ZoneHistoryKind, baseline: readonly ZoneDefinition[],
  rows: readonly ZoneVersion[]): ZoneVersion[] {
  const current=qualifyZoneVersions(kind,baseline,rows);
  const dates=[...new Set(current.filter(r=>r.kind===kind).map(r=>r.from))].sort();
  let previous=baseline;
  const added:ZoneVersion[]=[];
  for(const date of dates){
    const {zones,sources}=resolveZoneVersions(kind,baseline,current,date);
    const before=ownedValues(previous),after=ownedValues(zones);
    for(let i=0;i<Math.max(before.length,after.length);i++){
      if(equal(before[i]??null,after[i]??null))continue;
      if(current.some(r=>r.kind===kind&&r.number===i+1&&r.from===date))continue;
      const source=sources.find(r=>r.number===i+2)??sources.find(r=>r.from===date);
      const number=i+1;
      const version=current.filter(r=>r.kind===kind&&r.number===number).length+
        added.filter(r=>r.number===number).length+1;
      added.push({id:JSON.stringify(['range-upgrade',kind,number,date]),kind,number,
        version,revision:1,from:date,to:null,value:after[i]??null,
        provenance:source?.provenance??'configured',
        ...(source?.sourceActivityId?{sourceActivityId:source.sourceActivityId}:{})});
    }
    previous=zones;
  }
  // Newly materialised historical versions are ordered chronologically,
  // retaining the relative order of pre-existing same-day records.
  const combined=[...current,...added].map(row=>({...row}));
  const affected=new Set(added.map(groupKey));
  for(const key of affected){
    combined.filter(r=>groupKey(r)===key).sort(order).forEach((r,i)=>{r.version=i+1;});
  }
  const upgraded=qualifyZoneVersions(kind,baseline,combined);
  for(const date of dates){
    if(!sameRanges(resolveZoneVersions(kind,baseline,current,date).zones,
      resolveZoneVersions(kind,baseline,upgraded,date).zones)){
      throw new Error('Zone range history upgrade changed effective ranges on '+date);
    }
  }
  return upgraded;
}
