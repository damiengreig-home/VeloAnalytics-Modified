import { isProfileDate, zoneDefinitionError } from './profileValidation.ts';
import type { ZoneDefinition } from '../types';

// Legacy schema-2 read/validation only. New profiles use global zone ranges.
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


