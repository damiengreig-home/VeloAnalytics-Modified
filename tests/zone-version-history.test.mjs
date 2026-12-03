import test from 'node:test';
import assert from 'node:assert/strict';
import { qualifyZoneVersions, resolveZoneVersions } from '../src/lib/zoneVersionHistory.ts';

const kind='powerZoneDefinitions';
const baseline=[
  {name:'Z1',percentMin:0,percentMax:55,color:'#94a3b8'},
  {name:'Z2',percentMin:55,percentMax:75,color:'#22c55e'},
  {name:'Z3',percentMin:75,percentMax:999,color:'#ef4444'},
];
const version=(id,number,version,from,to,min,upper)=>({
  id,kind,number,version,revision:1,from,to,
  value:{name:baseline[number-1].name,color:baseline[number-1].color,percentMin:min,terminalCap:999,observedUpper:upper},provenance:'configured',
});
test('legacy numbered-zone reader reconstructs ranges, including lower-only and same-day histories',()=>{
  const rows=[version('old',3,1,'2025-01-01','2025-01-01',80,999),version('new',3,2,'2025-01-01',null,85,999)];
  const before=structuredClone(rows);
  const qualified=qualifyZoneVersions(kind,baseline,rows);
  assert.deepEqual(resolveZoneVersions(kind,baseline,qualified,null).zones,baseline);
  assert.equal(resolveZoneVersions(kind,baseline,qualified,'2025-01-01').zones[1].percentMax,85);
  assert.deepEqual(rows,before);
});
test('legacy numbered-zone reader rejects duplicate IDs and invalid effective ranges',()=>{
  const valid=version('a',3,1,'2025-01-01',null,80,999);
  assert.throws(()=>qualifyZoneVersions(kind,baseline,[valid,{...valid,version:2}]));
  assert.throws(()=>qualifyZoneVersions(kind,baseline,[{...valid,value:{...valid.value,percentMin:40}}]),/Effective zones/);
});
