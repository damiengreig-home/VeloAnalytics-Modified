import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateZoneVersions, resolveZoneVersions, createZoneVersions, correctZoneVersion, deleteZoneVersion } from '../src/lib/zoneVersionHistory.ts';
const kind='powerZoneDefinitions';
const baseline=[
  {name:'Z1',percentMin:0,percentMax:55,color:'#94a3b8'},
  {name:'Z2',percentMin:55,percentMax:75,color:'#22c55e'},
  {name:'Z3',percentMin:75,percentMax:999,color:'#ef4444'},
];
const changed=lower=>baseline.map((z,i)=>({...z,...(i===1?{percentMax:lower}:i===2?{percentMin:lower}:{})}));
const record=(id,version,from,to,value)=>({id,kind,version,from,to,value,revision:1,provenance:'configured'});
const dates=['2025-01-01','2025-07-01','2026-01-01'];
test('migration versions only changed zone-number-owned boundaries and preserves complete date-specific ranges',()=>{
  const rows=migrateZoneVersions(kind,baseline,[
    record('one',1,dates[0],dates[1],changed(80)),
    record('two',2,dates[1],dates[2],changed(85)),
    record('three',3,dates[2],null,changed(90)),
  ]);
  assert.deepEqual(rows.map(r=>[r.number,r.version,r.from,r.to]),[
    [3,1,dates[0],dates[1]],[3,2,dates[1],dates[2]],[3,3,dates[2],null],
  ]);
  for(const [i,date] of dates.entries())assert.deepEqual(resolveZoneVersions(kind,baseline,rows,date).zones,changed(80+5*i));
  assert.deepEqual(resolveZoneVersions(kind,baseline,rows,null).zones,baseline);
});
test('deleting a middle zone version compacts only that zone history and derives adjoining ranges',()=>{
  let rows=migrateZoneVersions(kind,baseline,[
    record('one',1,dates[0],dates[1],changed(80)),
    record('two',2,dates[1],dates[2],changed(85)),
    record('three',3,dates[2],null,changed(90)),
  ]);
  let n=0;
  const renamed=changed(80).map((z,i)=>i===0?{...z,name:'Recovery'}:z);
  rows=createZoneVersions(kind,baseline,rows,dates[0],renamed,()=> 'new-'+(++n));
  const other=rows.find(r=>r.number===1);
  const selected=rows.find(r=>r.number===3&&r.version===2);
  const next=deleteZoneVersion(kind,baseline,rows,selected.id,selected.revision);
  assert.deepEqual(next.find(r=>r.id===other.id),other);
  assert.deepEqual(next.filter(r=>r.number===3).map(r=>[r.version,r.from,r.to]),[
    [1,dates[0],dates[2]],[2,dates[2],null],
  ]);
  assert.equal(resolveZoneVersions(kind,baseline,next,dates[1]).zones[1].percentMax,80);
  assert.equal(resolveZoneVersions(kind,baseline,next,dates[1]).zones[0].name,'Recovery');
});
test('same-day versions remain distinct and correction retains the selected zone version',()=>{
  let n=0;
  const id=()=> 'id-'+(++n);
  let rows=createZoneVersions(kind,baseline,[],dates[0],changed(80),id);
  rows=createZoneVersions(kind,baseline,rows,dates[0],changed(85),id);
  assert.deepEqual(rows.map(r=>[r.number,r.version,r.from,r.to]),[[3,1,dates[0],dates[0]],[3,2,dates[0],null]]);
  const selected=rows[0];
  const fixed=correctZoneVersion(kind,baseline,rows,selected.id,selected.revision,selected.from,{...selected.value,percentMin:82});
  assert.equal(fixed[0].version,1);
  assert.equal(resolveZoneVersions(kind,baseline,fixed,dates[0]).zones[2].percentMin,85);
  const removed=deleteZoneVersion(kind,baseline,fixed,fixed[1].id,fixed[1].revision);
  assert.equal(resolveZoneVersions(kind,baseline,removed,dates[0]).zones[2].percentMin,82);
});
test('zone absence and reappearance transitions preserve active membership',()=>{
  const shorter=[baseline[0],{...baseline[1],percentMax:999}];
  let rows=migrateZoneVersions(kind,baseline,[record('removed',1,dates[0],dates[1],shorter),record('restored',2,dates[1],null,baseline)]);
  assert.deepEqual(resolveZoneVersions(kind,baseline,rows,dates[0]).zones,shorter);
  assert.deepEqual(resolveZoneVersions(kind,baseline,rows,dates[1]).zones,baseline);
  assert.equal(rows[0].value,null);
});
test('incompatible deletion rejects an invalid resulting range rather than deleting another zone',()=>{
  let n=0;const id=()=> 'id-'+(++n);
  const lower=(z2,z3)=>baseline.map((z,i)=>({...z,...(i===0?{percentMax:z2}:i===1?{percentMin:z2,percentMax:z3}:{percentMin:z3})}));
  let rows=createZoneVersions(kind,baseline,[],dates[0],lower(60,85),id);
  rows=createZoneVersions(kind,baseline,rows,dates[1],lower(80,90),id);
  const target=rows.find(r=>r.number===3&&r.version===2);
  // Reverting 90 to 85 is still valid. Reverting the first version to the
  // baseline 75 while Z2 is 80 must fail if no successor covers that date.
  const next=deleteZoneVersion(kind,baseline,rows,target.id,target.revision);
  const first=next.find(r=>r.number===3);
  assert.throws(()=>deleteZoneVersion(kind,baseline,next,first.id,first.revision),/Effective zones/);
});


