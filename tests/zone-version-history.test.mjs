import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateZoneVersions, resolveZoneVersions, createZoneVersions, correctZoneVersion, deleteZoneVersion, upgradeZoneRangeHistory, reconcileZoneRangeMutation } from '../src/lib/zoneVersionHistory.ts';
const kind='powerZoneDefinitions';
const baseline=[
  {name:'Z1',percentMin:0,percentMax:55,color:'#94a3b8'},
  {name:'Z2',percentMin:55,percentMax:75,color:'#22c55e'},
  {name:'Z3',percentMin:75,percentMax:999,color:'#ef4444'},
];
const changed=lower=>baseline.map((z,i)=>({...z,...(i===1?{percentMax:lower}:i===2?{percentMin:lower}:{})}));
const record=(id,version,from,to,value)=>({id,kind,version,from,to,value,revision:1,provenance:'configured'});
const dates=['2025-01-01','2025-07-01','2026-01-01'];
test('migration versions both changed ranges and preserves complete date-specific ranges',()=>{
  const rows=migrateZoneVersions(kind,baseline,[
    record('one',1,dates[0],dates[1],changed(80)),
    record('two',2,dates[1],dates[2],changed(85)),
    record('three',3,dates[2],null,changed(90)),
  ]);
  assert.deepEqual(rows.map(r=>[r.number,r.version,r.from,r.to]),[
    [2,1,dates[0],dates[1]],[2,2,dates[1],dates[2]],[2,3,dates[2],null],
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
  assert.deepEqual(rows.map(r=>[r.number,r.version,r.from,r.to]),[[2,1,dates[0],dates[0]],[2,2,dates[0],null],[3,1,dates[0],dates[0]],[3,2,dates[0],null]]);
  const selected=rows.find(r=>r.number===3&&r.version===1);
  const fixed=correctZoneVersion(kind,baseline,rows,selected.id,selected.revision,selected.from,{...selected.value,percentMin:82});
  assert.equal(fixed.find(r=>r.id===selected.id).version,1);
  assert.equal(resolveZoneVersions(kind,baseline,fixed,dates[0]).zones[2].percentMin,85);
  const latest=fixed.find(r=>r.number===3&&r.version===2);
  const removed=deleteZoneVersion(kind,baseline,fixed,latest.id,latest.revision);
  assert.equal(resolveZoneVersions(kind,baseline,removed,dates[0]).zones[2].percentMin,82);
});
test('zone absence and reappearance transitions preserve active membership',()=>{
  const shorter=[baseline[0],{...baseline[1],percentMax:999}];
  let rows=migrateZoneVersions(kind,baseline,[record('removed',1,dates[0],dates[1],shorter),record('restored',2,dates[1],null,baseline)]);
  assert.deepEqual(resolveZoneVersions(kind,baseline,rows,dates[0]).zones,shorter);
  assert.deepEqual(resolveZoneVersions(kind,baseline,rows,dates[1]).zones,baseline);
  assert.equal(rows.find(r=>r.number===3&&r.version===1).value,null);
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
test('history projection gives each changed adjoining range an independent version',()=>{
  const defaults={cp:250,maxHR:190,cpMode:'estimated',restingHR:55,thresholdRunPaceSecPerKm:270,criticalSwimSpeedSecPer100m:110,
    powerZoneDefinitions:baseline,hrZoneDefinitions:[{name:'Z1',percentMin:0,percentMax:100,color:'#94a3b8'}]};
  let p=migrateLegacyAthleteProfile({},defaults);
  let n=0;const id=()=> 'row-'+(++n);
  p=createAthleteZoneVersions(p,defaults,kind,dates[0],baseline,changed(80),id);
  p=createAthleteZoneVersions(p,defaults,kind,dates[1],changed(80),changed(85),id);
  const rows=projectZoneHistory(p,defaults).filter(r=>r.kind===kind);
  const neighbour=rows.filter(r=>r.number===2);
  assert.equal(neighbour.length,3);
  assert.deepEqual(neighbour.map(r=>[r.record?.version??0,r.from,r.to,r.ranges]),[
    [0,'1900-01-01',dates[0],[{from:'1900-01-01',min:55,max:75}]],
    [1,dates[0],dates[1],[{from:dates[0],min:55,max:80}]],
    [2,dates[1],null,[{from:dates[1],min:55,max:85}]],
  ]);
  assert.deepEqual(rows.filter(r=>r.number===3).map(r=>[r.record?.version??0,r.from,r.to]),
    [[0,'1900-01-01',dates[0]],[1,dates[0],dates[1]],[2,dates[1],null]]);
});


test('first shared-boundary edit preserves baseline and creates both version ones; same-day next edit closes both',()=>{
  let n=0;const id=()=> 'zone-'+(++n);
  const original=structuredClone(baseline);
  const first=createZoneVersions(kind,baseline,[],dates[0],changed(80),id);
  assert.deepEqual(first.map(r=>[r.number,r.version,r.value.observedUpper]),[[2,1,80],[3,1,999]]);
  assert.deepEqual(baseline,original);
  const next=createZoneVersions(kind,baseline,first,dates[0],changed(85),id);
  assert.deepEqual(next.map(r=>[r.number,r.version,r.from,r.to]),[
    [2,1,dates[0],dates[0]],[2,2,dates[0],null],[3,1,dates[0],dates[0]],[3,2,dates[0],null],
  ]);
  assert.deepEqual(resolveZoneVersions(kind,baseline,next,dates[0]).zones,changed(85));
  assert.throws(()=>createZoneVersions(kind,baseline,next,dates[0],changed(85),id),/No zone configuration changes/);
});

test('lower-only upgrade preserves existing source identity and dates, and creates missing upper versions',()=>{
  const rows=[{id:'old1',kind,number:3,version:1,revision:1,from:dates[0],to:dates[1],value:{name:'Z3',color:'#ef4444',percentMin:80,terminalCap:999,observedUpper:999},provenance:'configured'}, {id:'old2',kind,number:3,version:2,revision:1,from:dates[1],to:null,value:{name:'Z3',color:'#ef4444',percentMin:85,terminalCap:999,observedUpper:999},provenance:'configured'}];
  const original=structuredClone(rows);
  const next=upgradeZoneRangeHistory(kind,baseline,rows);
  assert.deepEqual(next.filter(r=>r.number===3),rows);
  assert.deepEqual(next.filter(r=>r.number===2).map(r=>[r.version,r.from,r.to,r.value.observedUpper]),[[1,dates[0],dates[1],80],[2,dates[1],null,85]]);
  assert.deepEqual(rows,original);
  assert.deepEqual(resolveZoneVersions(kind,baseline,next,dates[1]).zones,changed(85));
  assert.deepEqual(upgradeZoneRangeHistory(kind,baseline,next),next);
});


test('historical correction updates both aligned ranges without allocating new versions',()=>{
  const rows=migrateZoneVersions(kind,baseline,[record('one',1,dates[0],dates[1],changed(80)),record('two',2,dates[1],null,changed(85))]);
  const target=rows.find(r=>r.number===3&&r.version===1);
  const fixed=correctZoneVersion(kind,baseline,rows,target.id,target.revision,target.from,{...target.value,percentMin:82});
  assert.equal(fixed.length,rows.length);
  assert.deepEqual(fixed.map(r=>[r.id,r.version]),rows.map(r=>[r.id,r.version]));
  assert.equal(fixed.find(r=>r.number===2&&r.version===1).value.observedUpper,82);
  assert.deepEqual(resolveZoneVersions(kind,baseline,fixed,dates[0]).zones,changed(82));
  assert.deepEqual(resolveZoneVersions(kind,baseline,fixed,dates[1]).zones,changed(85));
});
test('historical date correction moves a uniquely linked threshold transition atomically',()=>{
  const rows=migrateZoneVersions(kind,baseline,[record('one',1,dates[0],dates[1],changed(80)),record('two',2,dates[1],null,changed(85))]);
  const target=rows.find(r=>r.number===3&&r.version===1);
  const fixed=correctZoneVersion(kind,baseline,rows,target.id,target.revision,'2025-02-01',target.value);
  assert.deepEqual(fixed.filter(r=>r.version===1).map(r=>[r.number,r.from,r.to]),[[2,'2025-02-01',dates[1]],[3,'2025-02-01',dates[1]]]);
  assert.deepEqual(resolveZoneVersions(kind,baseline,fixed,dates[0]).zones,baseline);
  assert.deepEqual(resolveZoneVersions(kind,baseline,fixed,'2025-02-01').zones,changed(80));
});
test('date change rejects a partial range when neighbouring version contains an unrelated change',()=>{
  const proposed=changed(80).map((z,i)=>i===1?{...z,name:'Endurance revised'}:z);
  const rows=migrateZoneVersions(kind,baseline,[record('one',1,dates[0],null,proposed)]);
  const target=rows.find(r=>r.number===3);
  const original=structuredClone(rows);
  assert.throws(()=>correctZoneVersion(kind,baseline,rows,target.id,target.revision,'2025-02-01',target.value),/different ranges within one effective interval/);
  assert.deepEqual(rows,original);
});
test('deleting an upper-only record cannot silently turn baseline into a multi-range version',()=>{
  const rows=migrateZoneVersions(kind,baseline,[record('one',1,dates[0],null,changed(80))]);
  const target=rows.find(r=>r.number===2);
  assert.throws(()=>deleteZoneVersion(kind,baseline,rows,target.id,target.revision),/different ranges within one effective interval/);
});


test('compatible baseline correction preserves dated ranges',()=>{
  const rows=migrateZoneVersions(kind,baseline,[record('one',1,dates[0],null,changed(80))]);
  const updated=baseline.map((z,i)=>i===1?{...z,percentMax:82}:i===2?{...z,percentMin:82}:z);
  const corrected=reconcileZoneRangeMutation(kind,baseline,rows,updated,rows);
  assert.deepEqual(resolveZoneVersions(kind,updated,corrected,dates[0]).zones,changed(80));
  assert.deepEqual(resolveZoneVersions(kind,updated,corrected,null).zones,updated);
});
test('compatible backdated name change preserves future ranges',()=>{
  const rows=migrateZoneVersions(kind,baseline,[record('future',1,dates[1],null,changed(85))]);
  const earlier=baseline.map((z,i)=>i===1?{...z,name:'New endurance'}:z);
  // A name-only change is valid because its predecessor ends at the later
  // dated Z2 version. Both ranges remain consistent.
  let n=0;
  const result=createZoneVersions(kind,baseline,rows,dates[0],earlier,()=> 'new-'+(++n));
  assert.equal(resolveZoneVersions(kind,baseline,result,dates[0]).zones[1].name,'New endurance');
  assert.deepEqual(resolveZoneVersions(kind,baseline,result,dates[1]).zones,changed(85));
});
test('an existing unresolved multi-range history cannot be corrected in place without resolving the conflict',()=>{
  const rows=migrateZoneVersions(kind,baseline,[record('one',1,dates[0],dates[1],changed(80)),record('two',2,dates[1],null,changed(85))]);
  // Model a previously deleted adjoining upper-only version.
  const incomplete=rows.filter(r=>!(r.number===2&&r.version===2));
  const current=upgradeZoneRangeHistory(kind,baseline,incomplete);
  assert.ok(current.some(r=>r.number===2&&r.from===dates[1]));
  const source=incomplete.find(r=>r.number===2);
  const normalised={...source,to:null};
  const legacy=incomplete.map(r=>r.id===source.id?normalised:r);
  assert.throws(()=>correctZoneVersion(kind,baseline,legacy,source.id,source.revision,source.from,{...source.value,name:'Corrected name'}),/different ranges within one effective interval/);
});


test('conflicting baseline change is rejected when a dated neighbour spans different ranges',()=>{
  const first=baseline.map((z,i)=>i===1?{...z,name:'Endurance dated'}:z);
  const second=first.map((z,i)=>i===2?{...z,name:'Tempo dated'}:z);
  const rows=migrateZoneVersions(kind,baseline,[record('one',1,dates[0],dates[1],first),record('two',2,dates[1],null,second)]);
  assert.throws(()=>reconcileZoneRangeMutation(kind,baseline,rows,changed(80),rows),/different ranges within one effective interval/);
});
test('backdated threshold creation is rejected if a future name-only version would silently change its range',()=>{
  const future=baseline.map((z,i)=>i===2?{...z,name:'Tempo dated'}:z);
  const rows=migrateZoneVersions(kind,baseline,[record('future',1,dates[1],null,future)]);
  let n=0;
  assert.throws(()=>createZoneVersions(kind,baseline,rows,dates[0],changed(80),()=> 'new-'+(++n)),/different ranges within one effective interval/);
});
