import test from 'node:test';
import assert from 'node:assert/strict';
import { recordCurves, bestHistoricalCurves, recentPeriod, scopedCurves, scanHistoricalMetrics } from '../src/lib/historicalMetricCurves.ts';
const p=(seconds,props)=>({timestamp:new Date(seconds*1000),...props});
const summary={duration:0,powerProcessing:{origin:'source'}};
const ride=(power,speed,heartRate,cadence)=>[p(0,{power,speed,heartRate,cadence}),p(5,{power,speed,heartRate,cadence})];
const row=(id,date,points)=>({id,date,name:id,curves:recordCurves(summary,points)});
const val=(curves,metric,duration)=>curves[metric].find(point=>point.duration===duration).value;
test('historical maxima are independent per metric, not cross-activity windows or cached power curves',()=>{
  const a=row('a','2026-09-01',ride(200,30,150,80)), b=row('b','2026-12-17',ride(100,40,160,90));
  const best=bestHistoricalCurves([a,b]);
  assert.equal(val(best,'power',5),200);assert.equal(val(best,'speed',5),40);
  assert.equal(val(best,'heartRate',5),160);assert.equal(val(best,'cadence',5),90);
  assert.equal(val(best,'power',10),null);
  assert.equal(val(recordCurves({...summary,powerCurve:[{duration:5,power:999}]},ride(20,0,0,0)),'power',5),20);
});
test('zero is a valid historical result; absent values and manual compatibility points are withheld',()=>{
  const best=bestHistoricalCurves([row('a','2026-12-17',ride(0,0,0,0))]);
  assert.equal(val(best,'power',5),0);assert.equal(val(best,'heartRate',5),null);
  assert.equal(val(recordCurves({...summary,source:'manual'},ride(200,40,170,90)),'power',5),null);
  assert.equal(val(bestHistoricalCurves([]),'speed',1),null);
});
test('period and trailing 90 days use inclusive calendar bounds and exclude future rides',()=>{
  const period=recentPeriod('2026-12-17');
  assert.deepEqual(period,{start:'2026-09-19',end:'2026-12-17'});
  const rows=['2026-09-18','2026-09-19','2026-12-17','2026-12-18'].map(date=>row(date,date,ride(1,2,3,4)));
  assert.deepEqual(scopedCurves(rows,period).map(x=>x.date),['2026-09-19','2026-12-17']);
  assert.equal(scopedCurves(rows,null).length,4);
});
test('scan reads sequentially, excludes unusable rows and reports progress without retaining full telemetry',async()=>{
  const rows=['a','b','c','d'].map(id=>({date:'2026-12-17',activity:{id,name:id}}));
  let active=0,max=0;const seen=[];
  const result=await scanHistoricalMetrics(rows,async row=>{
    active++;max=Math.max(active,max);await Promise.resolve();active--;
    if(row.activity.id==='b')return null;
    if(row.activity.id==='c')throw Error('unavailable');
    if(row.activity.id==='d')return {summary,points:[]};
    return {summary,points:ride(200,30,150,80)};
  },()=>false,n=>seen.push(n));
  assert.equal(max,1);assert.deepEqual(seen,[1,2,3,4]);assert.equal(result.excluded,3);
  assert.deepEqual(Object.keys(result.rows[0]),['id','date','name','curves']);
});
test('cancelled scan never returns partial historical bests',async()=>{
  let stopped=false, reads=0;
  const rows=['a','b'].map(id=>({date:'2026-12-17',activity:{id,name:id}}));
  const result=await scanHistoricalMetrics(rows,async()=>{reads++;return {summary,points:ride(200,30,150,80)}},()=>stopped,()=>{stopped=true});
  assert.equal(result,null);assert.equal(reads,1);
});