test('repairing a legacy upper-only gap creates a dated change without modifying baseline',()=>{
  const legacy=baseline.map((z,i)=>i===0?{...z,percentMax:50}:z);
  const rows=migrateZoneVersions(kind,legacy,[record('repair',1,dates[0],null,baseline)]);
  assert.equal(rows.length,1);
  assert.deepEqual(resolveZoneVersions(kind,legacy,rows,dates[0]).zones,baseline);
  assert.deepEqual(resolveZoneVersions(kind,legacy,rows,null).zones,legacy);
  const created=createZoneVersions(kind,legacy,[],dates[0],baseline,()=> 'repair');
  assert.deepEqual(resolveZoneVersions(kind,legacy,created,dates[0]).zones,baseline);
});


import { projectZoneHistory, createAthleteZoneVersions } from '../src/lib/athleteZoneProfile.ts';
import { migrateLegacyAthleteProfile } from '../src/lib/athleteProfileStorage.ts';
test('history projection keeps neighbour version zero while displaying its derived upper changes',()=>{
  const defaults={cp:250,maxHR:190,cpMode:'estimated',restingHR:55,thresholdRunPaceSecPerKm:270,criticalSwimSpeedSecPer100m:110,
    powerZoneDefinitions:baseline,hrZoneDefinitions:[{name:'Z1',percentMin:0,percentMax:100,color:'#94a3b8'}]};
  let p=migrateLegacyAthleteProfile({},defaults);
  p=createAthleteZoneVersions(p,defaults,kind,dates[0],baseline,changed(80),()=> 'one');
  p=createAthleteZoneVersions(p,defaults,kind,dates[1],changed(80),changed(85),()=> 'two');
  const rows=projectZoneHistory(p,defaults).filter(r=>r.kind===kind);
  const neighbour=rows.filter(r=>r.number===2);
  assert.equal(neighbour.length,1);
  assert.equal(neighbour[0].record,null);
  assert.equal(neighbour[0].to,null);
  assert.deepEqual(neighbour[0].ranges,[{from:'1900-01-01',min:55,max:75},{from:dates[0],min:55,max:80},{from:dates[1],min:55,max:85}]);
  assert.deepEqual(rows.filter(r=>r.number===3).map(r=>[r.record?.version??0,r.from,r.to]),
    [[0,'1900-01-01',dates[0]],[1,dates[0],dates[1]],[2,dates[1],null]]);
});
